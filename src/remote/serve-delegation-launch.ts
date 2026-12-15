import { errorText } from '../error-text.js';
import { supportsHarnessAutoApprove } from '../harness/auto-approve.js';
import { supportsHarnessAutoResume } from '../harness/auto-resume.js';
import type { NormalizedLaunch } from '../harness/delegation/admission.js';
import { delegatedHarnessLabel } from '../harness/delegation/child-label.js';
import { EventDelivery } from '../harness/delegation/events.js';
import { CHILD_EXITED_REASON, CHILD_TAB_CLOSED_REASON } from '../harness/delegation/run-launch-outcome.js';
import { runOpenCodeApi, type OpenCodeApiRunner } from '../harness/delegation/opencode-api.js';
import { createOpenCodeSessionIf, openCodeSessionFor, selectOpenCodeSession, type OpenCodeSessionHost } from '../harness/delegation/opencode-session.js';
import type { RunCaller, RunRecord } from '../harness/delegation/run-record.js';
import type { WorkspaceRequest } from '../harness/delegation/run-lifecycle.js';
import { attachRunChild, settleRun, transitionRun } from '../harness/delegation/run-settlement.js';
import type { RunService } from '../harness/delegation/run-service.js';
import { HARNESS_COMMANDS, buildHarnessCommand } from '../harness/index.js';
import { optionalModelAndEffort } from '../harness/identity-env.js';
import type { ServerFrame } from './protocol-frames.js';
import { callerTerminalDeps, startRemoteContinuation, startRemoteDelivery } from './serve-delegation-terminal.js';
import type { RemoteProcesses } from './serve-processes.js';
import type { SpawnFrame } from './serve-processes-types.js';
import type { RemoteRunClones } from './serve-run-clones.js';

export type RunCloneLeaseOwner = Pick<RemoteRunClones, 'create' | 'release'>;

export type RemoteRunLaunchOptions = Readonly<{
  processes: RemoteProcesses;
  runClones: RunCloneLeaseOwner;
  send: (frame: ServerFrame) => void;
  // The OpenCode API runner the private-session selection reaches. Production uses the child's
  // installed CLI; tests inject a fake.
  openCodeApi?: OpenCodeApiRunner;
  now?: () => string;
}>;

// The far host's launch orchestration: it leases a run clone, starts the delegated child in it
// through the same process table the caller's PTY lives in, and ties the child's exit and the
// clone's release together. The run service, records, and question routing are the host-independent
// ones; only the terminal and workspace adapters differ from the local launch.
export class RemoteRunLaunch {
  private readonly directories = new Map<string, string>();
  private readonly leases = new Map<string, string>();
  private readonly released = new Set<string>();
  private readonly announced = new Set<string>();
  private disposed = false;

  constructor(private readonly service: RunService, private readonly options: RemoteRunLaunchOptions) {}

  start(record: RunRecord, launch: NormalizedLaunch): void {
    new EventDelivery(record, {
      ...callerTerminalDeps(this.options.processes, record.caller),
      writes: this.service.callerWrites,
    }).start();
    if (record.terminalStatus !== undefined) return;
    void this.service.provision(record, {
      requestWorkspace: (record) => this.requestWorkspace(record),
      spawnChild: (record) => this.spawnChild(record, launch),
    });
  }

  // One lifecycle edge per child process, for the projected tab on the caller's side. The run's
  // authoritative state never travels with them.
  processFinished(id: string): void {
    if (this.disposed) return;
    const caller: RunCaller = { label: id, incarnation: id };
    const childRun = this.childRunFor(caller);
    if (childRun !== undefined && childRun.terminalStatus === undefined) {
      settleRun(childRun, { status: 'failed', reason: CHILD_EXITED_REASON, now: this.now() });
    }
    void this.releaseLease(id);
    this.service.discardCallerSession(caller);
  }

  // The near side closed the tab that drove this child: a deliberate end, settled with the same
  // reason a local tab close uses, so the PTY exit it causes finds a terminal record rather than
  // being recorded as an unexpected harness exit.
  processClosed(id: string): void {
    if (this.disposed) return;
    const childRun = this.childRunFor({ label: id, incarnation: id });
    if (childRun === undefined || childRun.terminalStatus !== undefined) return;
    settleRun(childRun, { status: 'cancelled', reason: CHILD_TAB_CLOSED_REASON, now: this.now() });
  }

  private childRunFor(caller: RunCaller): RunRecord | undefined {
    return this.service.clarificationTarget(caller);
  }

  dispose(): void { this.disposed = true; }

  // The run's own workspace request over a RemoteRunClones label. Cancelling or releasing an
  // unfinished reservation drops it without any directory removal; a ready one is released only
  // after its child stops (see `releaseLease`).
  private requestWorkspace(record: RunRecord): WorkspaceRequest {
    const label = record.runId;
    const ready = (async () => {
      const result = await this.options.runClones.create(label);
      if (result.dir === undefined) throw new Error(result.error ?? 'The run clone is unavailable.');
      this.directories.set(record.runId, result.dir);
    })();
    return {
      ready,
      cancel: () => { void this.options.runClones.release(label); },
      release: async () => { await this.options.runClones.release(label); },
    };
  }

