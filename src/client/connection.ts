import type { WebSocket } from 'ws';
import { createJSONRPCErrorResponse, JSONRPCErrorCode } from 'json-rpc-2.0';
import type { ServerEvent } from '../protocol.js';
import { classifyJsonRpcFrame, encodeServerEventNotification } from './message.js';
import { errorText } from '../error-text.js';
import type { createRpcServer } from './rpc-server.js';

export type ClientConnectionDeps = {
  rpcServer: ReturnType<typeof createRpcServer>;
  clients: Set<WebSocket>;
  broadcast: (event: ServerEvent) => void;
  cancelExit: () => void;
  armExit: () => void;
  isClosed: () => boolean;
};

export function attachClientConnection(ws: WebSocket, deps: ClientConnectionDeps): void {
  const { rpcServer, clients, broadcast, cancelExit, armExit, isClosed } = deps;
  cancelExit();
  clients.add(ws);
  ws.on('message', (raw) => {
    const text = raw.toString();
    const classification = classifyJsonRpcFrame(text);
    if (classification.kind === 'dropped') return;
    if (classification.kind === 'error') {
      ws.send(classification.response);
      return;
    }
    const request = classification.request;
    const sendEvent = (event: ServerEvent) => { ws.send(encodeServerEventNotification(event)); };
    const answerFailure = (error: unknown) => {
      if (request.id === undefined) return;
      ws.send(JSON.stringify(
        createJSONRPCErrorResponse(request.id, JSONRPCErrorCode.InternalError, errorText(error)),
      ));
    };
    void Promise.resolve(rpcServer.receive(request, { sendEvent })).then((response) => {
      if (response === null) return;
      try {
        ws.send(JSON.stringify(response));
      } catch (error) {
        answerFailure(error);
      }
    }, answerFailure).catch(() => {});
  });
  ws.on('close', () => {
    clients.delete(ws);
    if (clients.size === 0 && !isClosed()) {
      broadcast({ t: 'bye' });
      armExit();
    }
  });
}
