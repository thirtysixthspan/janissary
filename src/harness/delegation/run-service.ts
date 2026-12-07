import { randomUUID } from 'node:crypto';
import {
  admitLaunch,
  MAX_LAUNCH_TIMEOUT_MS,
  type LaunchCapabilities,
  type LaunchLink,
  type LaunchOutcome,
  type LaunchReceipt,
  type LaunchRefusal,
  type LaunchRequest,
  type NormalizedLaunch,
} from './admission.js';
import { answerClarification } from './caller-question.js';
import { CallerWrites } from './caller-writes.js';
import { createDelivery, enqueuePrompt } from './delivery.js';
import {
  CALLER_SESSION_ENDED_REASON,
  RunLifecycle,
  SERVER_SHUTDOWN_REASON,
  type ProvisioningHooks,
} from './run-lifecycle.js';
import { refusal, type Refusal } from './refusals.js';
import { recordedChild } from './run-record.js';
import type { RunCaller, RunRecord, RunStatus } from './run-record.js';
import { ownsRun, type OwnedRunAction } from './run-ownership.js';
import { pauseForUsageLimit as pauseRunForUsageLimit, resumeFromUsageLimit as resumeRunFromUsageLimit } from './run-pause.js';
import { RunRegistry } from './run-registry.js';
import { launchFingerprint, RunRetryIndex } from './run-retry.js';
import { settleRun, setRunProgress } from './run-settlement.js';
import type { RunList, RunResultView } from './run-status.js';
import { isResultWaitMs, MAX_RESULT_WAIT_MS, waitForRunResult } from './run-wait.js';

export type RunServiceOptions = Readonly<{
  now?: () => string;
  newRunId?: () => string;
  startRun?: (record: RunRecord, launch: NormalizedLaunch, retireChild: () => void) => void;
  // The per-caller-terminal write queues. One registry per service keeps every run of a caller and
  // its caller-routed questions behind the same terminal, and the service owns their lifetime.
  callerWrites?: CallerWrites;
  // The harness capabilities the launch is admitted against. A launch that names a model or an
  // effort that needs the variant list is refused without them, so the launch surface must supply
  // them rather than defaulting to no validation.
  capabilities: LaunchCapabilities;
  // The remote caller's link, when this service runs on a far host. The local service omits it.
  link?: LaunchLink;
}>;

// A nested launch names the run that owns its caller tab. The caller-identity subplans resolve it;
// the run record only needs to keep the link.
export type RunLaunchOptions = Readonly<{ callerRunId?: string }>;

export type RunActionOutcome = Readonly<{ record: RunRecord }> | Readonly<{ refusal: Refusal }>;

function systemClock(): string {
  return new Date().toISOString();
}

// The deadline is an instant computed once from receipt, so a later pause or resume never
// extends it. Admission already refuses a timeout outside the range.
function deadlineInstant(receivedAt: string, timeoutMs: number | undefined): string {
  return new Date(Date.parse(receivedAt) + (timeoutMs ?? MAX_LAUNCH_TIMEOUT_MS)).toISOString();
}

export type RunResultOutcome =
  | Readonly<{ result: RunResultView }>
  | Readonly<{ refusal: LaunchRefusal }>;

// The host-independent run service. It owns one registry of records and one retry index per
// caller session; later subplans attach provisioning, cancellation, and remote projections here.
export class RunService {
  private readonly runs = new RunRegistry();
  private readonly retries = new RunRetryIndex();
  private readonly lifecycle: RunLifecycle;
  private readonly now: () => string;
  private readonly newRunId: () => string;
  private readonly startRun:
    | ((record: RunRecord, launch: NormalizedLaunch, retireChild: () => void) => void)
    | undefined;
  private readonly capabilities: LaunchCapabilities;
  private readonly link: LaunchLink | undefined;
  readonly callerWrites: CallerWrites;