  private async spawnChild(record: RunRecord, launch: NormalizedLaunch): Promise<void> {
    const harness = launch.harness;
    if (harness === undefined) throw new Error('The launch has no harness.');
    const directory = this.directories.get(record.runId);
    if (directory === undefined) throw new Error('The run clone is not ready.');
    const processId = record.runId;
    const label = delegatedHarnessLabel(harness, record.runId);
    // The run host owns this child's usage-limit continuation too: its resume is scheduled and
    // written here, never on the near-side tab schedule that an ordinary remote tab uses.
    const continuation = startRemoteContinuation({
      processes: this.options.processes,
      record,
      processId,
      harnessName: harness,
      now: () => new Date(this.now()),
    });
    // The child's session is created before it spawns and its TUI adopts it with `-s`, because
    // the TUI persists a session only once a first prompt is submitted and selection must
    // succeed before that prompt. A creation that answers no id spawns without one and
    // selection discovers as before.
    const sessionId = await createOpenCodeSessionIf(
      this.options.openCodeApi ?? runOpenCodeApi, directory,
      harness === 'opencode' && launch.model !== undefined, record.abortController.signal,
    );
    const frame: SpawnFrame = {
      type: 'spawn', id: processId, program: HARNESS_COMMANDS[harness],
      command: buildHarnessCommand(harness, launch.model, launch.effort, { mcp: true, delegated: true, session: sessionId }),
      mode: 'pty', harness, cols: 80, rows: 24, browser: true,
      ...optionalModelAndEffort(launch.model, launch.effort),
      autoApprove: supportsHarnessAutoApprove(harness),
      autoResume: supportsHarnessAutoResume(harness),
      mcp: true, memory: true, agentName: label, cwd: directory,
    };
    if (!attachRunChild(record, { label, processId, incarnation: processId }, this.now())) return;
    this.leases.set(processId, record.runId);
    record.stopChild = () => { this.options.processes.kill(processId); };
    this.watchSettlement(record, processId);
    try {
      await this.options.processes.spawn(frame, {
        workspaceDir: directory,
        label,
        ...(launch.memoryId !== undefined && { memoryId: launch.memoryId }),
        child: { runId: record.runId, title: label, caller: record.caller.label },
        resume: continuation.resume,
      });
    } catch (error) {
      await this.releaseLease(processId);
      throw error;
    }
    if (record.terminalStatus !== undefined) {
      this.options.processes.kill(processId);
      await this.releaseLease(processId);
      return;
    }
    transitionRun(record, { status: 'running', now: this.now() });
    continuation.start();
    this.announce(record, processId, harness, label);
    this.startDeliveryAfterSelection(record, processId, launch, sessionId);
  }

  // Delivery starts only after the OpenCode private session has applied and measured the
  // requested model, so the first prompt can never reach the child before its model does.
  private startDeliveryAfterSelection(record: RunRecord, processId: string, launch: NormalizedLaunch, sessionId?: string): void {
    void this.selectSession(record, launch, sessionId)
      .then(() => {
        startRemoteDelivery(record, this.options.processes, processId, (reason) => { this.failStartup(record, processId, reason); });
      })
      .catch((error: unknown) => { this.failStartup(record, processId, errorText(error)); });
  }

  // The far host's facts for session discovery: the child's process is live exactly while the
  // process table holds it, and its harness runs in the run clone directory.
  private sessionHost(record: RunRecord): OpenCodeSessionHost {
    const processId = record.runId;
    return {
      terminalIdFor: () => (this.options.processes.states().some((process) => process.id === processId) ? processId : undefined),
      cwdOf: () => this.directories.get(record.runId),
    };
  }

  // OpenCode has no effort flag, so its model variant is applied to the private session the
  // child's own standalone server owns, before any first prompt, exactly as the local launch
  // does. A result that arrives after the run settled changes nothing.
  private async selectSession(record: RunRecord, launch: NormalizedLaunch, sessionId?: string): Promise<void> {
    const model = launch.model;
    if (launch.harness !== 'opencode' || model === undefined) return;
    const processId = record.runId;
    const session = await openCodeSessionFor(this.sessionHost(record), processId, this.options.openCodeApi ?? runOpenCodeApi, {
      signal: record.abortController.signal,
      settled: () => record.terminalStatus !== undefined,
      since: Date.parse(record.updatedAt),
      ...(sessionId !== undefined && { sessionId }),
    });
    if (record.terminalStatus !== undefined) return;
    if (session === undefined) {
      this.failStartup(record, processId, 'The OpenCode session for the child is unavailable.');
      return;
    }
    const outcome = await selectOpenCodeSession(session, model, launch.effort);
    if (record.terminalStatus !== undefined) return;
    if ('refusal' in outcome) this.failStartup(record, processId, outcome.refusal.reason ?? outcome.refusal.message);
  }

  // The same latch as the local launch: settle first, and stop the child only when this report won.
  private failStartup(record: RunRecord, processId: string, reason: string): void {
    if (!settleRun(record, { status: 'failed', reason, now: this.now() })) return;
    this.options.processes.kill(processId);
  }

  private announce(record: RunRecord, processId: string, harness: string, title: string): void {
    this.announced.add(processId);
    this.options.send({
      type: 'child-created', id: processId, runId: record.runId, title, harness, caller: record.caller.label,
    });
    this.options.send({ type: 'child-state', id: processId, runId: record.runId, state: 'started' });
  }

  private watchSettlement(record: RunRecord, processId: string): void {
    record.settlementWaiters.add(() => {
      const status = record.terminalStatus;
      if (status === undefined) return;
      this.options.processes.forgetChild(processId);
      if (!this.announced.has(processId)) return;
      this.options.send({ type: 'child-closed', id: processId, runId: record.runId, status });
    });
  }

  private async releaseLease(id: string): Promise<void> {
    const label = this.leases.get(id);
    if (label === undefined || this.released.has(label)) return;
    this.released.add(label);
    this.leases.delete(id);
    try {
      await this.options.runClones.release(label);
    } catch {
      // The run is already settled; a failed release cannot change its outcome.
    }
  }

  private now(): string {
    return this.options.now?.() ?? new Date().toISOString();
  }
}
