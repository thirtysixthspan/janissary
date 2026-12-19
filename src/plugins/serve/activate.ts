import { noFileOpener, type TabPluginActivation } from '../api.js';
import { serveCommand } from './command.js';
import { serveIntents } from './intents.js';
import { isServePayload } from './shared.js';

// The web server tab: `serve web` opens a tab whose terminal is a python3 HTTP server. The host owns
// the process, so closing the tab stops the server. No `reattach`: a server is not brought back on
// Attach, and Detach stops it.
export function activate(): TabPluginActivation {
  return {
    isPayload: isServePayload,
    opener: noFileOpener('serve'),
    command: serveCommand,
    intent: serveIntents,
  };
}