  constructor(options: RunServiceOptions) {
    this.now = options.now ?? systemClock;
    this.newRunId = options.newRunId ?? randomUUID;
    this.startRun = options.startRun;
    this.capabilities = options.capabilities;
    this.link = options.link;
    this.callerWrites = options.callerWrites ?? new CallerWrites();
    this.lifecycle = new RunLifecycle(this.runs, { now: this.now });
  }

  // The launch boundary: admit, dedupe, publish the record, remember the retry entry, and return
  // the receipt. The child start is queued so no workspace, tab, or PTY call can run before the
  // caller has the receipt.
  launch(caller: RunCaller, request: LaunchRequest, options: RunLaunchOptions = {}): LaunchOutcome {
    const admission = admitLaunch(request, this.capabilities, this.link);
    if ('refusal' in admission) return admission;
    const { launch } = admission;
    const fingerprint = launchFingerprint(launch);
    if (launch.requestId !== undefined) {
      const existing = this.retries.lookup(caller, launch.requestId, fingerprint);
      if (existing !== undefined) {
        return 'refusal' in existing ? existing : { receipt: existing.entry.receipt };
      }
    }
    const receivedAt = this.now();
    const record = this.runs.publish({
      runId: this.newRunId(),
      caller,
      now: receivedAt,
      deadlineAt: deadlineInstant(receivedAt, launch.timeoutMs),
      ...(options.callerRunId !== undefined && { callerRunId: options.callerRunId }),
    });
    this.lifecycle.armDeadline(record);
    // The first prompt is queued with the record, before the child start is queued, so a follow-up
    // accepted during provisioning always lands behind it.
    record.delivery = createDelivery(launch.command, launch.context);
    const receipt: LaunchReceipt = { runId: record.runId, status: record.status };
    if (launch.requestId !== undefined) {
      this.retries.record(caller, launch.requestId, fingerprint, receipt);
    }
    if (this.startRun !== undefined) {
      const start = this.startRun;
      queueMicrotask(() => {
        start(record, launch, () => { this.runs.closeChildTab(record.runId); });
      });
    }
    return { receipt };
  }

  get(runId: string): RunRecord | undefined {
    return this.runs.get(runId);
  }

  list(caller: RunCaller): RunList {
    return this.runs.list(caller);
  }

  // The authorized read every run-addressed action starts from. An unknown ID and one owned by
  // another incarnation are the same undefined, so the tool layer refuses them identically.
  owned(runId: string, identity: RunCaller, action: OwnedRunAction): RunRecord | undefined {
    const record = this.runs.get(runId);
    return record !== undefined && ownsRun(record, identity, action) ? record : undefined;
  }

  // The child's progress report: only the recorded child incarnation may write it, and a settled
  // run refuses it.
  progress(runId: string, identity: RunCaller, message: string): RunActionOutcome {
    return this.mutate(runId, identity, 'progress', (record) => setRunProgress(record, message, this.now()));
  }

  // Only the child incarnation recorded on the run can complete it successfully.
  complete(runId: string, identity: RunCaller, answer: string): RunActionOutcome {
    return this.mutate(runId, identity, 'complete', (record) => {
      const from = recordedChild(record);
      return from !== undefined && settleRun(record, { status: 'completed', answer, now: this.now(), from });
    });
  }

  // The caller's answer to a child's pending question: only the run's owner can answer, and the
  // matching question must still be pending with a value the panel's validators accept.
  answer(runId: string, identity: RunCaller, questionId: string, answer: string): RunActionOutcome {
    const record = this.owned(runId, identity, 'answer');
    if (record === undefined) return { refusal: refusal('run_not_found') };
    return answerClarification(record, questionId, answer, this.now)
      ? { record }
      : { refusal: refusal('invalid_state') };
  }

  // A follow-up is accepted for the whole live run, even while the child is provisioning, working,
  // asking, or paused. It queues behind everything already waiting and drains when the terminal can
  // take it; only a settled run refuses.
  send(runId: string, identity: RunCaller, message: string): RunActionOutcome {
    return this.mutate(runId, identity, 'send', (record) => enqueuePrompt(record, message));
  }

