import path from 'node:path';
import {
  defineIntents,
  type TabPluginActivation,
  type TabPluginServerCapabilities,
} from '../api/index.js';
import {
  fileSize, fileStamp, openFileInConfiguredViewer, servesContentType, type FileStamp,
} from '../files.js';
import { audioManifest } from './manifest.js';
import {
  appendTrack, emptyPlaylist, removeTrack, selectTrack, trackIndex,
} from './playlist.js';
import {
  AUDIO_TAB_KEY,
  isAudioPayload,
  isRemoveTrackPayload,
  isSelectTrackPayload,
  type AudioPayload,
  type AudioTrack,
  type RemoveTrackPayload,
  type SelectTrackPayload,
} from './shared.js';

function openExternal(file: string, capabilities: TabPluginServerCapabilities): void {
  openFileInConfiguredViewer(file, capabilities, 'audio player');
}

function sameStamp(recorded: FileStamp | undefined, current: FileStamp | undefined): boolean {
  return recorded !== undefined && current !== undefined
    && recorded.size === current.size && recorded.modifiedMs === current.modifiedMs
    && recorded.device === current.device && recorded.inode === current.inode;
}

export function activate(): TabPluginActivation {
  // The plugin's own record of the singleton tab's queue, so an `open` that appends knows what it is
  // appending to — an `updateTab` factory is handed no current payload. It is refreshed from the
  // host's own `tabPayload` on every intent, and reset whenever the opener actually creates the tab,
  // so a tab the user closed and reopened starts from an empty queue rather than a stale one.
  let playlist = emptyPlaylist();
  // The stamp each queued track held when it was queued or last replaced, keyed by path beside the
  // playlist it describes: reopening a changed track registers it afresh so it plays the new bytes,
  // while an unchanged one keeps its queued entry and reference. A track with no stamp — its file
  // could not be read when it was queued — counts as changed on the next open. The map is cleared
  // by the same created-tab reset that empties the playlist, and a removed track's stamp goes with
  // it, so it holds exactly the queued tracks.
  const stamps = new Map<string, FileStamp>();

  const queue = (file: string, capabilities: TabPluginServerCapabilities): void => {
    const name = path.basename(file);
    const size = fileSize(file);
    const currentStamp = fileStamp(file);
    const track = (url: string): AudioTrack => ({ name, path: file, url });
    let created = false;
    capabilities.openOrFocusTab(AUDIO_TAB_KEY, (resources) => {
      created = true;
      stamps.clear();
      if (currentStamp) stamps.set(file, currentStamp);
      playlist = appendTrack(emptyPlaylist(), track(resources.registerFile(file)), size);
      return { title: 'audio', payload: playlist };
    });
    if (created) return;
    const existing = trackIndex(playlist, file);
    const unchanged = existing !== -1 && sameStamp(stamps.get(file), currentStamp);
    capabilities.updateTab(AUDIO_TAB_KEY, (resources) => {
      const entry = unchanged ? playlist.tracks[existing] : track(resources.registerFile(file));
      if (!unchanged) {
        if (currentStamp) stamps.set(file, currentStamp);
        else stamps.delete(file);
      }
      playlist = appendTrack(playlist, entry, size);
      return { payload: playlist };
    });
  };

  const push = (
    next: AudioPayload, capabilities: TabPluginServerCapabilities,
  ): null => {
    playlist = next;
    capabilities.updateTab(AUDIO_TAB_KEY, () => ({ payload: next }));
    return null;
  };

  return {
    isPayload: isAudioPayload,
    // `audio <path>` is a second route into this plugin's own opener, not a second behavior: the
    // host runs its ordinary open pipeline pinned to the audio opener, so path resolution, wildcard
    // expansion, the ten-file limit, and missing-file errors are all identical to `open <path>`.
    command: (argument, capabilities) => {
      if (!argument) return capabilities.rejectRequest('Usage: audio <path>');
      capabilities.openClaimedFiles(argument);
    },
    // The navigator's "Add to playlist" for a multi-row selection. Each path goes through the same
    // open pipeline a wildcard does, so queueing several rows and queueing a glob are one behavior.
    selectionAction: (paths, capabilities) => {
      for (const file of paths) capabilities.openClaimedFiles(file);
    },
    opener: {
      external: openExternal,
      inline: (file, capabilities) => {
        if (servesContentType(audioManifest, file)) queue(file, capabilities);
        else openExternal(file, capabilities);
      },
    },
    intent: defineIntents('audio', isAudioPayload, {
      'select-track': {
        payload: isSelectTrackPayload,
        run: (tabPayload, payload: SelectTrackPayload, capabilities) => {
          const index = trackIndex(tabPayload, payload.path);
          if (index === -1) return capabilities.rejectRequest('select-track names no queued track');
          return push(selectTrack(tabPayload, index, fileSize(tabPayload.tracks[index].path)), capabilities);
        },
      },
      'remove-track': {
        payload: isRemoveTrackPayload,
        run: (tabPayload, payload: RemoveTrackPayload, capabilities) => {
          const index = trackIndex(tabPayload, payload.path);
          if (index === -1) return capabilities.rejectRequest('remove-track names no queued track');
          // The one thing that separates a dropped track from a hand removal: the queue takes the
          // identical path either way, and the drop additionally names itself in the notifications
          // feed. The player stays silent, so a playlist shedding a file never interrupts playback.
          if (payload.unplayable) {
            capabilities.notifyUser(`Dropped ${tabPayload.tracks[index].name} — it could not be played.`);
          }
          stamps.delete(payload.path);
          return push(removeTrack(tabPayload, index, (track) => fileSize(track.path)), capabilities);
        },
      },
    }),
  };
}
