import { spawnPty, type LocalPtyLaunch, type PtySession } from './pty.js';
import type { SandboxOptions } from './sandbox/index.js';
import { messageBus } from './bus.js';
import { getProjectTokens } from './project/tokens.js';
import { createRemotePtySession, type RemotePtyOptions } from './remote/pty-session.js';
import type { RemoteChannel } from './remote/channel/index.js';
import type { Managers } from './managers.js';
import { WriteBoundary } from './harness/write-boundary.js';

// Owns the live PTY sessions (keyed by their id) backing harness and plugin terminals, plus the dimensions new PTYs are spawned at. The controller
// owns the tabs these PTYs belong to; this module owns the sessions and their I/O, handing
// tab-affecting events back through the host.
export class PseudoterminalManager {
  private ptys = new Map<string, {
    session: PtySession; tabLabel: string; transport?: boolean; onInput?: (data: string) => void;
  }>();
  private cols = 80;
  private rows = 24;
  private remoteCounter = 0;

  // Serializes automated prompt writes on one PTY and holds human typing out of their
  // paste-and-Enter span. Owned here because this manager owns the PTY ids and their lifecycle:
  // a close, exit, kill, or replacement invalidates the boundary entry for that id.
  readonly boundary = new WriteBoundary((id, data) => { this.input(id, data); });

  constructor(private managers: Managers) {}

  // Spawn a PTY running `command` (with `program` as its display label) in `cwd`, register it under
  // the owning tab's `label`, and return its id. Output and exit route back through the host.
  // `workspaceDir`/`offline`, when the owning tab is workspaced, confine the process via Seatbelt.
  // `extraEnv`, when given, is merged over the spawned process's environment (e.g. a harness-specific
  // override that isn't part of Seatbelt confinement). `launch` names the shell and its argv, for a
  // tab whose body is a shell rather than a program run through one.
  spawn(
    label: string, program: string, command: string, cwd: string,
    workspaceDir?: string, offline?: boolean, extraEnv?: NodeJS.ProcessEnv, launch?: LocalPtyLaunch,
  ): string {
    const session = spawnPty(program, command, cwd, {
      onData: (id, data) => messageBus.emit('pty', { type: 'data', id, data }),
      onExit: (id, exitCode) => this.handleExit(id, exitCode),
    }, this.cols, this.rows, {
      workspaceDir,
      offline,
      tokens: workspaceDir ? getProjectTokens() : undefined,
    }, extraEnv, launch);
    this.ptys.set(session.id, { session, tabLabel: label });
    return session.id;
  }

  // Re-point a freshly spawned entry at the label its owning tab was finally allocated.
  //
  // A plugin tab's label does not exist while its payload factory runs — `addPluginTab` mints it
  // afterwards — so a plugin that spawns during that factory can only hand the id over and let the
  // caller adopt it once the tab exists. Adopting rather than spawning against a stand-in label is
  // what makes `closeTab` kill the session through the ordinary per-tab release walk, and what makes
  // `terminalsFor` list it as one of that tab's own connections.
  adopt(ptyId: string, label: string): void {
    const entry = this.ptys.get(ptyId);
    if (entry) entry.tabLabel = label;
  }

  // Whether a session is still registered. A plugin tab that reconnects to a shell that exited while
  // it was away holds the payload of a process nobody told it about, and this is how it finds out.
  isRunning(ptyId: string): boolean {
    return this.ptys.has(ptyId);
  }

  // Whether a session is still registered *and* belongs to one of `labels`. Distinct from `isRunning`,
  // which answers for whatever id it is handed and is right for the host's own callers: pty ids come
  // from a plain counter, so a plugin holding one could enumerate them and learn which other processes
  // in the window are alive. The owner is read from the registry rather than tracked beside it, so the
  // answer cannot drift from the session `closeTab` reaps.
  isRunningFor(ptyId: string, labels: readonly string[]): boolean {
    const entry = this.ptys.get(ptyId);
    return entry !== undefined && labels.includes(entry.tabLabel);
  }

