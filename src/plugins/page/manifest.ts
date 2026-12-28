import {
  TAB_PLUGIN_API_VERSION,
  type TabPluginDeclaration,
} from '../api/index.js';
import { PAGE_PAYLOAD_SCHEMA_VERSION } from './shared.js';

// The embedded web page. It claims no file extensions and no command: it is reached only through the
// web-target claim, which is the `open` command's web branch — an http/https address, or any address
// preceded by the `page` keyword.
export const pageManifest = {
  id: 'page',
  version: '1.0.0',
  apiVersion: TAB_PLUGIN_API_VERSION,
  payloadSchemaVersion: PAGE_PAYLOAD_SCHEMA_VERSION,
  tabLabelPrefix: 'page',
  fileExtensions: {},
  webTargets: true,
  // Left alone, the browser answers Cmd+R by reloading the whole application window. The claim holds
  // only while a page tab is the current one, and covers focus in the tab's own controls; a press
  // inside the embedded page is caught by the bundled extension instead.
  chords: ['meta+r'],
  capabilities: [
    'note',
    'openOrFocusTab',
    'updateTab',
    'snapshotTab',
    'openExternally',
    'rejectRequest',
    'reportFailure',
  ],
} as const satisfies TabPluginDeclaration;
