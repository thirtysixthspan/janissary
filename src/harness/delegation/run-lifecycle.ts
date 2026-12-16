import { errorText } from '../../error-text.js';
import { recordedChild, type RunCaller, type RunRecord, type RunStatus, type RunWorkspaceRequest } from './run-record.js';
import type { RunRegistry } from './run-registry.js';
import { settleRun } from './run-settlement.js';

export const RUN_CANCELLED_REASON = 'Caller cancelled.';
export const CALLER_SESSION_ENDED_REASON = 'Caller session ended.';
export const SERVER_SHUTDOWN_REASON = 'Server shutdown.';
export const PARENT_RUN_ENDED_REASON = 'Caller run ended.';
export const DEADLINE_REACHED_REASON = 'Deadline reached.';

export type RunLifecycleOptions = Readonly<{
  now: () => string;
}>;

export type WorkspaceRequest = RunWorkspaceRequest & Readonly<{ ready: Promise<void> }>;

// The launch orchestration's side of provisioning: ask the workspace manager for a clone, then
// create the child tab once the clone is ready. Both stay behind this boundary so the lifecycle
// can be exercised with a fake workspace and a fake child.
export type ProvisioningHooks = Readonly<{
  requestWorkspace: (record: RunRecord) => WorkspaceRequest;
  // Register record.stopChild before the first await, so a cancel during the spawn stops the
  // child immediately. A handle registered later is stopped by provision's post-spawn check.
  spawnChild: (record: RunRecord) => void | Promise<void>;
}>;

export type WorkspaceOutcome =
  | Readonly<{ kind: 'ready' }>
  | Readonly<{ kind: 'failed'; error: unknown }>
  | Readonly<{ kind: 'settled' }>;

export async function releaseWorkspace(workspace: RunWorkspaceRequest): Promise<void> {
  try {
    await workspace.release();
  } catch {
    // The run is already settled; a failed release cannot change its outcome.
  }
}

function clearWorkspaceRequest(record: RunRecord, workspace: WorkspaceRequest): void {
  if (record.workspaceRequest === workspace) record.workspaceRequest = undefined;
}

// The workspace wait both hosts share: the request sits on the record while it is pending so
// cancellation can reach it, and is cleared only while it is still this request, so a later
// attempt's request survives. A workspace that becomes ready after settlement is released. The
// outcome is returned rather than reported, because each host reports a failure its own way.
export async function awaitRunWorkspace(record: RunRecord, workspace: WorkspaceRequest): Promise<WorkspaceOutcome> {
  record.workspaceRequest = workspace;
  try {
    await workspace.ready;
  } catch (error) {
    clearWorkspaceRequest(record, workspace);
    return { kind: 'failed', error };
  }
  clearWorkspaceRequest(record, workspace);
  if (record.abortController.signal.aborted || record.terminalStatus !== undefined) {
    await releaseWorkspace(workspace);
    return { kind: 'settled' };
  }
  return { kind: 'ready' };
}

function cancelWorkspace(workspace: RunWorkspaceRequest): void {
  try {
    workspace.cancel();
  } catch {
    // The run settles on this path regardless; a failed cancel cannot change its outcome.
  }
}

// The cancellation lifecycle for delegated runs. Every source aborts the record's own token and
// settles through the one settlement path; the child is stopped through the handle the launch
// orchestration registered on the record, which is the existing tab close or remote disposal path.
export class RunLifecycle {
  constructor(
    private readonly runs: RunRegistry,
    private readonly options: RunLifecycleOptions,
  ) {}

  // Returns the record's status after the attempt, or undefined for an unknown run. A repeated
  // cancel finds the latched terminal status and returns it without touching the result.
  cancelRun(runId: string, reason: string = RUN_CANCELLED_REASON): RunStatus | undefined {
    const record = this.runs.get(runId);
    if (record === undefined) return undefined;
    const status = this.settleCancelled(record, reason);
    this.cascade(runId, reason, new Set([runId]));
    return status;
  }

  // The caller tab close path: cancel every run owned by this caller incarnation, then their
  // descendants. Records stay readable because retention follows the caller session.
  cancelCaller(caller: RunCaller, reason: string): RunStatus[] {
    const visited = new Set<string>();
    return this.runs.ownedRecords(caller).map((record) => {
      const status = this.settleCancelled(record, reason);
      this.cascade(record.runId, reason, visited);
      return status;
    });
  }

