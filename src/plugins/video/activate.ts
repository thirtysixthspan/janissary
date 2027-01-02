import {
  defineIntents,
  settleInBackground,
  type TabPluginActivation,
  type TabPluginServerCapabilities,
} from '../api/index.js';
import {
  dropFileStamp, fileTabPayload, openFileInConfiguredViewer, openOrRefreshFileTab, servesContentType, type FileStamp,
} from '../files.js';
import { videoManifest } from './manifest.js';
import {
  isCaptureFramePayload,
  isEmptyPayload,
  isVideoPayload,
  type CaptureFramePayload,
} from './shared.js';
import { saveVideoShot } from './shot.js';
import { startSnapshot } from './snapshot.js';
import { isSnapshotArgument, parseSnapshotArgument } from './snapshot-parse.js';

function openExternal(file: string, capabilities: TabPluginServerCapabilities): void {
  openFileInConfiguredViewer(file, capabilities, 'video player');
}

export function activate(): TabPluginActivation {
  // The stamp each tab last showed, so reopening a changed video refreshes its tab with a new
  // reference while an unchanged one is only focused. External-only containers never enter it:
  // they go to the configured player without opening a tab.
  const stamps = new Map<string, FileStamp>();

  return {
    isPayload: isVideoPayload,
    // `video <path>` is a second route into this plugin's own opener, not a second behavior: the
    // host runs its ordinary open pipeline pinned to the video opener, so path resolution, wildcard
    // expansion, the ten-file limit, and missing-file errors are all identical to `open <path>`.
    command: (argument, capabilities) => {
      if (!argument) return capabilities.rejectRequest('Usage: video <path>');
      if (isSnapshotArgument(argument)) {
        const request = parseSnapshotArgument(argument);
        if ('error' in request) return capabilities.rejectRequest(request.error);
        const snapshot = startSnapshot(request, capabilities);
        if (snapshot) settleInBackground(snapshot);
        return;
      }
      capabilities.openClaimedFiles(argument);
    },
    opener: {
      external: openExternal,
      inline: (file, capabilities) => {
        if (!servesContentType(videoManifest, file)) {
          openExternal(file, capabilities);
          return;
        }
        openOrRefreshFileTab(file, capabilities, stamps, (resources) => ({
          ...fileTabPayload(file, resources),
          player: capabilities.configuredViewer(),
        }));
      },
    },
    intent: defineIntents('video', isVideoPayload, {
      'capture-frame': {
        payload: isCaptureFramePayload,
        run: (tabPayload, payload: CaptureFramePayload) => ({
          name: saveVideoShot(tabPayload.path, payload.dataUrl),
        }),
      },
      'open-external': {
        payload: isEmptyPayload,
        run: (tabPayload, _payload: Record<string, never>, capabilities) => {
          openExternal(tabPayload.path, capabilities);
          return null;
        },
      },
    }),
    tabClosed(instanceKey) {
      dropFileStamp(stamps, instanceKey);
    },
  };
}
