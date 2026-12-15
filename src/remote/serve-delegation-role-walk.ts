import { errorText } from '../error-text.js';
import type { NormalizedLaunch } from '../harness/delegation/admission.js';
import { CODEX_SIGN_IN_REQUIRED } from '../harness/delegation/codex-login.js';
import { createRoleAttemptReporter, type RoleAttemptReporter } from '../harness/delegation/run-advance.js';
import { CHILD_EXITED_REASON, CHILD_TAB_CLOSED_REASON } from '../harness/delegation/run-launch-outcome.js';
import type { RoleSignal } from '../harness/delegation/role-walk-classify.js';
import { formatRoleExhaustion } from '../harness/delegation/role-walk.js';
import type { RunRecord } from '../harness/delegation/run-record.js';
import type { WorkspaceRequest } from '../harness/delegation/run-lifecycle.js';
import { settleRun } from '../harness/delegation/run-settlement.js';
import { remoteEntryAdmissionRefusal, requeueRemoteRoleFirstPrompt } from './serve-delegation-roles.js';

// One attempt's transport identity on the far host. The generation guard names which far child an
// edge belongs to, so a stale child's later edges are dropped before reporting to the walker.
export type RemoteRoleAttemptToken = {
  generation: number;
  reporter: RoleAttemptReporter;
  spawned: boolean;
  finishedObserved: boolean;
  firstPromptShifted: boolean;
  ended: boolean;
  sequencing: boolean;
  finished: Promise<void>;
  resolveFinished: () => void;
};

// The far launch's per-attempt primitives the driver sequences through callbacks. The driver holds
// no ledger, classifier, commit latch, or current-entry state of its own: the walker on the record
// owns those, and the driver reads the current entry and outcome back from it.
export type RemoteRoleWalkHost = Readonly<{
  requestWorkspace: (record: RunRecord) => WorkspaceRequest;
  spawn: (record: RunRecord, launch: NormalizedLaunch, token: RemoteRoleAttemptToken) => Promise<void>;
  kill: (record: RunRecord) => void;
  releaseLease: (record: RunRecord) => Promise<void>;
  resetAttempt: (record: RunRecord) => void;
  discardChildSession: (record: RunRecord) => void;
  unregister: (record: RunRecord) => void;
  isKnownModel?: (harness: string, model: string) => boolean;
  now: () => string;
}>;

type EndingOutcome = 'advance' | 'settle' | 'exhausted';

// The remote role walk's sequencing driver, constructed by the far launch per role run. It orders
// admission, lease, spawn, release, kill, and re-launch across entries under one run ID and reports
// every ending to the walker the run service created at publish, copying `servedBy` through the
// per-attempt reporter subplan 3 defines.
export class RemoteRoleWalkDriver {
  private generation = 0;
  private current: RemoteRoleAttemptToken | undefined;
  private awaiting: RemoteRoleAttemptToken | undefined;

  constructor(
    private readonly record: RunRecord,
    private readonly host: RemoteRoleWalkHost,
  ) {}

  startupFailed(token: RemoteRoleAttemptToken, reason: string): void {
    this.reportEnding(token, {
      kind: reason === CODEX_SIGN_IN_REQUIRED ? 'sign-in' : 'startup-refusal',
      error: reason,
    });
  }

  childFinished(): void {
    this.host.discardChildSession(this.record);
    const token = this.awaiting ?? this.current;
    if (token === undefined || token.finishedObserved) return;
    token.finishedObserved = true;
    token.resolveFinished();
    if (token.sequencing) return;
    if (token === this.current && !token.ended && this.record.terminalStatus === undefined) {
      this.reportEnding(token, { kind: 'exit', error: CHILD_EXITED_REASON });
      return;
    }
    if (token === this.current) this.current = undefined;
    if (token === this.awaiting) this.awaiting = undefined;
    void this.host.releaseLease(this.record);
    this.host.unregister(this.record);
  }

  childClosed(): void {
    const token = this.current;
    if (token === undefined || token.ended || this.record.terminalStatus !== undefined) return;
    token.ended = true;
    this.current = undefined;
    this.awaiting = token;
    settleRun(this.record, { status: 'cancelled', reason: CHILD_TAB_CLOSED_REASON, now: this.host.now() });
  }

