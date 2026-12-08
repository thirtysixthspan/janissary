import { spawnPty } from '../pty.js';
import { shellStartupEnvironment } from '../shell/zsh-startup/script.js';
import { ZshStartupDirectory } from '../shell/zsh-startup/directory.js';
import { harnessSpawnEnv } from '../harness/scratch-dir.js';
import { messageBus } from '../bus.js';

import type { ScreenCapture } from '../harness/screen.js';
import { buildHarnessDetection, type HarnessDetection } from './serve-processes-detect.js';
import { normalizeSpawnFrame } from './process-state.js';
import { FarSideMcp } from './serve-mcp.js';
import { PendingSpawns } from './serve-pending-spawns.js';
import { withoutMcpEnvironment } from '../mcp/environment.js';
import { spawnPipeProcess } from './serve-pipe-process.js';
import type { McpLaunch } from '../mcp/manager.js';
import type { ProjectTokens } from '../project/tokens.js';
import type { RemoteProcessState, ServerFrame } from './protocol-frames.js';
import type { Entry, McpResultFrame, ProcessDelegation, ProcessResources, RemoteSpawnOptions, SpawnFrame } from './serve-processes-types.js';
import { browserHandle, disposeProcessResources } from './serve-processes-dispose.js';
import { releaseSqlStore } from './serve-sql.js';
import { clearEntryStore } from './serve-processes-store.js';
import { cancelSqlArtifacts } from './serve-sql-artifacts.js';
import { restoreAdoptedScope } from './serve-adopt.js';
import { reportFarStoreReady } from './serve-store-ready.js';
import { processShellCwd } from './serve-processes-cwd.js';
import { PendingQuestions } from './serve-pending-questions.js';
import { ProcessWrites } from './serve-processes-writes.js';
import { busyStatesOf, forgetChildOf, latestCaptureOf, processStates, resumeDeliveredTo } from './serve-processes-reads.js';

export class RemoteProcesses {
  private entries = new Map<string, Entry>();
  private zshStartup = new ZshStartupDirectory();
  private mcp?: FarSideMcp;
  private disconnectedAt?: number;
  private pending = new PendingSpawns();
  private readonly writes = new ProcessWrites(this.entries, this.pending);
  // Exposed to the far-side harness PTY so prompt writers can serialize with human typing.
  readonly boundary = this.writes.boundary;
  private delegation?: ProcessDelegation;
  private unsubscribeStoreReady: () => void;
  // Question calls in flight per process id, read by the delegation's terminal gate.
  readonly questions = new PendingQuestions();

  constructor(
    private send: (frame: ServerFrame) => void,
    private workspaceDir: string,
    private label: string,
    private tokens: ProjectTokens = {},
  ) {
    this.unsubscribeStoreReady = reportFarStoreReady(() => this.states(), send);
  }

  // The run host is built beside this table (see `serve-provision.ts`) and attached before any
  // harness spawns, so the far-side MCP endpoint it constructs already carries the delegation
  // executors. A table with no run host keeps the plain relaying endpoint.
  attachDelegation(delegation: ProcessDelegation): void { this.delegation = delegation; }

  spawn(frame: SpawnFrame, options: RemoteSpawnOptions = {}): Promise<void> | undefined {
    frame = normalizeSpawnFrame(frame);
    if (this.entries.has(frame.id) || this.pending.has(frame.id)) return restoreAdoptedScope(this.mcp, frame);
    if (frame.mode === 'pipe') {
      const pipe = spawnPipeProcess(frame.id, {
        workspaceDir: this.workspaceDir, tokens: this.tokens, name: frame.agentName ?? this.label,
        send: this.send, finish: (exitCode) => this.finish(frame.id, exitCode),
      });
      this.entries.set(frame.id, { ...pipe, frame });
      return;
    }
    if (frame.mcp !== true) {
      this.entries.set(frame.id, { ...this.spawnPty(frame, undefined, options), frame });
      return;
    }
    const endpoint = this.mcp ??= new FarSideMcp(this.send, frame.id, this.disconnectedAt, this.tokens, this.delegation);
    this.pending.begin(frame.id);
    return this.spawnWithMcp(frame, endpoint, options);
  }

