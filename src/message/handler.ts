import type { Controller } from '../controller.js';
import type { ClientMessage } from '../protocol.js';
import { FILE_NAVIGATOR_HANDLERS } from './file-navigator.js';
import { MONITOR_HANDLERS } from './monitor.js';
import { SCHEDULE_HANDLERS } from './schedule.js';
import { SESSION_HANDLERS } from './sessions.js';
import { coreHandlers } from './core-rpc.js';
import { editorHandlers } from './editor.js';
import { pluginHandlers } from './plugin.js';
import { clientReplyMode } from '../client/message.js';
import { errorText } from '../error-text.js';
import { settleReply, type Reply } from './reply.js';

export const RPC_HANDLERS = {
  ...coreHandlers,
  ...editorHandlers,
  ...pluginHandlers,
  ...FILE_NAVIGATOR_HANDLERS,
  ...MONITOR_HANDLERS,
  ...SCHEDULE_HANDLERS,
  ...SESSION_HANDLERS,
};

export function handle(controller: Controller, message: ClientMessage, reply: Reply): void {
  const mode = clientReplyMode(message.method);
  if (!mode) return;
  try {
    if (!Object.hasOwn(RPC_HANDLERS, message.method)) {
      throw new Error(`Unhandled client RPC method: ${message.method}`);
    }
    const handler = RPC_HANDLERS[message.method] as (
      controller: Controller, params: never, send: Reply,
    ) => unknown;
    settleReply(reply, message.id, mode, handler(controller, message.params as never, reply));
  } catch (error) {
    reply({ t: 'rpc-reply', id: message.id, error: errorText(error) });
  }
}
