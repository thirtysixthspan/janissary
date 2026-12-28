import type { TabPluginDeclaration } from './api/index.js';
import { asciicastManifest } from './asciicast/manifest.js';
import { audioManifest } from './audio/manifest.js';
import { agentMonitorManifest } from './agent-monitor/manifest.js';
import { commandsManifest } from './commands/manifest.js';
import { conversationsManifest } from './conversations/manifest.js';
import { connectionsManifest } from './connections/manifest.js';
import { diffManifest } from './diff/manifest.js';
import { hostsManifest } from './hosts/manifest.js';
import { imageManifest } from './image/manifest.js';
import { launcherManifest } from './launcher/manifest.js';
import { markdownManifest } from './markdown/manifest.js';
import { modelsManifest } from './models/manifest.js';
import { pageManifest } from './page/manifest.js';
import { pdfManifest } from './pdf/manifest.js';
import { rolesManifest } from './roles/manifest.js';
import { schedulesManifest } from './schedules/manifest.js';
import { scriptsManifest } from './scripts/manifest.js';
import { searchManifest } from './search/manifest.js';
import { serveManifest } from './serve/manifest.js';
import { shellManifest } from './shell/manifest.js';
import { sessionsManifest } from './sessions/manifest.js';
import { sqlManifest } from './sql/manifest.js';
import { videoManifest } from './video/manifest.js';

export const tabPluginCatalog = [
  agentMonitorManifest, asciicastManifest, audioManifest, commandsManifest, connectionsManifest, conversationsManifest, diffManifest, hostsManifest, imageManifest, launcherManifest,
  markdownManifest, modelsManifest, pageManifest, pdfManifest, rolesManifest, schedulesManifest, scriptsManifest, searchManifest, serveManifest, sessionsManifest,
  shellManifest, sqlManifest, videoManifest,
] as const satisfies readonly TabPluginDeclaration[];
export type ProductionTabPluginId = (typeof tabPluginCatalog)[number]['id'];
