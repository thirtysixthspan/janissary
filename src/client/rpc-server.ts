import {
  JSONRPCErrorException, JSONRPCServer, type JSONRPCServerMiddleware,
} from 'json-rpc-2.0';
import type { Controller } from '../controller.js';
import type { RpcCall } from '../protocol.js';
import { clientParamsValid } from '../client-params/index.js';
import { errorText } from '../error-text.js';
import { rpcHandlers } from '../message/handler.js';
import type { SocketSender } from '../message/rpc-handlers.js';
import {
  SAVE_CONFLICT_CODE, SAVE_CONFLICT_DATA, SAVE_CONFLICT_ERROR,
} from '../editor/save-conflict.js';

export type RpcServerParams = { sendEvent: SocketSender };

type RpcHandler = (controller: Controller, params: unknown, send: SocketSender) => unknown;

export function createRpcServer(controller: Controller) {
  const server = new JSONRPCServer<RpcServerParams>({ errorListener: () => {} });
  for (const [method, handler] of Object.entries(rpcHandlers)) {
    const rpcHandler = handler as RpcHandler;
    server.addMethod(method, (params, serverParams) => rpcHandler(controller, params, serverParams.sendEvent));
  }
  const middleware: JSONRPCServerMiddleware<RpcServerParams> = async (next, request, serverParams) => {
    try {
      if (Object.hasOwn(rpcHandlers, request.method)
        && !clientParamsValid(request.method as RpcCall['method'], request.params)) {
        throw new JSONRPCErrorException(`Invalid ${request.method} params`, -32_602);
      }
      const response = await next(request, serverParams);
      if (response !== null && response.error === undefined && response.result === undefined) {
        return { jsonrpc: response.jsonrpc, id: response.id, result: null };
      }
      return response;
    } catch (error) {
      if (error instanceof JSONRPCErrorException) throw error;
      const message = errorText(error);
      if (message === SAVE_CONFLICT_ERROR) {
        throw new JSONRPCErrorException(message, SAVE_CONFLICT_CODE, SAVE_CONFLICT_DATA);
      }
      throw new JSONRPCErrorException(message, -32_603);
    }
  };
  server.applyMiddleware(middleware);
  return server;
}
