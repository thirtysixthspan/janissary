import {
  TAB_PLUGIN_API_VERSION,
  type TabPluginDeclaration,
} from '../api/index.js';
import { VIDEO_PAYLOAD_SCHEMA_VERSION } from './shared.js';

export const videoManifest = {
  id: 'video',
  version: '1.0.0',
  apiVersion: TAB_PLUGIN_API_VERSION,
  payloadSchemaVersion: VIDEO_PAYLOAD_SCHEMA_VERSION,
  tabLabelPrefix: 'video',
  fileExtensions: {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.ogv': 'video/ogg',
    '.mov': 'video/quicktime',
    '.mkv': undefined,
    '.avi': undefined,
    '.wmv': undefined,
    '.flv': undefined,
    '.mpg': undefined,
    '.mpeg': undefined,
  },
  editGesture: 'open external',
  // Every container this plugin claims is playable, which is what lets `play` route one here. The six
  // claimed with no content type are playable through the configured player rather than in a tab, which
  // is what their inline presentation already does for `open`.
  playable: true,
  command: 'video',
  capabilities: [
    'note',
    'openOrFocusTab',
    'updateTab',
    'openClaimedFiles',
    'configuredViewer',
    'originTab',
    'openExternally',
    'rejectRequest',
    'reportFailure',
  ],
} as const satisfies TabPluginDeclaration;