  // Spawn a PTY whose bytes are handed to `handlers.onData` instead of being published on the bus —
  // a remote channel's `ssh -t … janus remote-serve` session, whose output is a framed transport
  // rather than a terminal stream once its handshake lands. It is registered like any other PTY so
  // client keystrokes (`input`), `closeTab`, and `closeAll` all reach it, but marked as a transport
  // so it is never listed as one of the tab's `terminal:` connections.
  //
  // `handlers.onInput`, when given, receives the client's keystrokes instead of the PTY: once a
  // transport is framed, a stray key written straight into it would corrupt the stream, so its owner
  // decides where each keystroke goes.
  spawnTransport(
    label: string, program: string, command: string, cwd: string,
    handlers: { onData: (data: string) => void; onExit: () => void; onInput?: (data: string) => void },
    options?: { sandbox?: SandboxOptions; shellArgs?: string[] },
  ): PtySession {
    const session = spawnPty(program, command, cwd, {
      onData: (_id, data) => handlers.onData(data),
      onExit: (id, exitCode) => { this.handleExit(id, exitCode); handlers.onExit(); },
    }, this.cols, this.rows, options?.sandbox, undefined,
    options?.shellArgs === undefined ? undefined : { args: options.shellArgs });
    this.ptys.set(session.id, { session, tabLabel: label, transport: true, onInput: handlers.onInput });
    return session;
  }

  // Register a process running on another machine as one of this tab's PTYs. The session satisfies
  // `PtySession`, so `input`, `resizeOne`, `kill`, `terminalsFor`, `closeTab`, and `closeAll` reach
  // it unchanged; an inbound exit frame is routed into the same private `handleExit` a local PTY's
  // own exit handler calls, so the exit bus event and the inline-card status
  // update all happen identically.
  //
  // `recordedId` adopts a spawn id the far side already knows instead of minting one. That is what
  // makes an attach bind to the process already running out there: the channel attaches under the
  // recorded id — claiming whatever the peer replayed for it — and the `spawn` frame that follows is
  // one `RemoteProcesses.spawn` ignores, because an id it already holds is not spawned twice.
  registerRemotePty(
    label: string, channel: RemoteChannel, options: Omit<RemotePtyOptions, 'id' | 'cols' | 'rows'>,
    recordedId?: string,
  ): string {
    const id = recordedId ?? `rpty${++this.remoteCounter}`;
    // A recorded id can replace a session that already owned the id; the old held input must not
    // replay into the replacement.
    this.boundary.invalidate(id);
    const session = createRemotePtySession(
      channel,
      this.managers,
      { ...options, id, cols: this.cols, rows: this.rows, agentName: label },
      (exitCode) => this.handleExit(id, exitCode),
    );
    this.ptys.set(id, { session, tabLabel: label });
    return id;
  }

  // Forward client keystrokes to a PTY, or to a transport's own input handler when it has one.
  input(id: string, data: string): void | false {
    const entry = this.ptys.get(id);
    if (entry === undefined) return false;
    if (entry.onInput !== undefined) return entry.onInput(data);
    return entry.session.write(data);
  }

  // Client keystrokes: held while an automated prompt write owns this PTY, so they replay after
  // its submit instead of landing inside the paste. Any other PTY writes straight through.
  humanInput(id: string, data: string): void {
    messageBus.emit('pty', { type: 'human-input', id, data });
    if (!this.boundary.hold(id, data)) this.input(id, data);
  }

  // Resize a single PTY (a client viewport change) and mirror the new size onto the bus so
  // server-side observers (the harness screen reader) track the real PTY's dimensions.
  resizeOne(id: string, cols: number, rows: number): void {
    const entry = this.ptys.get(id);
    if (!entry) return;
    entry.session.resize(cols, rows);
    messageBus.emit('pty', { type: 'resize', id, cols, rows });
  }

  // Kill a single PTY; its exit then flows through `handleExit`.
  kill(id: string): void {
    this.boundary.invalidate(id);
    this.ptys.get(id)?.session.kill();
  }

