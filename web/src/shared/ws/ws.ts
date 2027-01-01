import type { ServerEvent, RpcCall, RpcResults, StateEvent, LayoutSizes, LayoutUpdate, NativeNotificationEvent } from '@shared/protocol';
import { isRecord } from '@shared/value-guards';
import { mergePartialState } from './tab-view-merge';
import { dispatchServerEvent, type ServerEventClient } from './server-event-dispatch';
import type { ClientStateCollectors } from './client-state-collectors';
import { PtyOutputBuffer, type PtyOutputBufferOptions } from './pty-output-buffer';
import { resourceUrl } from './session-url';
import { SocketConnection } from './ws-connection';
import { RpcExchange, type RequestOptions, type RequestResult } from './rpc-exchange';
import type { ConnectionPhase } from './reconnect-policy';
import { NotificationEventListeners, type NotificationsRevealListener, type ToastClearListener, type ToastListener } from './notification-event-listeners';

export type { RequestOptions, RequestResult } from './rpc-exchange';

export type StateListener = (snapshot: StateEvent) => void;
type ExitListener = (id: string, exitCode: number) => void;
export type LayoutListener = (event: LayoutUpdate) => void;

// How long a wake's liveness probe waits for `init`'s reply before treating an `OPEN`-but-silent
// socket as dead. Generous enough that a server answering slowly under load is not mistaken for a
// half-open connection, short enough that a genuine wake still recovers promptly.
const LIVENESS_TIMEOUT_MS = 4000;
const EDITOR_SYNC_TIMEOUT_MS = 10_000;
const SAVE_FILE_TIMEOUT_MS = 30_000;

// Thin WebSocket client. State snapshots fan out to subscribers; PTY output is routed per-id to
// the terminal card that attached (with early bytes buffered so nothing is lost before mount).
export class JanusClient {
  private connection: SocketConnection;
  private get ws(): WebSocket { return this.connection.socket; }
  private rpc = new RpcExchange(() => this.connection.socket);
  private stateListeners = new Set<StateListener>();
  // The server answers `init` with one snapshot and never resends it, and that reply can land before
  // App's effect has subscribed. Kept so a late subscriber still starts from the current state.
  private latestState: StateEvent | undefined;
  private exitListeners = new Set<ExitListener>();
  private layoutListeners = new Set<LayoutListener>();
  private notificationEvents = new NotificationEventListeners();
  private nativeNotificationListeners = new Set<(event: NativeNotificationEvent) => void>();
  private ptyHandlers = new Map<string, (data: string) => void>();
  private ptyOutput: PtyOutputBuffer;
  private stateCollectors: Partial<ClientStateCollectors> = {};
  // The dispatch module's view of this client: each method reaches the field or listener set that
  // owns the effect, so dispatching never has to.
  private readonly serverEventClient: ServerEventClient = {
    publishState: (snapshot) => this.publishMerged(snapshot),
    publishPartialState: (event) => { this.publishMerged(this.latestState && mergePartialState(this.latestState, event)); },
    deliverPtyData: (id, data) => this.deliverPtyData(id, data),
    ptyExited: (id, exitCode) => {
      this.ptyOutput.markExited(id);
      for (const l of this.exitListeners) l(id, exitCode);
    },
    layoutUpdated: (update) => { for (const l of this.layoutListeners) l(update); },
    fileNavigatorSelections: () => this.stateCollectors.fileNavigatorSelections?.() ?? [],
    send: (call) => this.send(call),
    toast: (event) => this.notificationEvents.toast(event),
    clearToasts: () => this.notificationEvents.clear(),
    revealNotifications: (dock) => this.notificationEvents.reveal(dock),
    nativeNotification: (event) => { for (const listener of this.nativeNotificationListeners) listener(event); },
    closeWindow: () => { window.close(); },
  };

  constructor(ptyOutputOptions: PtyOutputBufferOptions = {}) {
    this.ptyOutput = new PtyOutputBuffer(ptyOutputOptions);
    this.connection = new SocketConnection({
      message: (data) => this.onFrame(data),
      open: () => this.send({ method: 'init', params: {} }),
      close: () => this.rpc.drain(),
    });
  }

