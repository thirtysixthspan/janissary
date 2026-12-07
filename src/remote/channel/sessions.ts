import { PendingFrames, isChildFrame, type PendingFrame } from './pending.js';
import { spawnFrameState } from '../process-state.js';
import type { ClientFrame, RemoteProcessState, ServerFrame, ShellHistoryRun } from '../protocol-frames.js';
import type { ResumeReset } from '../../harness/auto-resume.js';

// One remote process id's I/O, and every map that is keyed by one. Kept out of `RemoteChannel`
// because the channel's own job is the transport's state machine — authenticating, framing,
// attaching — while this is the routing table underneath it: which listener owns an id, what was
// spawned under it, and what arrived for an id whose listener does not exist yet.

// What one remote process id wants from the inbound stream. Registered by the remote `PtySession`
// and the remote shell adapter, which are the only two shapes local code consumes.
export type SessionListener = {
  onOutput: (data: string) => void;
  onExit: (exitCode: number) => void;
  // The process's retained history, replayed as ordered runs when an attach rebuilds its tab. Only
  // the remote shell adapter takes one: a pty redraws from its output frame instead.
  onHistory?: (runs: readonly ShellHistoryRun[]) => void;
  // A detected (and possibly approved) permission gate. Only a remote harness's `PtySession` takes
  // one — see `createRemotePtySession` in `./pty-session.js`.
  onGateEvent?: (message: string, capturedAt: number, replayed: boolean, capture?: string) => void;
  // The harness's current busy/ready state, and whether the transition should mark the tab unread.
  onBusyTransition?: (busy: boolean, unread: boolean) => void;
  // A recognized subscription limit and the reset clause it states. Only a remote harness's
  // `PtySession` takes one — see `createRemotePtySession` in `./pty-session.js`.
  onResumeEvent?: (reset: ResumeReset, capturedAt: number, replayed: boolean, capture?: string) => void;
  // The limit a resume-event reported has cleared before its reset, so the scheduled resume is
  // withdrawn. Taken by the same remote harness `PtySession` as `onResumeEvent`.
  onResumeCancel?: () => void;
  // A delegated child's tab projection: the identity that creates or updates the tab, one
  // lifecycle edge at a time, and the terminal status that closes it. All three are addressed by
  // the child's far-side process id, so they arrive through the same routing as its output.
  onChildCreated?: (frame: ChildCreatedFrame) => void;
  onChildState?: (frame: ChildStateFrame) => void;
  onChildClosed?: (frame: ChildClosedFrame) => void;
};

type SpawnFrame = Extract<ClientFrame, { type: 'spawn' }>;
type OutputFrame = Extract<ServerFrame, { type: 'output' }>;
type HistoryFrame = Extract<ServerFrame, { type: 'shell-history' }>;
type GateEventFrame = Extract<ServerFrame, { type: 'gate-event' }>;
type BusyTransitionFrame = Extract<ServerFrame, { type: 'busy-transition' }>;
type ResumeEventFrame = Extract<ServerFrame, { type: 'resume-event' }>;
type ResumeCancelFrame = Extract<ServerFrame, { type: 'resume-cancel' }>;
type ExitFrame = Extract<ServerFrame, { type: 'exit' }>;
type ChildCreatedFrame = Extract<ServerFrame, { type: 'child-created' }>;
type ChildStateFrame = Extract<ServerFrame, { type: 'child-state' }>;
type ChildClosedFrame = Extract<ServerFrame, { type: 'child-closed' }>;
type ChildFrame = ChildCreatedFrame | ChildStateFrame | ChildClosedFrame;

export type SessionRouterHandlers = {
  onSessionExit?: (id: string, label: string | undefined, harness: boolean) => void;
  onTruncatedReplay?: () => void;
  // A child frame no process listener claimed: the caller-side projection that owns child tabs.
  onChildFrame?: (frame: ChildFrame) => void;
};

type HeldFrame = Exclude<PendingFrame, { type: 'exit' }>;

