import { errorText } from '../../../error-text.js';
import type { NormalizedLaunch } from '../../../harness/delegation/admission.js';
import { delegatedHarnessLabel } from '../../../harness/delegation/child-label.js';
import type { DeliveryDeps } from '../../../harness/delegation/delivery.js';
import { runOpenCodeApi, type OpenCodeApiRunner } from '../../../harness/delegation/opencode-api.js';
import { openCodeSessionFor, selectOpenCodeSession, type OpenCodeSessionHost } from '../../../harness/delegation/opencode-session.js';
import type { RunRecord } from '../../../harness/delegation/run/record.js';
import type { KeepAliveSetting } from '../../../harness/keep/alive/setting.js';
import type { WorkspaceRequest } from '../../../harness/delegation/run/lifecycle.js';
import type { ServerFrame } from '../../protocol-frames.js';
import { startRemoteDelivery } from './terminal.js';
import type { RemoteProcesses } from '../processes/index.js';
import type { RemoteRunClones } from '../run-clones.js';

// The launch flags a delegated child was spawned with, announced beside its identity so the
// caller's projected tab shows the same metadata icons the far launch carried.
export type ChildLaunchFlags = Readonly<{
  autoApprove?: boolean; autoResume?: boolean; browser?: boolean; mcp?: boolean; memory?: boolean;
}>;

export type RemoteSessionDeps = Readonly<{
  processes: RemoteProcesses;
  openCodeApi?: OpenCodeApiRunner;
  directoryOf: (runId: string) => string | undefined;
  deliveryRole?: Pick<DeliveryDeps, 'onFirstPromptShifted' | 'onWorking'>;
}>;

// Delivery starts only after the OpenCode private session has applied and measured the requested
// model, so the first prompt can never reach the child before its model does. A selection failure
// reaches the caller's startup-failure edge, which the far launch settles or diverts per attempt.
export function startRemoteDeliveryAfterSelection(
  deps: RemoteSessionDeps,
  record: RunRecord,
  processId: string,
  launch: NormalizedLaunch,
  sessionId: string | undefined,
  failStartup: (reason: string) => void,
): void {
  let failed = false;
  void selectSession(deps, record, launch, sessionId, (reason) => { failed = true; failStartup(reason); })
    .then(() => {
      if (!failed) startRemoteDelivery(record, deps.processes, processId, failStartup, deps.deliveryRole);
    })
    .catch((error: unknown) => { failStartup(errorText(error)); });
}

function sessionHost(deps: RemoteSessionDeps, record: RunRecord): OpenCodeSessionHost {
  const processId = record.runId;
  return {
    terminalIdFor: () => (deps.processes.states().some((process) => process.id === processId) ? processId : undefined),
    cwdOf: () => deps.directoryOf(record.runId),
  };
}

// OpenCode has no effort flag, so its model variant is applied to the private session the child's
// own standalone server owns, before any first prompt, exactly as the local launch does. A result
// that arrives after the run settled changes nothing.
async function selectSession(
  deps: RemoteSessionDeps,
  record: RunRecord,
  launch: NormalizedLaunch,
  sessionId: string | undefined,
  failStartup: (reason: string) => void,
): Promise<void> {
  const model = launch.model;
  if (launch.harness !== 'opencode' || model === undefined) return;
  const processId = record.runId;
  const session = await openCodeSessionFor(sessionHost(deps, record), processId, deps.openCodeApi ?? runOpenCodeApi, {
    signal: record.abortController.signal,
    settled: () => record.terminalStatus !== undefined,
    since: Date.parse(record.updatedAt),
    ...(sessionId !== undefined && { sessionId }),
  });
  if (record.terminalStatus !== undefined) return;
  if (session === undefined) {
    failStartup('The OpenCode session for the child is unavailable.');
    return;
  }
  const outcome = await selectOpenCodeSession(session, model, launch.effort);
  if (record.terminalStatus !== undefined) return;
  if ('refusal' in outcome) failStartup(outcome.refusal.reason ?? outcome.refusal.message);
}

