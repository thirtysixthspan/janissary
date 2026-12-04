import {
  TAB_PLUGIN_API_VERSION,
  type TabPluginDeclaration,
} from '../api.js';
import { SQL_PAYLOAD_SCHEMA_VERSION } from './shared.js';

export const sqlManifest = {
  id: 'sql',
  version: '1.0.0',
  apiVersion: TAB_PLUGIN_API_VERSION,
  payloadSchemaVersion: SQL_PAYLOAD_SCHEMA_VERSION,
  tabLabelPrefix: 'sql',
  fileExtensions: {
    '.sqlite': undefined,
    '.sqlite3': undefined,
    '.db': undefined,
  },
  editsOwnFiles: true,
  command: 'sql',
  selectionAction: { label: 'Open in SQL tab', action: 'open', includeSingleFile: true },
  notifications: ['databases'],
  capabilities: [
    'note',
    'openOrFocusTab',
    'updateTab',
    'ownTabKeys',
    'projectFileList',
    'topicData',
    'topicAction',
    'notifyUser',
    'openExternally',
    'originTab',
    'openMemoryTarget',
    'joinRemoteWorkspace',
    'releaseRemoteWorkspace',
    'closeOwnTab',
    'rejectRequest',
    'reportFailure',
  ],
} as const satisfies TabPluginDeclaration;