  private newToken(): RemoteRoleAttemptToken {
    const finished = Promise.withResolvers<void>();
    const token: RemoteRoleAttemptToken = {
      generation: ++this.generation,
      reporter: createRoleAttemptReporter(this.record),
      spawned: false,
      finishedObserved: false,
      firstPromptShifted: false,
      ended: false,
      sequencing: false,
      finished: finished.promise,
      resolveFinished: finished.resolve,
    };
    token.reporter.bindLimit(() => {
      this.reportEnding(token, { kind: 'exit', error: CHILD_EXITED_REASON });
    });
    return token;
  }

  private reportEnding(token: RemoteRoleAttemptToken, signal: RoleSignal): void {
    if (token !== this.current || token.ended || this.record.terminalStatus !== undefined) return;
    const report = token.reporter.report(signal);
    if (report.outcome !== 'advance' && report.outcome !== 'settle' && report.outcome !== 'exhausted') return;
    token.ended = true;
    token.sequencing = true;
    this.current = undefined;
    this.awaiting = token;
    void this.finishAttempt(token, report.outcome, signal.error);
  }

  async begin(): Promise<void> {
    if (this.record.terminalStatus !== undefined || this.record.abortController.signal.aborted) {
      this.host.unregister(this.record);
      return;
    }
    const walk = this.record.roleWalk;
    const retained = this.record.retainedLaunch;
    const entry = walk?.currentEntry();
    if (walk === undefined || retained === undefined || entry === undefined) return;
    const token = this.newToken();
    this.current = token;
    const launch: NormalizedLaunch = {
      harness: entry.harness,
      model: entry.model,
      ...(entry.effort !== undefined && { effort: entry.effort }),
      command: retained.command,
      ...(retained.context !== undefined && { context: retained.context }),
      ...(retained.memoryId !== undefined && { memoryId: retained.memoryId }),
      ...(retained.timeoutMs !== undefined && { timeoutMs: retained.timeoutMs }),
      ...(retained.requestId !== undefined && { requestId: retained.requestId }),
      ...(retained.events !== undefined && { events: retained.events }),
    };
    const refusal = remoteEntryAdmissionRefusal(launch, this.host.isKnownModel);
    if (refusal !== undefined) {
      this.reportEnding(token, { kind: 'startup-refusal', error: refusal });
      return;
    }
    await this.startAttempt(token, launch);
  }

  private async startAttempt(token: RemoteRoleAttemptToken, launch: NormalizedLaunch): Promise<void> {
    const workspace = this.host.requestWorkspace(this.record);
    this.record.workspaceRequest = workspace;
    try {
      await workspace.ready;
    } catch (error) {
      if (this.record.workspaceRequest === workspace) this.record.workspaceRequest = undefined;
      if (this.record.terminalStatus === undefined) {
        this.reportEnding(token, { kind: 'startup-refusal', error: errorText(error) });
      } else {
        this.host.unregister(this.record);
      }
      return;
    }
    if (this.record.abortController.signal.aborted || this.record.terminalStatus !== undefined) {
      if (this.record.workspaceRequest === workspace) this.record.workspaceRequest = undefined;
      try {
        await workspace.release();
      } catch {
        // The run is already settled; a failed release cannot change its outcome.
      }
      this.host.unregister(this.record);
      return;
    }
    this.record.workspaceRequest = undefined;
    try {
      await this.host.spawn(this.record, launch, token);
    } catch (error) {
      if (this.record.terminalStatus === undefined) {
        this.reportEnding(token, { kind: 'startup-refusal', error: errorText(error) });
      } else {
        this.host.unregister(this.record);
      }
    }
  }

  private async finishAttempt(
    token: RemoteRoleAttemptToken,
    outcome: EndingOutcome,
    settleReason: string | undefined,
  ): Promise<void> {
    const record = this.record;
    record.continuationStop?.();
    record.deliveryLoop?.stop();
    record.deliveryLoop = undefined;
    record.stopChild = undefined;
    if (token.spawned && !token.finishedObserved) {
      this.host.kill(record);
      await token.finished;
    }
    await this.host.releaseLease(record);
    this.host.resetAttempt(record);
    this.awaiting = undefined;
    if (record.terminalStatus !== undefined) {
      this.host.unregister(record);
      return;
    }
    if (outcome === 'advance') {
      requeueRemoteRoleFirstPrompt(record, token.firstPromptShifted);
      await this.begin();
      return;
    }
    const walk = record.roleWalk;
    settleRun(record, {
      status: 'failed',
      reason: outcome === 'exhausted' && walk !== undefined
        ? formatRoleExhaustion(walk.role, walk.attempts)
        : (settleReason ?? CHILD_EXITED_REASON),
      now: this.host.now(),
    });
    this.host.unregister(record);
  }
}