// The far launch's child-attach bookkeeping: the settlement watcher is registered once per run at
// its first attempt, the near side is told once per spawn that a child was created and started, and
// the run-clone leases and directories are tracked per run ID across attempts.
export class RemoteChildAttach {
  private readonly watched = new Set<string>();
  private readonly announced = new Set<string>();
  private readonly leases = new Map<string, string>();
  private readonly released = new Set<string>();
  private readonly directories = new Map<string, string>();

  constructor(
    private readonly send: (frame: ServerFrame) => void,
    private readonly processes: RemoteProcesses,
    private readonly runClones: Pick<RemoteRunClones, 'create' | 'release'>,
  ) {}

  directoryOf(runId: string): string | undefined {
    return this.directories.get(runId);
  }

  lease(id: string, label: string): void {
    this.leases.set(id, label);
  }

  resetAttempt(record: RunRecord): void {
    this.directories.delete(record.runId);
    this.released.delete(record.runId);
    this.leases.delete(record.runId);
  }

  requestWorkspace(record: RunRecord): WorkspaceRequest {
    return remoteWorkspaceRequest(this.runClones, this.directories, record);
  }

  async releaseLease(id: string): Promise<void> {
    await releaseRemoteLease({
      leases: this.leases,
      released: this.released,
      runClones: this.runClones,
    }, id);
  }

  watch(record: RunRecord, processId: string): void {
    if (this.watched.has(processId)) return;
    this.watched.add(processId);
    record.settlementWaiters.add(() => {
      const status = record.terminalStatus;
      if (status === undefined) return;
      this.watched.delete(processId);
      this.processes.forgetChild(processId);
      if (!this.announced.has(processId)) return;
      this.send({ type: 'child-closed', id: processId, runId: record.runId, status });
    });
  }

  announce(
    record: RunRecord, processId: string, harness: string, title: string, model?: string, effort?: string, keepAlive?: KeepAliveSetting, role?: string,
    flags?: ChildLaunchFlags, directory?: string,
  ): void {
    this.announced.add(processId);
    this.send({
      type: 'child-created', id: processId, runId: record.runId, title, harness, caller: record.caller.label,
      ...(model !== undefined && { model }), ...(effort !== undefined && { effort }),
      ...(keepAlive !== undefined && { keepAlive }),
      ...(role !== undefined && { role }), ...(directory !== undefined && { directory }),
      ...(flags?.autoApprove !== undefined && { autoApprove: flags.autoApprove }),
      ...(flags?.autoResume !== undefined && { autoResume: flags.autoResume }),
      ...(flags?.browser !== undefined && { browser: flags.browser }),
      ...(flags?.mcp !== undefined && { mcp: flags.mcp }),
      ...(flags?.memory !== undefined && { memory: flags.memory }),
    });
    this.send({ type: 'child-state', id: processId, runId: record.runId, state: 'started' });
  }
}

// The run's own workspace request over a run-clone label. Cancelling or releasing an unfinished
// reservation drops it without any directory removal; a ready one is released only after its
// child stops (see `releaseRemoteLease`).
export function remoteWorkspaceRequest(
  runClones: Pick<RemoteRunClones, 'create' | 'release'>,
  directories: Map<string, string>,
  record: RunRecord,
): WorkspaceRequest {
  const label = delegatedHarnessLabel(record.runId);
  const ready = (async () => {
    const result = await runClones.create(label);
    if (result.dir === undefined) throw new Error(result.error ?? 'The run clone is unavailable.');
    directories.set(record.runId, result.dir);
  })();
  return {
    ready,
    cancel: () => { void runClones.release(label); },
    release: async () => { await runClones.release(label); },
  };
}

export type RemoteLeaseDeps = Readonly<{
  leases: Map<string, string>;
  released: Set<string>;
  runClones: Pick<RemoteRunClones, 'release'>;
}>;

export async function releaseRemoteLease(deps: RemoteLeaseDeps, id: string): Promise<void> {
  const label = deps.leases.get(id);
  if (label === undefined || deps.released.has(label)) return;
  deps.released.add(label);
  deps.leases.delete(id);
  try {
    await deps.runClones.release(label);
  } catch {
    // The run is already settled; a failed release cannot change its outcome.
  }
}
