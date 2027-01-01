import type { RpcResults } from '../protocol.js';
import type { ScheduleRpcCall } from '../protocol/schedule.js';
import type { RpcHandlers } from './rpc-handlers.js';

export const SCHEDULE_HANDLERS = {
  closeScheduleLaunch: (controller) => controller.closeScheduleLaunch(),
} satisfies RpcHandlers<ScheduleRpcCall, RpcResults>;
