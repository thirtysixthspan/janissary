import { randomUUID } from 'node:crypto';
import {
  admitLaunch,
  conflictingLaunch,
  type LaunchOutcome,
  type LaunchReceipt,
  type LaunchRequest,
} from './admission.js';
import type { RunCaller, RunRecord } from './run-record.js';
import { RunRegistry } from './run-registry.js';
import { launchFingerprint, RunRetryIndex } from './run-retry.js';
import type { RunList } from './run-status.js';

export type RunServiceOptions = Readonly<{
  now?: () => string;
  newRunId?: () => string;
  startRun?: (record: RunRecord) => void;
}>;

function systemClock(): string {
  return new Date().toISOString();
}

// The host-independent run service. It owns one registry of records and one retry index per
// caller session; later subplans attach provisioning, cancellation, and remote projections here.
export class RunService {
  private readonly runs = new RunRegistry();
  private readonly retries = new RunRetryIndex();
  private readonly now: () => string;
  private readonly newRunId: () => string;
  private readonly startRun: ((record: RunRecord) => void) | undefined;

  constructor(options: RunServiceOptions = {}) {
    this.now = options.now ?? systemClock;
    this.newRunId = options.newRunId ?? randomUUID;
    this.startRun = options.startRun;
  }

  // The launch boundary: admit, dedupe, publish the record, remember the retry entry, and return
  // the receipt. The child start is queued so no workspace, tab, or PTY call can run before the
  // caller has the receipt.
  launch(caller: RunCaller, request: LaunchRequest): LaunchOutcome {
    const admission = admitLaunch(request);
    if ('refusal' in admission) return admission;
    const { launch } = admission;
    const fingerprint = launchFingerprint(launch);
    if (launch.requestId !== undefined) {
      const existing = this.retries.lookup(caller, launch.requestId);
      if (existing !== undefined) {
        if (existing.fingerprint !== fingerprint) return { refusal: conflictingLaunch() };
        return { receipt: existing.receipt };
      }
    }
    const record = this.runs.publish({ runId: this.newRunId(), caller, now: this.now() });
    const receipt: LaunchReceipt = { runId: record.runId, status: record.status };
    if (launch.requestId !== undefined) {
      this.retries.record(caller, launch.requestId, fingerprint, receipt);
    }
    if (this.startRun !== undefined) {
      const start = this.startRun;
      queueMicrotask(() => { start(record); });
    }
    return { receipt };
  }

  get(runId: string): RunRecord | undefined {
    return this.runs.get(runId);
  }

  list(caller: RunCaller): RunList {
    return this.runs.list(caller);
  }

  // Ending a caller session drops its retry entries and run records together, so no later launch
  // can reach a run ID that no longer exists.
  discardCallerSession(caller: RunCaller): void {
    this.retries.discardCallerSession(caller);
    this.runs.discardCallerSession(caller);
  }
}
