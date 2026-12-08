import { HANDSHAKE_SENTINEL, decodeFrame, encodeFrame, heldBackLength, parseHandshake } from '../protocol.js';
import type { ClientFrame, RemoteProcessState } from '../protocol-frames.js';
import type { RemoteRunCloneAction } from '../run-clone-frames.js';
import { SessionRouter, type SessionListener } from './sessions.js';
import { drainFrames } from '../frame/lines.js';
import { dispatchAcp, type AcpSessionListener } from './acp.js';
import { settleAcpTransportLoss } from './acp-transport-loss.js';
import { dispatchNavigatorFrame, dispatchSessionFrame } from './dispatch.js';
import { CaptureRequestTracker, type CaptureResult } from './capture.js';
import { ShutdownDrain } from '../shutdown-drain.js';
import { ChannelRequests } from './requests.js';
import type { SqlReply, SqlTarget } from './sql-requests.js';
import type { RemoteSqlOperation } from '../sql-frames.js';
import type { AgentSnapshot } from '../../agent/types.js';
import { isChannelFrame, type ChannelTransport, type NavigatorListener, type RemoteChannelHandlers } from './types.js';
import { unavailableSend } from './unavailable.js';

type ChannelState = 'authenticating' | 'attached' | 'closed' | 'reconnecting' | 'attaching';

export class RemoteChannel {
  private state: ChannelState = 'authenticating';
  private buffer = '';
  private navigators = new Map<string, NavigatorListener>();
  private acpSessions = new Map<string, AcpSessionListener>();
  private notifiedClose = false;
  private shutdownDrain = new ShutdownDrain();
  sessionId: string | undefined;
  private router: SessionRouter;
  private captures = new CaptureRequestTracker();
  readonly requests = new ChannelRequests(this.captures);

  constructor(private transport: ChannelTransport, private handlers: RemoteChannelHandlers, restoringMcpPtyId?: string) {
    this.router = new SessionRouter({
      onSessionExit: handlers.onSessionExit,
      onTruncatedReplay: handlers.onTruncatedReplay,
      onChildFrame: handlers.onChildFrame,
    }, restoringMcpPtyId);
  }

  // The transport's PTY id: what the tab's terminal is attached to while the channel authenticates.
  get ptyId(): string { return this.transport.id; }

  get attached(): boolean { return this.state === 'attached'; }

  // Still a plain terminal: the handshake has not landed, so keystrokes answer ssh's own prompts.
  get authenticating(): boolean { return this.state === 'authenticating'; }

  // Route this process id's output and exit frames. The id is chosen by the caller and is the same
  // id the spawn frame carries.
  attach(id: string, listener: SessionListener): void { this.router.attach(id, listener); }

  detach(id: string): void { this.router.detach(id); }

  discardUnclaimed(): void { this.router.discardUnclaimed(); }

  // What this channel started, for the session record to be written from.
  spawnedProcesses(): RemoteProcessState[] { return this.router.spawnedProcesses(); }

  allowsMcpCalls(): boolean { return this.attached && this.router.hasMcpHarness(); }

  attachNavigator(id: string, listener: NavigatorListener): void {
    this.navigators.set(id, listener);
  }

  detachNavigator(id: string): void { this.navigators.delete(id); }

  // The same routing for an ACP session id, kept in its own map because an ACP session is not a
  // process: it has no output or exit frames, and its errors must not fault the channel.
  attachAcp(id: string, listener: AcpSessionListener): void { this.acpSessions.set(id, listener); }

  detachAcp(id: string): void { this.acpSessions.delete(id); }

  // Ask the far side for a fresh screen capture of process `id`, resolving with the reply, or
  // `undefined` on no capture yet or a channel that closes first (see `CaptureRequestTracker`).
  // `session` is the peer to ask: this channel's own `sessionId` while attached, or a parked
  // session's id for the one-off query a throwaway channel makes while fully detached, which also
  // passes the launching project's `origin` so the far side finds that session's root.
  requestCapture(id: string, session: string, origin?: string): Promise<CaptureResult> {
    return this.captures.request(id, session, (frame) => this.send(frame), origin);
  }

