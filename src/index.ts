import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { createController } from './controller.js';
import { makeToken, originAllowed, tokenFromReq as tokenFromRequest, tokenMatches } from './security.js';
import type { ServerEvent } from './protocol.js';
import { buildStateEvent } from './state/event.js';
import { attachClientConnection } from './client/connection.js';
import { encodeServerEventNotification } from './client/message.js';
import { createRpcServer } from './client/rpc-server.js';
import { guardRequest } from './request-boundary.js';
import { staticFileServer } from './serve-static.js';
import { messageBus } from './bus.js';
import { ResumeWatch } from './resume-watch.js';
import { openLaunchShell } from './launch-shell.js';

const CLIENT_RECONNECT_GRACE_MS = 1000;
const PAGE_LOAD_GRACE_MS = 30_000;

export type ServerOptions = { webDir: string; host?: string; port?: number; token?: string; projectDir?: string };
export type RunningServer = { url: string; port: number; token: string; close: () => Promise<void>; shutdown: () => void };

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const token = options.token ?? makeToken();
  const host = options.host ?? '127.0.0.1';
  const clients = new Set<WebSocket>();
  let closed = false;
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  let exitDelay = CLIENT_RECONNECT_GRACE_MS;
  const resumeWatch = new ResumeWatch();
  const armExit = (delay = CLIENT_RECONNECT_GRACE_MS) => {
    exitDelay = delay;
    clearTimeout(exitTimer);
    exitTimer = setTimeout(() => {
      if (resumeWatch.check()) return;
      exitTimer = undefined;
      void close().then(() => process.exit(0), () => process.exit(1));
    }, delay);
  };
  const notePageLoadActivity = () => {
    if (!closed && exitTimer !== undefined) armExit(PAGE_LOAD_GRACE_MS);
  };
  const resumeSubscription = messageBus.on('system', 'resumed', () => {
    if (exitTimer && !closed) armExit(exitDelay);
  });
  const stopBackground = () => {
    resumeWatch.stop();
    resumeSubscription.unsubscribe();
  };
  resumeWatch.start();

  const broadcast = (event: ServerEvent) => {
    const s = encodeServerEventNotification(event);
    for (const c of clients) if (c.readyState === WebSocket.OPEN) c.send(s);
  };

  // Reassigned below once `close` exists, so the `quit` command can shut the server down cleanly.
  let requestExit: () => void = () => process.exit(0);
  const controller = createController({
    emitState: () => broadcast(buildStateEvent(controller)),
    sendTabView: (event) => broadcast({ t: 'tab-view-updated', ...event }),
    sendPty: (id, data) => broadcast({ t: 'pty', id, data }),
    sendPtyExit: (id, exitCode) => broadcast({ t: 'pty-exit', id, exitCode }),
    exit: () => requestExit(),
    sendLayout: (event) => broadcast({ t: 'layout', ...event }),
    sendCollectTreeState: (event) => broadcast({ t: 'collect-tree-state', ...event }),
    sendToast: (event) => broadcast({ t: 'toast', ...event }),
    sendToastClear: () => broadcast({ t: 'toast-clear' }),
    sendNotificationsReveal: (dock) => broadcast({ t: 'notifications-reveal', dock }),
    sendNativeNotification: (event) => broadcast({ t: 'native-notification', ...event }),
    sendAgentRun: (event) => broadcast({ t: 'agent-run-updated', ...event }),
  }, options.projectDir);
  const rpcServer = createRpcServer(controller);
  const bootCutoff = Date.now();
  try {
    await openLaunchShell(controller.managers);
  } catch (error) {
    try { await controller.shutdown(); } finally { stopBackground(); }
    throw error;
  }
  await controller.managers.systemShell.ensure();
  controller.managers.systemSchedule.load(bootCutoff);
  controller.managers.schedule.start();
  controller.reattachSessions();

  const serveStatic = staticFileServer({
    webDir: options.webDir, token, openFilePath: (id) => controller.openFilePath(id),
    openFileIsEditor: (id) => controller.openFileIsEditor(id),
  });

  const http = createServer(guardRequest(async (request, res) => {
    notePageLoadActivity();
    await serveStatic(request, res);
  }));
  const wss = new WebSocketServer({ noServer: true });

  http.on('upgrade', (request, socket, head) => {
    if (!originAllowed(request) || !tokenMatches(token, tokenFromRequest(request))) { socket.destroy(); return; }
    wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws, request));
  });

  wss.on('connection', (ws: WebSocket) => attachClientConnection(ws, {
    rpcServer, clients, broadcast, armExit, isClosed: () => closed,
    cancelExit: () => {
      clearTimeout(exitTimer);
      exitTimer = undefined;
    },
  }));

  let closePromise: Promise<void> | undefined;
  const close = (): Promise<void> => {
    if (closePromise) return closePromise;
    closed = true;
    stopBackground();
    if (exitTimer) clearTimeout(exitTimer);
    closePromise = (async () => {
      let shutdownError: unknown;
      try { await controller.shutdown(); } catch (error) { shutdownError = error; }
      for (const c of clients) c.close();
      await new Promise<void>((resolve) => wss.close(() => http.close(() => resolve())));
      if (shutdownError !== undefined) throw shutdownError;
    })();
    return closePromise;
  };
  let port: number;
  try {
    port = await new Promise<number>((resolve, reject) => {
      http.on('error', reject);
      http.listen(options.port ?? 0, host, () => {
        const addr = http.address();
        resolve(typeof addr === 'object' && addr ? addr.port : 0);
      });
    });
  } catch (error) {
    closed = true;
    stopBackground();
    try { await controller.shutdown(); } finally {
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
    throw error;
  }
  requestExit = () => {
    // Ask connected windows to close themselves, then stop the server and process.
    broadcast({ t: 'bye' });
    setTimeout(() => { void close().then(() => process.exit(0), () => process.exit(1)); }, 100);
  };

  return { url: `http://${host}:${port}/?token=${token}`, port, token, close, shutdown: () => requestExit() };
}
