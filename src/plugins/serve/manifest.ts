import {
  TAB_PLUGIN_API_VERSION,
  type TabPluginDeclaration,
} from '../api/index.js';
import { SERVE_PAYLOAD_SCHEMA_VERSION } from './shared.js';

export const serveManifest = {
  id: 'serve',
  version: '1.0.0',
  apiVersion: TAB_PLUGIN_API_VERSION,
  payloadSchemaVersion: SERVE_PAYLOAD_SCHEMA_VERSION,
  tabLabelPrefix: 'serve',
  // Named `serve`, `serve-2`, … for what they are, never from the agent-name pool.
  agentNamedTabs: false,
  fileExtensions: {},
  command: 'serve',
  // The server is the tab's terminal, started from the payload factory.
  spawnTerminal: true,
  // Recorded like a shell: an asciicast and a text transcript of what the server printed.
  recordsTerminal: true,
  capabilities: [
    'originTab',
    'launchTab',
    'updateTab',
    'terminalRunning',
    'dispatchLineWithOutput',
    'notifyUser',
    'rejectRequest',
    'reportFailure',
  ],
} as const satisfies TabPluginDeclaration;