  // Set the dimensions new PTYs spawn at (the client's terminal size).
  resize(cols: number, rows: number): void { this.cols = cols; this.rows = rows; }

  // The dimensions new PTYs spawn at, for observers that mirror a PTY's screen.
  spawnDimensions(): { cols: number; rows: number } { return { cols: this.cols, rows: this.rows }; }

  // The tab that owns a registered process, for a far host that names a caller by its process id.
  // A transport is never a process, so it owns nothing here.
  ownerOf(id: string): string | undefined {
    const entry = this.ptys.get(id);
    return entry === undefined || entry.transport === true ? undefined : entry.tabLabel;
  }

  terminalIdFor(label: string): string | undefined {
    for (const [id, entry] of this.ptys) {
      if (entry.tabLabel === label && !entry.transport) return id;
    }
    return undefined;
  }

  // The program names of a tab's live PTYs, for the connections panel and completion
  // (`terminal:<program>`). A remote tab's ssh transport is skipped: it is listed as that tab's
  // `ssh:<destination>` row instead of masquerading as one of its processes.
  terminalsFor(label: string): string[] {
    const programs: string[] = [];
    for (const [, entry] of this.ptys) {
      if (entry.tabLabel === label && !entry.transport) programs.push(entry.session.program);
    }
    return programs;
  }

  // Kill a tab's first live PTY running `program` (`connections close terminal:<program>`); its exit
  // then flows through `handleExit`. A transport never matches, for the same reason `terminalsFor`
  // never lists one. Returns false when the tab has no such PTY.
  killTerminal(label: string, program: string): boolean {
    for (const [, entry] of this.ptys) {
      if (entry.tabLabel === label && !entry.transport && entry.session.program === program) {
        entry.session.kill();
        return true;
      }
    }
    return false;
  }

  // A shared remote channel's ssh transport is not owned by its launching tab anymore. Before
  // that tab closes, move only the transport record to another label using the channel so ordinary
  // per-tab PTY cleanup can still reap the tab's remote processes without killing the connection.
  reassignTransports(fromLabel: string, toLabel: string): void {
    for (const entry of this.ptys.values()) {
      if (entry.tabLabel === fromLabel && entry.transport) entry.tabLabel = toLabel;
    }
  }

  closeTab(label: string): void {
    for (const [id, entry] of this.ptys) {
      if (entry.tabLabel !== label || entry.transport === true) continue;
      this.boundary.invalidate(id);
      entry.session.kill();
      this.ptys.delete(id);
    }
  }

  // Kill every PTY (app shutdown).
  closeAll(): void {
    for (const [id, entry] of this.ptys) {
      if (this.isRemoteTransport(id, entry)) continue;
      this.boundary.invalidate(id);
      entry.session.kill();
      this.ptys.delete(id);
    }
  }

  private isRemoteTransport(id: string, entry: { tabLabel: string; transport?: boolean }): boolean {
    return entry.transport === true && this.managers.remote?.get(entry.tabLabel)?.ptyId === id;
  }

  dispose(): void {
    this.closeAll();
  }

  // Drop the exited PTY from the registry, update inline
  // terminal card entries, then let the controller handle harness updates and client notification.
  private handleExit(id: string, exitCode: number): void {
    this.boundary.invalidate(id);
    const hadEntry = this.ptys.delete(id);


    // Update inline terminal card status in the log.
    if (hadEntry) {
      for (const tab of this.managers.tab.tabs) {
        const index = tab.log.findIndex((e) => e.terminal?.ptyId === id);
        if (index !== -1) {
          const log = [...tab.log];
          log[index] = { ...log[index], terminal: { ...log[index].terminal!, status: 'exited', exitCode } };
          tab.log = log;
          messageBus.emit('transcript', { type: 'entry:updated', tabLabel: tab.label, tab });
        }
      }
    }

    messageBus.emit('pty', { type: 'exit', id, exitCode });
    messageBus.emit('state', { type: 'dirty' });
  }
}
