import type { TabPluginLoader } from './api/index.js';
import type { ProductionTabPluginId } from './catalog.js';

export const tabPluginLoaders = {
  'agent-monitor': () => import('./agent-monitor/activate.js'),
  asciicast: () => import('./asciicast/activate.js'),
  audio: () => import('./audio/activate.js'),
  commands: () => import('./commands/activate.js'),
  connections: () => import('./connections/activate.js'),
  conversations: () => import('./conversations/activate.js'),
  diff: () => import('./diff/activate.js'),
  hosts: () => import('./hosts/activate.js'),
  image: () => import('./image/activate.js'),
  launcher: () => import('./launcher/activate.js'),
  markdown: () => import('./markdown/activate.js'),
  models: () => import('./models/activate.js'),
  page: () => import('./page/activate.js'),
  pdf: () => import('./pdf/activate.js'),
  roles: () => import('./roles/activate.js'),
  schedules: () => import('./schedules/activate.js'),
  scripts: () => import('./scripts/activate.js'),
  search: () => import('./search/activate.js'),
  serve: () => import('./serve/activate.js'),
  sessions: () => import('./sessions/activate.js'),
  shell: () => import('./shell/activate.js'),
  sql: () => import('./sql/activate.js'),
  video: () => import('./video/activate.js'),
} satisfies Record<ProductionTabPluginId, TabPluginLoader>;
