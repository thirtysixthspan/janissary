import { supportsHarnessAutoApprove } from '../../../harness/auto/approve.js';
import { supportsHarnessAutoResume } from '../../../harness/auto/resume.js';
import type { NormalizedLaunch, RoleSnapshot } from '../../../harness/delegation/admission.js';
import { delegatedHarnessLabel } from '../../../harness/delegation/child-label.js';
import { EventDelivery } from '../../../harness/delegation/events.js';
import { CHILD_EXITED_REASON, CHILD_TAB_CLOSED_REASON } from '../../../harness/delegation/run/launch-outcome.js';
import { runOpenCodeApi, type OpenCodeApiRunner } from '../../../harness/delegation/opencode-api.js';
import { createOpenCodeSessionIf } from '../../../harness/delegation/opencode-session.js';
import type { RunCaller, RunRecord } from '../../../harness/delegation/run/record.js';
import { attachRunChild, settleRun, transitionRun } from '../../../harness/delegation/run/settlement.js';
import type { RunService } from '../../../harness/delegation/run/service.js';
import { HARNESS_COMMANDS, buildHarnessCommand } from '../../../harness/index.js';
import { optionalModelAndEffort } from '../../../harness/identity-env.js';
import type { ServerFrame } from '../../protocol-frames.js';
import { RemoteChildAttach, startRemoteDeliveryAfterSelection } from './attach.js';
import type { RemoteRoleAttemptToken } from './role-token.js';
import { RemoteRoleWalkDriver } from './role-walk.js';
import { callerTerminalDeps, startRemoteContinuation } from './terminal.js';
import type { RemoteProcesses } from '../processes/index.js';
import type { SpawnFrame } from '../processes/types.js';
import type { RemoteRunClones } from '../run-clones.js';

export type RunCloneLeaseOwner = Pick<RemoteRunClones, 'create' | 'release'>;

export type RemoteRunLaunchOptions = Readonly<{
  processes: RemoteProcesses;
  runClones: RunCloneLeaseOwner;
  send: (frame: ServerFrame) => void;
  // The OpenCode API runner the private-session selection reaches. Production uses the child's
  // installed CLI; tests inject a fake.
  openCodeApi?: OpenCodeApiRunner;
  now?: () => string;
  followTranscript?: (id: string, harness: string, dir: string, sessionId?: string) => void;
  // The far catalog copy each role entry is admitted against. The delegation reads its current
  // catalog through it, so a catalog update between attempts is honoured.
  isKnownModel?: (harness: string, model: string) => boolean;
}>;

// The far host's launch orchestration: it leases a run clone, starts the delegated child in it
// through the same process table the caller's PTY lives in, and ties the child's exit and the
// clone's release together. The run service, records, and question routing are the host-independent
// ones; only the terminal and workspace adapters differ from the local launch.
export class RemoteRunLaunch {
  private readonly roleDrivers = new Map<string, RemoteRoleWalkDriver>();
  private readonly attach: RemoteChildAttach;
  private disposed = false;

  constructor(private readonly service: RunService, private readonly options: RemoteRunLaunchOptions) {
    this.attach = new RemoteChildAttach(options.send, options.processes, options.runClones);
  }

  start(record: RunRecord, launch: NormalizedLaunch, snapshot?: RoleSnapshot): void {
    new EventDelivery(record, {
      ...callerTerminalDeps(this.options.processes, record.caller),
      writes: this.service.callerWrites,
    }).start();
    if (record.terminalStatus !== undefined) return;
    if (launch.role !== undefined && snapshot !== undefined && record.roleWalk !== undefined) {
      const driver = new RemoteRoleWalkDriver(record, {
        requestWorkspace: (attempt) => this.attach.requestWorkspace(attempt),
        spawn: (attempt, entryLaunch, token) => this.spawnChild(attempt, entryLaunch, token),
        kill: (attempt) => { this.options.processes.kill(attempt.runId); },
        releaseLease: (attempt) => this.attach.releaseLease(attempt.runId),
        resetAttempt: (attempt) => this.attach.resetAttempt(attempt),
        discardChildSession: (attempt) => {
          this.service.discardCallerSession({ label: attempt.runId, incarnation: attempt.runId });
        },
        unregister: (attempt) => { this.roleDrivers.delete(attempt.runId); },
        ...(this.options.isKnownModel !== undefined && { isKnownModel: this.options.isKnownModel }),
        now: () => this.now(),
      });
      this.roleDrivers.set(record.runId, driver);
      void driver.begin();
      return;
    }
    void this.service.provision(record, {
      requestWorkspace: (record) => this.attach.requestWorkspace(record),
      spawnChild: (record) => this.spawnChild(record, launch),
    });
  }

  // One lifecycle edge per child process, for the projected tab on the caller's side. The run's
  // authoritative state never travels with them.
  processFinished(id: string): void {
    if (this.disposed) return;
    const driver = this.roleDrivers.get(id);
    if (driver !== undefined) {
      driver.childFinished();
      return;
    }
    const caller: RunCaller = { label: id, incarnation: id };
    const childRun = this.childRunFor(caller);
    if (childRun !== undefined && childRun.terminalStatus === undefined) {
      settleRun(childRun, { status: 'failed', reason: CHILD_EXITED_REASON, now: this.now() });
    }
    void this.attach.releaseLease(id);
    this.service.discardCallerSession(caller);
  }

