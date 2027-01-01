import { stopPolling } from '../poll.js';
import { clearFlashTimers } from './flash.js';
import { forgetRemoteFilesOf } from '../remote/file-cache.js';
import { unwatchAllDirs } from '../watch.js';
import { filesStateOf } from './state.js';
import type { Managers } from '../../../managers.js';
import type { Tab } from '../../../tab/types.js';
import type { FileNavigatorDetail } from '../../../tab/file-navigator-view.js';

// The tree-view state read back off a navigator, the detail-mode switch its header button drives,
// and one tab's teardown. Split out of `manager.ts` to keep that file under the size
// limit — see `ai/guidelines/code-guidelines.md`.

// Stop one tab's watchers, debounce timer, and creation poll, then clear its state slot so the
// state cannot be reached through the tab again (tab close). The flash timers are cleared through
// the shared descriptor list, so a future third button's timer is cleared by being listed there,
// not here.
export function closeTabState(tab: Tab): void {
  const state = tab.runtime?.filesState;
  if (!state || !tab.runtime) return;
  if (state.debounce) clearTimeout(state.debounce);
  clearFlashTimers(state);
  stopPolling(state);
  unwatchAllDirs(state);
  forgetRemoteFilesOf(state.filesystem);
  state.filesystem.dispose();
  tab.runtime.filesState = undefined;
}

// One tab's expanded directories as a plain sorted array. Sorted only so callers get a deterministic
// order; restore order does not matter, since `buildRows` walks from the root and consults the
// expanded set rather than replaying insertion order.
export function expandedPathsOf(managers: Managers, label: string): string[] {
  const state = filesStateOf(managers, label);
  if (!state) return [];
  return [...state.expanded].toSorted((a, b) => a.localeCompare(b));
}

// One tab's current detail mode. An unknown tab reads as the default.
export function detailOfTab(managers: Managers, label: string): FileNavigatorDetail {
  return filesStateOf(managers, label)?.details ?? 'name';
}

// Switch which detail a tree shows beside each row name. The stat cache survives the switch — the
// values it holds are mode-independent, so only the rendering changes.
export function setTabDetail(
  managers: Managers, label: string, details: FileNavigatorDetail,
  rebuild: (label: string) => void,
): void {
  const state = filesStateOf(managers, label);
  if (!state) return;
  state.details = details;
  rebuild(label);
}