  get connectionStatus(): ConnectionPhase { return this.connection.phase; }

  // A wake calls this regardless of the socket's reported state. `SocketConnection.reconnect()`
  // trusts `readyState`, which a suspend that tore down the TCP connection without a `close` event
  // leaves reporting `OPEN` — the backoff fallback in that case only runs on `close`, and `close`
  // is exactly what never arrives. An `OPEN` socket instead gets a cheap round trip; no answer
  // within `LIVENESS_TIMEOUT_MS` is treated as dead.
  reconnect(): void {
    if (this.ws.readyState !== WebSocket.OPEN) { this.connection.reconnect(); return; }
    const probed = this.ws;
    let settled = false;
    const deadline = setTimeout(() => {
      // The socket this probe was checking may have already closed and been replaced by the time
      // this fires — a real `close` event, a later reconnect, or `dispose` all move `this.ws` on
      // without necessarily running this callback's `.then()` first. Terminating a socket that is
      // no longer the one being probed would tear down an unrelated, possibly healthy connection.
      if (settled || this.ws !== probed) return;
      settled = true;
      this.connection.terminate();
    }, LIVENESS_TIMEOUT_MS);
    void this.request({ method: 'init', params: {} }).then(() => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
    });
  }

  onConnectionStatus(listener: (phase: ConnectionPhase) => void): () => void {
    return this.connection.subscribe(listener);
  }

  // Retain and announce a snapshot a partial update produced; no snapshot to merge into means the
  // update has nothing to apply to yet, and the full state that follows will carry it.
  private publishMerged(merged: StateEvent | undefined): void {
    if (!merged) return;
    this.latestState = merged;
    for (const listener of this.stateListeners) listener(merged);
  }

  private onFrame(data: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(data) as unknown;
    } catch {
      return;
    }
    if (!isRecord(parsed)) return;
    if (typeof parsed.method === 'string') {
      const params = isRecord(parsed.params) ? parsed.params : {};
      const event = { t: parsed.method, ...params };
      this.onEvent(event as Exclude<ServerEvent, { t: 'rpc-reply' }>);
      return;
    }
    if (Object.hasOwn(parsed, 't')) {
      if (parsed.t === 'rpc-reply') return;
      this.onEvent(parsed as Exclude<ServerEvent, { t: 'rpc-reply' }>);
      return;
    }
    this.rpc.receive(parsed);
  }

  private onEvent(event: Exclude<ServerEvent, { t: 'rpc-reply' }>): void {
    dispatchServerEvent(this.serverEventClient, event);
  }

  private deliverPtyData(id: string, data: string): void {
    const h = this.ptyHandlers.get(id);
    if (h) h(data);
    else this.ptyOutput.record(id, data);
  }

  send(call: RpcCall): void { this.rpc.send(call); }

  request<Method extends keyof RpcResults>(call: Extract<RpcCall, { method: Method }>, options?: RequestOptions): Promise<RequestResult<RpcResults[Method]>>;
  request<T>(call: RpcCall, options?: RequestOptions): Promise<RequestResult<T>>;
  request(call: RpcCall, options?: RequestOptions): Promise<RequestResult<unknown>> {
    return this.rpc.request(call, options);
  }

  renameTab(index: number, title: string): void { this.send({ method: 'renameTab', params: { index, title } }); }

  // Set an editor tab's file name from the metadata row's rename input. Fire-and-forget:
  // the renamed view comes back over the next state broadcast.
  renameEditorFile(url: string, name: string): void { this.send({ method: 'renameEditorFile', params: { url, name } }); }

  // Commit the tab's one file to origin on the current branch, revision history the same as the
  // navigator's commit: the save happens first, client-side, then this arms the cycle. Fire-and-
  // forget, same as renameEditorFile.
  commitEditorFile(url: string, message: string): void { this.send({ method: 'commitEditorFile', params: { url, message } }); }


  // Acknowledge transient draft updates so their owner can recover a lost snapshot after reconnect.
  editorSync(url: string, content: string): Promise<RequestResult<unknown>> {
    return this.request({ method: 'editorSync', params: { url, content } }, { timeoutMs: EDITOR_SYNC_TIMEOUT_MS });
  }

  // Report the current layout on connect and after a manual resize completes. Fire-and-forget,
  // same as renameEditorFile.
  reportLayout(params: LayoutSizes): void {
    this.send({ method: 'reportLayout', params });
  }

  // Write an editor buffer back to disk. Resolves with the request result itself, with
  // `not connected` substituted only when the result carries no error (the socket was not open).
  // `expectedHash` makes the write conditional on the file still holding that content.
  async saveFile(url: string, content: string, expectedHash?: string): Promise<RequestResult<unknown>> {
    const result = await this.request<unknown>(
      { method: 'saveFile', params: { url, content, expectedHash } },
      { timeoutMs: SAVE_FILE_TIMEOUT_MS },
    );
    return result.ok || result.error !== undefined ? result : { ok: false, error: 'not connected' };
  }

  // The session token travels in the query string, so anything served over HTTP rather than the
  // socket has to carry it. This is where that rule lives — callers that must hand a URL to
  // something else (an `<img src>`, a plugin's own fetch) build it here rather than repeating it.
  resourceUrl(reference: string): string {
    return resourceUrl(reference);
  }

  // Read a file's contents over HTTP. Throws on a non-ok response rather than resolving with a
  // result the way `saveFile` does: both callers already treat a failed read as their own
  // concern — one shows "failed to load", the other retries on the next change.
  async readFile(url: string): Promise<string> {
    const response = await fetch(this.resourceUrl(url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  }

  // Register the function that answers a server request for client-only state. Returns the
  // unregister, like every other subscription here, so an effect can hand it straight back.
  registerStateCollector<K extends keyof ClientStateCollectors>(
    name: K, collect: ClientStateCollectors[K],
  ): () => void {
    this.stateCollectors[name] = collect;
    return () => { delete this.stateCollectors[name]; };
  }

  onState(l: StateListener): () => void {
    this.stateListeners.add(l);
    if (this.latestState) l(this.latestState);
    return () => this.stateListeners.delete(l);
  }
  onPtyExit(l: ExitListener): () => void { this.exitListeners.add(l); return () => this.exitListeners.delete(l); }
  onLayout(l: LayoutListener): () => void { this.layoutListeners.add(l); return () => this.layoutListeners.delete(l); }
  onToast(l: ToastListener): () => void { return this.notificationEvents.onToast(l); }
  onToastClear(l: ToastClearListener): () => void { return this.notificationEvents.onClear(l); }
  onNotificationsReveal(l: NotificationsRevealListener): () => void { return this.notificationEvents.onReveal(l); }
  onNativeNotification(listener: (event: NativeNotificationEvent) => void): () => void {
    this.nativeNotificationListeners.add(listener);
    return () => this.nativeNotificationListeners.delete(listener);
  }

  // Register a terminal card's writer for a pty id, flushing any buffered early output first.
  attachPty(id: string, onData: (data: string) => void): () => void {
    this.ptyOutput.drain(id, onData);
    this.ptyHandlers.set(id, onData);
    return () => {
      if (this.ptyHandlers.get(id) === onData) this.ptyHandlers.delete(id);
    };
  }

  // Release everything the constructor and the subscription methods acquired. In-flight
  // `request()`/`saveFile()` promises are settled as connection failures rather than dropped: the
  // page is usually going away, but a client can also be disposed while its window lives on — a
  // back/forward-cache restore replaces one — and a promise nobody ever settles keeps whatever was
  // waiting on it waiting.
  dispose(): void {
    this.connection.dispose();
    this.stateListeners.clear();
    this.latestState = undefined;
    this.exitListeners.clear();
    this.layoutListeners.clear();
    this.notificationEvents.dispose();
    this.nativeNotificationListeners.clear();
    this.ptyHandlers.clear();
    this.ptyOutput.dispose();
    this.rpc.drain();
    this.stateCollectors = {};
  }
}