  // The near side closed the tab that drove this child: a deliberate end, settled with the same
  // reason a local tab close uses, so the PTY exit it causes finds a terminal record rather than
  // being recorded as an unexpected harness exit.
  processClosed(id: string): void {
    if (this.disposed) return;
    const driver = this.roleDrivers.get(id);
    if (driver !== undefined) {
      driver.childClosed();
      return;
    }
    const childRun = this.childRunFor({ label: id, incarnation: id });
    if (childRun === undefined || childRun.terminalStatus !== undefined) return;
    settleRun(childRun, { status: 'cancelled', reason: CHILD_TAB_CLOSED_REASON, now: this.now() });
  }

  private childRunFor(caller: RunCaller): RunRecord | undefined {
    return this.service.clarificationTarget(caller);
  }

  dispose(): void { this.disposed = true; }

  private async spawnChild(
    record: RunRecord, launch: NormalizedLaunch, token?: RemoteRoleAttemptToken,
  ): Promise<void> {
    const harness = launch.harness;
    if (harness === undefined) throw new Error('The launch has no harness.');
    const directory = this.attach.directoryOf(record.runId);
    if (directory === undefined) throw new Error('The run clone is not ready.');
    const processId = record.runId;
    const label = delegatedHarnessLabel(record.runId);
    // The run host owns this child's usage-limit continuation too: its resume is scheduled and
    // written here, never on the near-side tab schedule that an ordinary remote tab uses.
    const continuation = startRemoteContinuation({
      processes: this.options.processes,
      record,
      processId,
      harnessName: harness,
      now: () => new Date(this.now()),
      ...(token !== undefined && { limit: token.reporter }),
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
      ...optionalModelAndEffort(launch.model, launch.effort), ...(launch.keepAlive !== undefined && { keepAlive: launch.keepAlive }),
      autoApprove: supportsHarnessAutoApprove(harness),
      autoResume: supportsHarnessAutoResume(harness),
      mcp: true, memory: true, agentName: label, cwd: directory,
    };
    if (!attachRunChild(record, { label, processId, incarnation: processId }, this.now())) return;
    this.attach.lease(processId, label);
    record.stopChild = () => { this.options.processes.kill(processId); };
    this.attach.watch(record, processId);
    try {
      await this.options.processes.spawn(frame, {
        workspaceDir: directory,
        label,
        ...(launch.memoryId !== undefined && { memoryId: launch.memoryId }),
        child: {
          runId: record.runId, title: label, caller: record.caller.label,
          ...(record.roleWalk?.role !== undefined && { role: record.roleWalk.role }),
        },
        resume: continuation.resume,
      });
    } catch (error) {
      await this.attach.releaseLease(processId);
      throw error;
    }
    this.options.followTranscript?.(processId, harness, directory, sessionId);
    if (token !== undefined) token.spawned = true;
    if (record.terminalStatus !== undefined) {
      this.options.processes.kill(processId);
      await this.attach.releaseLease(processId);
      return;
    }
    transitionRun(record, { status: 'running', now: this.now() });
    continuation.start();
    this.attach.announce(record, processId, harness, label, launch.model, launch.effort, launch.keepAlive, record.roleWalk?.role, {
      autoApprove: frame.autoApprove, autoResume: frame.autoResume, browser: frame.browser, mcp: frame.mcp, memory: frame.memory,
    }, directory);
    this.startDeliveryAfterSelection(record, processId, launch, sessionId, token);
  }

  private startDeliveryAfterSelection(
    record: RunRecord,
    processId: string,
    launch: NormalizedLaunch,
    sessionId?: string,
    token?: RemoteRoleAttemptToken,
  ): void {
    startRemoteDeliveryAfterSelection({
      processes: this.options.processes,
      ...(this.options.openCodeApi !== undefined && { openCodeApi: this.options.openCodeApi }),
      directoryOf: (runId) => this.attach.directoryOf(runId),
      ...(token !== undefined && {
        deliveryRole: {
          onFirstPromptShifted: () => { token.firstPromptShifted = true; },
          onWorking: () => { token.reporter.reportCommit('working'); },
        },
      }),
    }, record, processId, launch, sessionId, (reason) => { this.failStartup(record, processId, reason, token); });
  }

  // The same latch as the local launch: settle first, and stop the child only when this report won.
  // A role attempt's startup failure is diverted to its walker instead of settling the run.
  private failStartup(record: RunRecord, processId: string, reason: string, token?: RemoteRoleAttemptToken): void {
    if (token !== undefined) {
      this.roleDrivers.get(record.runId)?.startupFailed(token, reason);
      return;
    }
    if (!settleRun(record, { status: 'failed', reason, now: this.now() })) return;
    this.options.processes.kill(processId);
  }

  private now(): string {
    return this.options.now?.() ?? new Date().toISOString();
  }
}