  // A kill or `killAll` that arrived while the bind was awaited cancels the spawn, which rejects so
  // the caller answers it as that process's exit; a disposed or replaced endpoint does the same.
  private async spawnWithMcp(frame: SpawnFrame, endpoint: FarSideMcp, options: RemoteSpawnOptions): Promise<void> {
    let mcp: McpLaunch;
    try {
      mcp = await endpoint.launch(frame.id, frame.memory === true, frame.mcpScope, options.memoryId);
    } catch (error) {
      this.pending.end(frame.id);
      throw error;
    }
    const held = this.pending.end(frame.id);
    if (held === undefined || this.mcp !== endpoint) endpoint.revoke(frame.id);
    if (held === undefined || this.mcp !== endpoint) throw new Error(`Spawn ${frame.id} was cancelled before it started.`);
    const { child } = options;
    const store = mcp.memory;
    this.entries.set(frame.id, { ...this.spawnPty(frame, mcp, options), frame, ...(store !== undefined && { store }), ...(child !== undefined && { child }) });
    if (store !== undefined) this.send({ type: 'store-ready', id: frame.id, store });
    if (held.size !== undefined) this.resize(frame.id, held.size.cols, held.size.rows);
    for (const data of held.input) this.input(frame.id, data);
  }

  // One entry per process still running, in spawn order. An exited process has already been removed
  // by `finish`, so an empty list means the workspace is holding nothing.
  states(): RemoteProcessState[] { return processStates(this.entries); }

  forgetChild(id: string): void { forgetChildOf(this.entries, id); }

  storeFor(id: string): string | undefined { return this.entries.get(id)?.store; }

  clearStore(id: string): void { clearEntryStore(this.entries, id, this.send, () => this.states()); }

  // Raw write: automated prompt writers, pending spawns, and detection keystrokes.
  input(id: string, data: string): void { this.writes.write(id, data); }

  // Client keystrokes: held while an automated write owns the process and replayed after it.
  humanInput(id: string, data: string): void { this.writes.input(id, data); }

  resize(id: string, cols: number, rows: number): void { this.writes.resize(id, cols, rows); }

  kill(id: string): void {
    this.writes.invalidate(id);
    this.delegation?.processClosed(id);
    if (this.pending.cancel(id)) return;
    this.entries.get(id)?.kill();
    releaseSqlStore(id);
  }

  // The latest screen capture for a harness process's detection pipeline, or undefined when it has
  // none yet (no bytes settled) or `id` names a process with no detection at all (not a harness, or
  // already exited). Backs `capture-request` (decision 15/16 of the auto-accept-while-detached plan):
  // a fresh on-demand snapshot, live or from a parked peer, without a full attach.
  latestCapture(id: string): ScreenCapture | undefined { return latestCaptureOf(this.entries, id); }

  // Every harness process's current busy/ready state, for `DetachedPeer.accept()` to send as a
  // one-shot `busy-transition` on attach (decision 20 of the auto-accept-while-detached plan).
  busyStates(): Array<{ id: string; busy: boolean; unread: boolean }> { return busyStatesOf(this.entries); }

  // The client's answer to a `resume-event` it has already acted on: the scheduled resume left that
  // process's tab schedule, delivered or cancelled, so this side's detector may report a fresh limit.
  // An id with no detection — a plain PTY, an agent process, or one already exited — is ignored.
  resumeDelivered(id: string): void { resumeDeliveredTo(this.entries, id); }

  // The harness detection beside one process, for the far-side run continuation that observes its
  // captures, parked state, and delivered resume: the spawn's own reader, never a second one.
  detectionFor(id: string): HarnessDetection | undefined { return this.entries.get(id)?.detection; }

  mcpResult(frame: McpResultFrame): void { this.mcp?.result(frame); }

  mcpPendingCalls(): string[] | undefined { return this.mcp?.replayableCalls(); }

  linkChanged(disconnectedAt: number | undefined): void {
    this.disconnectedAt = disconnectedAt;
    this.mcp?.linkChanged(disconnectedAt);
    this.delegation?.linkChanged(disconnectedAt);
  }

  killAll(): void {
    this.delegation?.dispose();
    this.pending.cancelAll();
    for (const entry of this.entries.values()) {
      entry.kill();
      disposeProcessResources(entry);
    }
    this.entries.clear();
    this.mcp?.revokeAll();
    this.mcp?.dispose();
    this.mcp = undefined;
    this.zshStartup.dispose();
    this.unsubscribeStoreReady();
  }