// Deliver one held frame to the listener that just registered, in arrival order. The exit frame is
// the one that ends a listener's life, so `attach` handles it and this covers the rest.
function deliverHeldFrame(listener: SessionListener, frame: HeldFrame): void {
  if (frame.type === 'output') { listener.onOutput(frame.data); return; }
  if (frame.type === 'shell-history') { listener.onHistory?.(frame.runs); return; }
  if (frame.type === 'gate-event') { listener.onGateEvent?.(frame.message, frame.capturedAt, true, frame.capture); return; }
  if (frame.type === 'busy-transition') { listener.onBusyTransition?.(frame.busy, frame.unread); return; }
  if (frame.type === 'resume-event') { listener.onResumeEvent?.(frame.reset, frame.capturedAt, true, frame.capture); return; }
  if (frame.type === 'resume-cancel') { listener.onResumeCancel?.(); return; }
  if (frame.type === 'child-created') { listener.onChildCreated?.(frame); return; }
  if (frame.type === 'child-state') { listener.onChildState?.(frame); return; }
  listener.onChildClosed?.(frame);
}

export class SessionRouter {
  private sessions = new Map<string, SessionListener>();
  private spawned = new Map<string, SpawnFrame>();
  private pending = new PendingFrames();
  // Whether an attach is settling on this channel and the hold is therefore earning its memory.
  // Frames arrive between the accepted result and the tabs it builds, and between the answer and
  // `discardUnclaimed`, so the gate is a window that brackets the whole attach rather than a live
  // read of the channel's state — an ordinary channel (no attach in flight) drops instead.
  private holding = false;

  constructor(private handlers: SessionRouterHandlers, private restoringMcpPtyId?: string) {}

  // An attach is under way: hold what arrives for ids whose tabs are still being built. Opened by
  // the channel the moment its handshake will speak for an existing session, closed by
  // `discardUnclaimed`, by a settlement that ends the attach, or by the channel's own clear.
  openHold(): void { this.holding = true; }

  // Anything the far side already sent for this id is delivered here, in arrival order, before the
  // listener sees anything new — an attach after a restart replays into tabs that did not exist
  // when the replay arrived.
  attach(id: string, listener: SessionListener): void {
    this.sessions.set(id, listener);
    for (const frame of this.pending.claim(id)) {
      if (frame.type === 'exit') {
        this.sessions.delete(id);
        listener.onExit(frame.exitCode);
        continue;
      }
      if (isChildFrame(frame)) { this.child(frame); continue; }
      deliverHeldFrame(listener, frame);
    }
    if (this.pending.overflowed()) this.handlers.onTruncatedReplay?.();
  }

  detach(id: string): void { this.sessions.delete(id); }

  // Everything still held for a process no tab was built for, and the window with it: once a
  // attach has created the tabs the far side's answer named, the channel is ordinary again and a
  // later frame with no listener is dropped, not held.
  discardUnclaimed(): void {
    // A child frame is addressed to a run, not to one process's tab: a held one no tab claimed
    // still has the caller-side projection to go to, so it is forwarded while the hold is open
    // and only the rest is discarded with the window.
    for (const frame of this.pending.claimChildren()) this.handlers.onChildFrame?.(frame);
    this.pending.clear();
    this.holding = false;
    this.restoringMcpPtyId = undefined;
  }

  record(frame: SpawnFrame): void {
    if (frame.id === this.restoringMcpPtyId) this.restoringMcpPtyId = undefined;
    this.spawned.set(frame.id, frame);
  }

  forget(id: string): void {
    if (id === this.restoringMcpPtyId) this.restoringMcpPtyId = undefined;
    this.spawned.delete(id);
  }

  spawnedIds(): string[] { return [...this.spawned.keys()]; }

  spawnedProcesses(): RemoteProcessState[] {
    return [...this.spawned.values()].map((frame) => spawnFrameState(frame));
  }

  hasMcpHarness(): boolean {
    if (this.restoringMcpPtyId !== undefined) return true;
    return [...this.spawned.values()].some((frame) =>
      frame.mode === 'pty' && frame.harness !== undefined && frame.mcp === true && frame.offline !== true,
    );
  }

  output(frame: OutputFrame): void {
    const listener = this.sessions.get(frame.id);
    if (listener) listener.onOutput(frame.data);
    else if (this.holding) this.pending.hold(frame);
  }

  // Held for a tab still being built exactly as output is, and for the same reason: an attach after a
  // restart replays before its tabs exist, and the history is the whole point of that replay.
  history(frame: HistoryFrame): void {
    const listener = this.sessions.get(frame.id);
    if (listener) listener.onHistory?.(frame.runs);
    else if (this.holding) this.pending.hold(frame);
  }

