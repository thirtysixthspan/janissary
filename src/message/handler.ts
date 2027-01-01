import { fileNavigatorHandlers } from './file-navigator.js';
import { monitorHandlers } from './monitor.js';
import { scheduleHandlers } from './schedule.js';
import { sessionHandlers } from './sessions.js';
import { coreHandlers } from './core-rpc.js';
import { editorHandlers } from './editor.js';
import { pluginHandlers } from './plugin.js';

export const rpcHandlers = {
  ...coreHandlers,
  ...editorHandlers,
  ...pluginHandlers,
  ...fileNavigatorHandlers,
  ...monitorHandlers,
  ...scheduleHandlers,
  ...sessionHandlers,
};