  pauseForUsageLimit(runId: string, resumeAt: string): RunActionOutcome {
    return this.statusChange(runId, (record) => pauseRunForUsageLimit(record, resumeAt, this.now()));
  }

  resumeFromUsageLimit(runId: string): RunActionOutcome {
    return this.statusChange(runId, (record) => resumeRunFromUsageLimit(record, this.now()));
  }

  private statusChange(runId: string, apply: (record: RunRecord) => boolean): RunActionOutcome {
    const record = this.runs.get(runId);
    if (record === undefined) return { refusal: refusal('run_not_found') };
    return apply(record) ? { record } : { refusal: refusal('invalid_state') };
  }

  // The run whose child tab is this caller incarnation, found by the never-reused incarnation so a
  // reused label never resolves another tab's run. A nested launch records it as its direct caller.
  callerRun(caller: RunCaller): RunRecord | undefined {
    return this.runs.childRun(caller.incarnation);
  }

  // The child half of caller routing: the run whose child tab is asking.
  clarificationTarget(asker: RunCaller): RunRecord | undefined {
    return this.callerRun(asker);
  }

  private mutate(
    runId: string,
    identity: RunCaller,
    action: OwnedRunAction,
    apply: (record: RunRecord) => boolean,
  ): RunActionOutcome {
    const record = this.owned(runId, identity, action);
    if (record === undefined) return { refusal: refusal('run_not_found') };
    return apply(record) ? { record } : { refusal: refusal('invalid_state') };
  }

  // The result action's service entry point: a bounded wait, then the current result projection.
  // The wait belongs to the request, so its expiry or abort never cancels the run; an unknown run
  // returns undefined for the tool layer to refuse. The schema and the refusal factory that expose
  // this are in subplans 8 and 9.
  async result(
    runId: string,
    waitMs = 0,
    signal?: AbortSignal,
  ): Promise<RunResultOutcome | undefined> {
    const record = this.runs.get(runId);
    if (record === undefined) return undefined;
    if (!isResultWaitMs(waitMs)) {
      return { refusal: refusal('invalid_request', `waitMs must be a whole number from 0 to ${MAX_RESULT_WAIT_MS}.`) };
    }
    return { result: await waitForRunResult(record, waitMs, signal) };
  }

  // Install the cancellation token before the workspace request and discard a workspace that
  // becomes ready after settlement.
  provision(record: RunRecord, hooks: ProvisioningHooks): Promise<RunStatus> {
    return this.lifecycle.provision(record, hooks);
  }

  cancel(runId: string, reason?: string): RunStatus | undefined {
    return this.lifecycle.cancelRun(runId, reason);
  }

  cancelCaller(caller: RunCaller, reason?: string): RunStatus[] {
    return this.lifecycle.cancelCaller(caller, reason);
  }

  cancelDescendants(runId: string, reason?: string): RunStatus[] {
    return this.lifecycle.cancelDescendants(runId, reason);
  }

  cancelAll(reason?: string): RunStatus[] {
    return this.lifecycle.cancelAll(reason);
  }

  // Ending a caller session cancels every run it owns before dropping the retry entries and
  // records together, so no later launch can reach a run ID that no longer exists.
  discardCallerSession(caller: RunCaller): void {
    this.lifecycle.cancelCaller(caller, CALLER_SESSION_ENDED_REASON);
    this.retries.discardCallerSession(caller);
    this.runs.discardCallerSession(caller);
    this.callerWrites.discard(caller);
  }

  // Server shutdown: cancel every outstanding run through the same path, then drop the records.
  dispose(): void {
    this.lifecycle.cancelAll(SERVER_SHUTDOWN_REASON);
    this.runs.dispose();
    this.callerWrites.dispose();
  }
}
