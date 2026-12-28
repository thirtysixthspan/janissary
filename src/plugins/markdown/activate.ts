import path from 'node:path';
import {
  defineIntents,
  type TabPluginActivation,
  type TabPluginServerCapabilities,
} from '../api/index.js';
import { fileTabPayload, openFileExternally } from '../files.js';
import { isMarkdownPayload } from './shared.js';

function openExternal(file: string, capabilities: TabPluginServerCapabilities): void {
  openFileExternally(file, capabilities, 'viewer');
}

export function activate(): TabPluginActivation {
  return {
    isPayload: isMarkdownPayload,
    opener: {
      external: openExternal,
      inline: (file, capabilities) => {
        capabilities.openOrFocusTab(file, (resources) => ({
          title: path.basename(file),
          payload: fileTabPayload(file, resources),
        }));
      },
    },
    // The markdown view answers no intents: it renders a snapshot of the file and its scroll
    // position is client-local. The contract still requires a handler, so every request is refused —
    // a bad request rather than a broken plugin, except for a tab payload this plugin cannot have
    // produced.
    intent: defineIntents('markdown', isMarkdownPayload, {}),
  };
}