  // Follow direct caller links rather than a stored tree, so a detached grandchild is reached
  // through its own parent.
  cancelDescendants(runId: string, reason: string = PARENT_RUN_ENDED_REASON): RunStatus[] {
    const statuses: RunStatus[] = [];
    this.cascade(runId, reason, new Set([runId]), statuses);
    return statuses;
  }

  cancelAll(reason: string = SERVER_SHUTDOWN_REASON): RunStatus[] {
    return this.runs.all().map((record) => this.settleCancelled(record, reason));
  }

  // The per-run deadline is a settlement source beside cancellation. One timer per record is
  // armed at publication from the instant stored on the record, so pauses never extend it, and
  // settlement clears it. Expiry settles timed_out and tears the run down like a cancellation,
  // descendants included.
  armDeadline(record: RunRecord): void {
    if (record.deadlineAt === undefined || record.terminalStatus !== undefined) return;
    if (record.deadlineTimer !== undefined) return;
    const remaining = Date.parse(record.deadlineAt) - Date.parse(this.options.now());
    const timer = setTimeout(() => { this.expire(record); }, Math.max(0, remaining));
    timer.unref?.();
    record.deadlineTimer = timer;
  }

  // The provisioning continuation: the token is already on the record when this is called, so it
  // is installed before the workspace request. A workspace that becomes ready after settlement is
  // released instead of spawning a child.
  async provision(record: RunRecord, hooks: ProvisioningHooks): Promise<RunStatus> {
    if (record.terminalStatus !== undefined) return record.status;
    const workspace = this.requestWorkspace(record, hooks);
    if (workspace === undefined) return record.status;
    const outcome = await awaitRunWorkspace(record, workspace);
    if (outcome.kind === 'failed') this.fail(record, outcome.error);
    if (outcome.kind !== 'ready') return record.status;
    try {
      await hooks.spawnChild(record);
    } catch (error) {
      this.fail(record, error);
    }
    if (record.terminalStatus !== undefined) this.stopChild(record);
    return record.status;
  }

  // A successful completion latches the result and then ends the child through the same handle
  // cancellation uses, so no tab or workspace outlives a completed run while the record stays
  // readable.
  complete(record: RunRecord, answer: string): boolean {
    const from = recordedChild(record);
    const settled = from !== undefined
      && settleRun(record, { status: 'completed', answer, now: this.options.now(), from });
    if (settled) this.stopChild(record);
    return settled;
  }

  private settleCancelled(record: RunRecord, reason: string): RunStatus {
    if (record.terminalStatus !== undefined) return record.status;
    record.abortController.abort();
    this.cancelPendingWorkspace(record);
    settleRun(record, { status: 'cancelled', reason, now: this.options.now() });
    this.stopChild(record);
    return record.status;
  }

  private expire(record: RunRecord): void {
    const settled = settleRun(record, {
      status: 'timed_out',
      reason: DEADLINE_REACHED_REASON,
      now: this.options.now(),
    });
    if (!settled) return;
    record.abortController.abort();
    this.cancelPendingWorkspace(record);
    this.stopChild(record);
    this.cascade(record.runId, PARENT_RUN_ENDED_REASON, new Set([record.runId]));
  }

  private cancelPendingWorkspace(record: RunRecord): void {
    const workspace = record.workspaceRequest;
    record.workspaceRequest = undefined;
    if (workspace !== undefined) cancelWorkspace(workspace);
  }

  private cascade(
    parentId: string,
    reason: string,
    visited: Set<string>,
    statuses: RunStatus[] = [],
  ): void {
    for (const child of this.runs.directChildren(parentId)) {
      if (visited.has(child.runId)) continue;
      visited.add(child.runId);
      statuses.push(this.settleCancelled(child, reason));
      this.cascade(child.runId, reason, visited, statuses);
    }
  }

  private requestWorkspace(record: RunRecord, hooks: ProvisioningHooks): WorkspaceRequest | undefined {
    try {
      return hooks.requestWorkspace(record);
    } catch (error) {
      this.fail(record, error);
      return undefined;
    }
  }

  private fail(record: RunRecord, error: unknown): void {
    if (settleRun(record, { status: 'failed', reason: errorText(error), now: this.options.now() })) {
      this.stopChild(record);
    }
  }

  private stopChild(record: RunRecord): void {
    const stop = record.stopChild;
    record.stopChild = undefined;
    if (stop === undefined) return;
    try {
      const result = stop();
      if (result !== undefined) void result.catch(() => {});
    } catch {
      // The run is already settled; teardown failures cannot undo it.
    }
  }
}
