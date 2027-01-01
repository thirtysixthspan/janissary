import type { RpcResults } from '../protocol.js';
import type { MonitorRpcCall } from '../protocol/monitor.js';
import type { RpcHandlers } from './rpc-handlers.js';

export const MONITOR_HANDLERS = {
  runSuggestion: (controller, params) => controller.runSuggestion(params.id),
  rateSuggestion: (controller, params) => controller.rateSuggestion(params.id, params.up),
  resetMonitorContext: (controller, params) => controller.resetMonitorContext(params.name),
  monitorContextSnapshot: (controller, params) => controller.monitorContextSnapshot(params.name),
} satisfies RpcHandlers<MonitorRpcCall, RpcResults>;