  // Held exactly like `output`/`history` for the same reason: a gate detected the instant an attach
  // replays it must not be dropped just because the rebuilt tab's listener has not registered yet.
  gateEvent(frame: GateEventFrame): void {
    const listener = this.sessions.get(frame.id);
    if (listener) listener.onGateEvent?.(frame.message, frame.capturedAt, false, frame.capture);
    else if (this.holding) this.pending.hold(frame);
  }

  // Held the same way, for the one busy-transition frame `DetachedPeer.accept()` sends on a
  // successful attach (decision 20 of the auto-accept-while-detached plan) — it can arrive before the
  // rebuilt tab's listener registers just as easily as a replayed `output` frame can.
  busyTransition(frame: BusyTransitionFrame): void {
    const listener = this.sessions.get(frame.id);
    if (listener) listener.onBusyTransition?.(frame.busy, frame.unread);
    else if (this.holding) this.pending.hold(frame);
  }

  // Held the same way a gate event is: a limit detected the instant an attach replays it must
  // reach the rebuilt tab, whose listener registers a moment after the replay lands.
  resumeEvent(frame: ResumeEventFrame): void {
    const listener = this.sessions.get(frame.id);
    if (listener) listener.onResumeEvent?.(frame.reset, frame.capturedAt, false, frame.capture);
    else if (this.holding) this.pending.hold(frame);
  }

  // Held exactly as the resume-event it withdraws is, so a limit that cleared while detached replays
  // after the report it follows and the rebuilt tab ends up with no pending resume.
  resumeCancel(frame: ResumeCancelFrame): void {
    const listener = this.sessions.get(frame.id);
    if (listener) listener.onResumeCancel?.();
    else if (this.holding) this.pending.hold(frame);
  }

  // The delegated-child projection family, held and delivered exactly as output is: a replayed
  // creation, edge, or closure can arrive before the attach that rebuilds the child's tab has
  // registered its listener, and dropping it would leave the projection missing a child forever.
  childCreated(frame: ChildCreatedFrame): void { this.child(frame); }

  childState(frame: ChildStateFrame): void { this.child(frame); }

  childClosed(frame: ChildClosedFrame): void { this.child(frame); }

  // A child frame goes to the process listener that declared the handler it needs, and otherwise
  // to the caller-side projection, which owns the projected tab.
  private child(frame: ChildFrame): void {
    const listener = this.sessions.get(frame.id);
    if (listener === undefined) {
      if (this.holding) this.pending.hold(frame);
      else this.handlers.onChildFrame?.(frame);
      return;
    }
    if (frame.type === 'child-created' && listener.onChildCreated !== undefined) { listener.onChildCreated(frame); return; }
    if (frame.type === 'child-state' && listener.onChildState !== undefined) { listener.onChildState(frame); return; }
    if (frame.type === 'child-closed' && listener.onChildClosed !== undefined) { listener.onChildClosed(frame); return; }
    this.handlers.onChildFrame?.(frame);
  }

  exit(frame: ExitFrame): void {
    const listener = this.sessions.get(frame.id);
    const spawned = this.spawned.get(frame.id);
    this.forget(frame.id);
    // An id this channel neither has a listener for nor spawned itself belongs to a process started
    // before this janissary existed — an attach whose tabs are still being built. Outside that
    // window there is nothing the frame could be delivered to, so it is dropped.
    if (!listener && !spawned) {
      if (this.holding) this.pending.hold(frame);
      return;
    }
    this.sessions.delete(frame.id);
    if (spawned && (spawned.harness || spawned.mode === 'pipe' || spawned.shell !== undefined)) {
      this.handlers.onSessionExit?.(frame.id, spawned.agentName, spawned.harness !== undefined);
    }
    listener?.onExit(frame.exitCode);
  }

  // The deliberate end of a session: every listener is told its process is gone before the table is
  // emptied, so no tab is left waiting on output that will never come.
  finish(): void {
    for (const listener of this.sessions.values()) listener.onExit(1);
    this.clear();
  }

  clear(): void {
    this.sessions.clear();
    this.spawned.clear();
    this.discardUnclaimed();
  }
}
