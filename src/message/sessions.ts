import type { RpcResults } from '../protocol.js';
import type { RemoteSessionRpcCall } from '../protocol/sessions.js';
import type { RpcHandlers } from './rpc-handlers.js';

export const SESSION_HANDLERS = {
  remoteSession: (controller, params) =>
    controller.remoteSession(params.action, params.label),
} satisfies RpcHandlers<RemoteSessionRpcCall, RpcResults>;