  resolveAgentSnapshot(task: string, skills: string[], workspace?: string): Promise<AgentSnapshot> {
    return this.requests.agent(this.attached, task, skills, (frame) => this.send(frame), workspace);
  }

  runClone(action: RemoteRunCloneAction, label: string): Promise<string | undefined> {
    return this.requests.clone(this.attached, action, label, (frame) => this.send(frame));
  }

  requestSql(target: SqlTarget, database: string, operation: RemoteSqlOperation): Promise<SqlReply> {
    return this.requests.sqlRequest(this.attached, target, database, operation, (frame) => this.send(frame));
  }

  send(frame: ClientFrame): void {
    if (this.state !== 'attached' && !(this.state === 'attaching' && frame.type === 'attach')) {
      unavailableSend(frame, this.navigators, this.acpSessions, this.captures);
      return;
    }
    if (frame.type === 'spawn') { this.router.record(frame); this.handlers.onProcesses?.(); }
    else if (frame.type === 'kill') { this.router.forget(frame.id); this.handlers.onProcesses?.(); }
    this.transport.write(`${encodeFrame(frame)}\n`);
  }

  // Raw bytes straight to the ssh session — keystrokes answering an authentication prompt.
  write(data: string): void {
    if (this.state === 'closed' || this.state === 'reconnecting') return;
    this.transport.write(data);
  }

  close(): void {
    this.handlers.onFinalClose?.();
    this.shutdownDrain.cancel();
    this.state = 'closed';
    settleAcpTransportLoss(this.acpSessions);
    this.requests.settleAll('Remote connection lost.');
    this.transport.kill();
  }

  disconnect(): void {
    this.handlers.onFinalClose?.();
    this.state = 'closed';
    settleAcpTransportLoss(this.acpSessions);
    this.requests.settleAll('Remote session detached.');
    this.transport.kill();
  }

  replaceTransport(transport: ChannelTransport): void {
    this.transport = transport;
    this.state = 'authenticating';
    this.buffer = '';
    this.notifiedClose = false;
  }

  finish(): void {
    this.handlers.onFinalClose?.();
    this.requests.settleAll('Remote session ended.');
    for (const id of this.router.spawnedIds()) this.send({ type: 'kill', id });
    for (const id of this.acpSessions.keys()) this.send({ type: 'acp-close', id });
    for (const session of this.navigators.keys()) this.send({ type: 'filesystem-close', session });
    this.send({ type: 'shutdown' });
    this.state = 'closed';
    this.sessionId = undefined;
    this.router.finish();
    for (const listener of this.navigators.values()) listener.onClose?.();
    this.navigators.clear();
    const acpListeners = [...this.acpSessions.values()];
    for (const listener of acpListeners) listener.onError('Remote session ended.', true);
    this.acpSessions.clear();
    this.captures.settleAll();
  }

  // A PTY kill can discard bytes that have been written but not yet delivered to ssh. Leave the
  // transport up briefly after the final shutdown frame, while still bounding a peer that cannot
  // exit on its own.
  closeAfterShutdown(): void {
    this.shutdownDrain.schedule(() => this.close());
  }

  // Everything the ssh PTY produced, in arrival order.
  receive(data: string): void {
    if (this.state === 'closed' || this.state === 'reconnecting') return;
    this.buffer += data;
    // Both run in the same read: the handshake line may sit in the middle of a chunk whose tail is
    // already frames, so the terminal phase can hand straight over to the frame phase.
    if (this.state === 'authenticating') this.consumeTerminalPhase();
    if (this.attached || this.state === 'attaching') this.consumeFrames();
  }

