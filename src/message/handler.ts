import type { Controller } from '../controller.js';
import type { ClientMessage } from '../protocol.js';
import { fileNavigatorHandlers } from './file-navigator.js';
import { monitorHandlers } from './monitor.js';
import { scheduleHandlers } from './schedule.js';
import { sessionHandlers } from './sessions.js';
import { coreHandlers } from './core-rpc.js';
import { editorHandlers } from './editor.js';
import { pluginHandlers } from './plugin.js';
import { clientReplyMode } from '../client/message.js';
import { errorText } from '../error-text.js';
import { settleReply, type Reply } from './reply.js';

export const rpcHandlers = {
  ...coreHandlers,
  ...editorHandlers,
  ...pluginHandlers,
  ...fileNavigatorHandlers,
  ...monitorHandlers,
  ...scheduleHandlers,
  ...sessionHandlers,
};

export function handle(controller: Controller, message: ClientMessage, reply: Reply): void {
  const mode = clientReplyMode(message.method);
  if (!mode) return;
  try {
    if (!Object.hasOwn(rpcHandlers, message.method)) {
      throw new Error(`Unhandled client RPC method: ${message.method}`);
    }
    const handler = rpcHandlers[message.method] as (
      controller: Controller, params: never, send: Reply,
    ) => unknown;
    settleReply(reply, message.id, mode, handler(controller, message.params as never, reply));
  } catch (error) {
    reply({ t: 'rpc-reply', id: message.id, error: errorText(error) });
  }
}
