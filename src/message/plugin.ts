import type { RpcResults } from '../protocol.js';
import type { PluginRpcCall } from '../protocol/plugin.js';
import { isPluginFailedParams, isPluginIntentParams } from '../client-params/plugin.js';
import type { RpcHandlers } from './rpc-handlers.js';

export const pluginHandlers = {
  defaultMenuSelectionAction: (controller) => controller.defaultMenuSelectionAction(),
  runDefaultMenuSelectionAction: (controller, params) => {
    controller.runDefaultMenuSelectionAction(params.selection, params.action, params.tab);
  },
  pluginIntent: (controller, params) => {
    if (!isPluginIntentParams(params)) throw new Error('Invalid pluginIntent params');
    return controller.pluginIntent(params.tab, params.intent, params.payload);
  },
  pluginFailed: (controller, params) => {
    if (!isPluginFailedParams(params)) throw new Error('Invalid pluginFailed params');
    controller.pluginFailed(params.tab, params.reason);
  },
} satisfies RpcHandlers<PluginRpcCall, RpcResults>;
