import { PendingFrames, isChildFrame, type PendingFrame } from './pending.js';
import { spawnFrameState } from '../process-state.js';
import type { ClientFrame, RemoteProcessState, ServerFrame, ShellHistoryRun } from '../protocol-frames.js';
import type { ResumeReset } from '../../harness/auto-resume.js';
import type { KeepAliveState } from '../../harness/keep-alive-setting.js';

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
  onBusyTransition?: (busy: boolean, unread: boolean, unreadIfClear?: true, keepUnread?: true) => void;
  onKeepAliveState?: (state: KeepAliveState) => void;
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

type DeliveredFrame = Exclude<PendingFrame, ExitFrame | ChildFrame>;

type Delivery = {
  [K in DeliveredFrame['type']]: (listener: SessionListener, frame: Extract<DeliveredFrame, { type: K }>, replayed: boolean) => void;
};

// The one place a frame kind meets its listener callback, consulted both live and when `attach`
// replays what was held. Every kind here is held for a late attach for the same reason: an attach
// after a restart replays before its tabs exist, and the rebuilt tab registers its listener a moment
// after the replay lands. `replayed` tells a gate or limit report which of those two paths it took.
const DELIVERY: Delivery = {
  'output': (listener, frame) => { listener.onOutput(frame.data); },
  'shell-history': (listener, frame) => { listener.onHistory?.(frame.runs); },
  'gate-event': (listener, frame, replayed) => { listener.onGateEvent?.(frame.message, frame.capturedAt, replayed, frame.capture); },
  'busy-transition': (listener, frame) => { listener.onBusyTransition?.(frame.busy, frame.unread, frame.unreadIfClear, frame.keepUnread); },
  'keep-alive-state': (listener, frame) => { listener.onKeepAliveState?.(frame.state); },
  'resume-event': (listener, frame, replayed) => { listener.onResumeEvent?.(frame.reset, frame.capturedAt, replayed, frame.capture); },
  'resume-cancel': (listener) => { listener.onResumeCancel?.(); },
};

function deliver(listener: SessionListener, frame: DeliveredFrame, replayed: boolean): void {
  const entry = DELIVERY[frame.type] as (listener: SessionListener, frame: DeliveredFrame, replayed: boolean) => void;
  entry(listener, frame, replayed);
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
      deliver(listener, frame, true);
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

  // Every process frame enters here. Exit and the delegated-child family keep their own paths;
  // the rest reach the listener through the delivery table, or are held while an attach settles.
  route(frame: PendingFrame): void {
    if (frame.type === 'exit') { this.exit(frame); return; }
    if (isChildFrame(frame)) { this.child(frame); return; }
    const listener = this.sessions.get(frame.id);
    if (listener) deliver(listener, frame, false);
    else if (this.holding) this.pending.hold(frame);
  }

  // A child frame goes to the process listener that declared the handler it needs, and otherwise
  // to the caller-side projection, which owns the projected tab. Held like the rest while an
  // attach settles: dropping a replayed creation, edge, or closure would leave the projection
  // missing a child forever.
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

  private exit(frame: ExitFrame): void {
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
