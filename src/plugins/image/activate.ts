import path from 'node:path';
import {
  defineIntents, type TabPluginActivation, type TabPluginResources, type TabPluginServerCapabilities,
} from '../api/index.js';
import { fileSize, fileTabPayload, openFileExternally } from '../files.js';
import { saveImageEdit } from './edit.js';
import {
  isImagePayload, isSaveEditPayload, type ImageMode, type ImagePayload, type SaveEditPayload,
} from './shared.js';

function openExternal(file: string, capabilities: TabPluginServerCapabilities): void {
  openFileExternally(file, capabilities, 'image viewer');
}

// `mode` is omitted rather than set to `undefined` for the viewer: a tab payload has to be
// JSON-compatible, and an explicit `undefined` is not.
function imagePayload(
  file: string, resources: TabPluginResources, mode?: ImageMode,
): ImagePayload {
  const payload: ImagePayload = fileTabPayload(file, resources);
  return mode ? { ...payload, mode } : payload;
}

// Both presentations key the tab on the file path, so the viewer and the editor are the same tab.
// `edit` on an image already open as a viewer therefore focuses it and flips it, rather than opening
// a second tab for the same file; the `updateTab` is what carries the mode across for that case.
function openImageTab(
  file: string, capabilities: TabPluginServerCapabilities, mode?: ImageMode,
): void {
  capabilities.openOrFocusTab(file, (resources) => ({
    title: path.basename(file),
    payload: imagePayload(file, resources, mode),
  }));
  if (mode) capabilities.updateTab(file, (resources) => ({ payload: imagePayload(file, resources, mode) }));
}

export function activate(): TabPluginActivation {
  return {
    isPayload: isImagePayload,
    command: (argument, capabilities) => {
      if (!argument) return capabilities.rejectRequest('Usage: image <path>');
      capabilities.openClaimedFiles(argument);
    },
    opener: {
      external: openExternal,
      inline: (file, capabilities) => { openImageTab(file, capabilities); },
      edit: (file, capabilities) => { openImageTab(file, capabilities, 'edit'); },
    },
    // The viewer half answers no intents — its zoom, pan, and orientation are client-local. The
    // editor half answers exactly one: the canvas holds the edited pixels, so the flatten happens in
    // the browser, while the server owns the destination and the filename entirely.
    intent: defineIntents('image', isImagePayload, {
      'save-edit': {
        payload: isSaveEditPayload,
        run: (tabPayload, payload: SaveEditPayload, capabilities) => {
          const name = saveImageEdit(tabPayload.path, payload.dataUrl);
          capabilities.updateTab(tabPayload.path, () => ({
            payload: { ...tabPayload, size: fileSize(tabPayload.path) },
          }));
          return { name };
        },
      },
    }),
  };
}