  private spawnPty(frame: SpawnFrame, mcp?: McpLaunch, options: RemoteSpawnOptions = {}): ProcessResources {
    const shell = frame.shell;
    const workspaceDir = options.workspaceDir ?? this.workspaceDir;
    const label = options.label ?? this.label;
    const cwd = shell === undefined ? workspaceDir : processShellCwd(this.workspaceDir, frame.cwd);
    // The remote builds its own copy of the harness environment, browser and MCP endpoint included:
    // both name ports and mints tokens on this host, so neither could have been computed on the other
    // side and shipped over. `spawn` awaits the endpoint bind first, so the URL placed here is one
    // this host actually bound. Frames for this id that arrived during that wait were held by
    // `PendingSpawns`: a kill or `killAll` cancelled the spawn before it got here, and input and the
    // latest resize are replayed once the entry exists.
    const spawnEnv = frame.harness === undefined
      ? { env: undefined, handle: undefined }
      : harnessSpawnEnv({
        name: frame.harness, cwd: workspaceDir, label, browser: frame.browser ?? false,
        mcp,
        // The message travels with the frame: only this host saw the browser's own output, and the
        // tab that needs it is on the other side of the ssh transport.
        onBrowserGone: (message) => this.send({ type: 'browser-exited', id: frame.id, message }),
        onBrowserStarted: () => this.send({ type: 'browser-started', id: frame.id }),
      });
    const browser = browserHandle(spawnEnv.handle);
    // A throw here leaves before `spawn` records the entry, so neither `kill` nor `finish` will ever
    // reach the browser recorded a line above. Give it back here or nothing will.
    let session;
    try {
      // What this host publishes wins over overrides shipped in the frame: a local value naming a
      // port or a token on this machine would point the harness somewhere it must not reach.
      const incomingEnv = frame.env === undefined || frame.harness === undefined
        ? frame.env : withoutMcpEnvironment(frame.env);
      const launch = frame.launch ?? (shell === undefined ? undefined : { shell: 'zsh', args: [] });
      const extraEnv = shell === undefined
        ? (spawnEnv.env === undefined ? incomingEnv : { ...incomingEnv, ...spawnEnv.env })
        : {
          ...incomingEnv,
          ...spawnEnv.env,
          ...shellStartupEnvironment(this.zshStartup.path(), shell.nonce, frame.env?.ZDOTDIR ?? process.env.ZDOTDIR),
        };
      session = spawnPty(
        frame.program,
        frame.command,
        cwd,
        {
          onData: (_id, data) => {
            this.send({ type: 'output', id: frame.id, data });
            messageBus.emit('pty', { type: 'data', id: frame.id, data });
          },
          onExit: (_id, exitCode) => {
            messageBus.emit('pty', { type: 'exit', id: frame.id, exitCode });
            this.finish(frame.id, exitCode);
          },
        },
        frame.cols,
        frame.rows,
        { workspaceDir, offline: frame.offline, tokens: this.tokens },
        extraEnv,
        frame.harness === undefined ? launch : { ...launch, harness: true },
      );
    } catch (error) {
      browser?.close();
      throw error;
    }
    const resources: ProcessResources = {
      kill: () => { browser?.close(); session.kill(); },
      writer: (data) => session.write(data),
      resizer: (cols, rows) => session.resize(cols, rows),
      browser,
    };
    if (frame.harness !== undefined) {
      resources.detection = buildHarnessDetection(
        frame.id, frame.harness, frame.cols, frame.rows, frame.autoApprove ?? false, frame.autoResume ?? false,
        (keystroke) => this.input(frame.id, keystroke), this.send, options.resume,
      );
    }
    return resources;
  }

  private finish(id: string, exitCode: number): void {
    this.writes.invalidate(id);
    const entry = this.entries.get(id);
    this.entries.delete(id);
    this.questions.clear(id);
    this.mcp?.revoke(id);
    cancelSqlArtifacts(id);
    if (entry !== undefined) disposeProcessResources(entry);
    this.delegation?.processFinished(id);
    this.send({ type: 'exit', id, exitCode });
  }
}
