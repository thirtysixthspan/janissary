import { noFileOpener, type TabPluginActivation } from '../api/index.js';
import { serveCommand, serveFromNavigator } from './command.js';
import { serveIntents } from './intents.js';
import { isServePayload } from './shared.js';

// The web server tab: `serve web` opens a tab whose terminal is the install's Node `serve-web`
// server. The host owns the process, so closing the tab stops the server. The plugin has no
// `reattach`, and Detach stops its servers because `restoredOnAttach` in
// `src/sessions/restore-tabs.ts` does not name it.
export function activate(): TabPluginActivation {
  return {
    isPayload: isServePayload,
    opener: { ...noFileOpener('serve'), inline: serveFromNavigator },
    command: serveCommand,
    intent: serveIntents,
  };
}