  // The ssh session ended, for any reason. Notifies the owner exactly once.
  closed(): void {
    if (this.notifiedClose) return;
    this.notifiedClose = true;
    this.shutdownDrain.cancel();
    settleAcpTransportLoss(this.acpSessions);
    if (this.sessionId) {
      this.captures.settleAll();
      this.requests.settleAll('Remote connection lost.');
      this.state = 'reconnecting';
      this.buffer = '';
      this.handlers.onClose();
      return;
    }
    this.state = 'closed';
    this.handlers.onFinalClose?.();
    this.router.clear();
    for (const listener of this.navigators.values()) listener.onClose?.();
    this.navigators.clear();
    this.acpSessions.clear();
    this.captures.settleAll();
    this.requests.settleAll('Remote connection lost.');
    this.handlers.onClose();
  }

  // Pass bytes to the terminal until the sentinel appears, holding back only a tail that could be
  // the sentinel split across two reads (so a newline-less `password:` prompt still renders).
  private consumeTerminalPhase(): void {
    const index = this.buffer.indexOf(HANDSHAKE_SENTINEL);
    if (index === -1) {
      const keep = heldBackLength(this.buffer);
      const ready = this.buffer.slice(0, this.buffer.length - keep);
      this.buffer = this.buffer.slice(this.buffer.length - keep);
      if (ready) this.handlers.onTerminalData(ready);
      return;
    }
    if (index > 0) {
      this.handlers.onTerminalData(this.buffer.slice(0, index));
      this.buffer = this.buffer.slice(index);
    }
    const newline = this.buffer.indexOf('\n');
    if (newline === -1) return;
    const line = this.buffer.slice(0, newline);
    this.buffer = this.buffer.slice(newline + 1);
    const handshake = parseHandshake(line);
    if ('error' in handshake) { this.fail(handshake.error); return; }
    this.state = this.sessionId ? 'attaching' : 'attached';
    // A handshake that speaks for an existing session opens the hold window: the peer is about to
    // flush its replay and the tabs that will claim it may not exist yet. It closed by
    // `discardUnclaimed` once those tabs are built — or by the settlement that ends the attach.
    if (this.state === 'attaching') this.router.openHold();
    this.sessionId ??= handshake.session;
    this.handlers.onAttached(handshake);
  }

  private consumeFrames(): void {
    this.buffer = drainFrames(
      this.buffer,
      (line) => this.dispatch(line),
      () => this.state === 'attached' || this.state === 'attaching',
    );
  }

  private dispatch(line: string): void {
    const frame = decodeFrame(line);
    // A line the far side printed rather than framed. Killing the transport over it took the whole
    // session with it, including the `shutdown` already queued behind it — so a remote harness
    // outlived the tab that closed it and kept its workspace. It goes to the terminal handler, which
    // is where the far side's own output already goes before the handshake.
    if (!('type' in frame) && frame.stray === true) { this.handlers.onTerminalData(line); return; }
    if (!('type' in frame)) { this.fail(frame.error); return; }
    if (frame.type === 'attach-result' && frame.accepted) this.state = 'attached';
    if (dispatchSessionFrame(frame, this.router, this.captures)) return;
    if (dispatchNavigatorFrame(frame, this.navigators)) return;
    if (this.requests.resolve(frame)) return;
    if (frame.type === 'store-ready' || frame.type === 'sql-artifact-chunk') {
      this.handlers.onSqlFrame?.(frame);
      return;
    }
    if (dispatchAcp(this.acpSessions, frame)) return;
    if (isChannelFrame(frame)) { this.handlers.onFrame(frame); return; }
    this.fail(`Unexpected remote frame "${frame.type}".`);
  }

  private fail(message: string): void {
    this.handlers.onFinalClose?.();
    this.state = 'closed';
    settleAcpTransportLoss(this.acpSessions);
    this.requests.settleAll(message);
    this.handlers.onError(message);
    this.transport.kill();
  }
}
