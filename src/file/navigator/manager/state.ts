import { tabRuntime } from '../../../tab/runtime.js';
import type { Managers } from '../../../managers.js';
import type { FilesTabState } from '../state.js';
import type { Tab } from '../../../tab/types.js';

// A navigator's state lives on its tab's runtime, so resolving it is reading that slot off the
// tab the label names. Reads never create a runtime: a tab that never opened a tree has none.
export function filesStateOf(managers: Managers, label: string): FilesTabState | undefined {
  return managers.tab.byLabel(label)?.runtime?.filesState;
}

// Attach a freshly opened tree's state to its tab, creating the runtime once. Called right after
// the tab is opened, while it is already in the manager's list under its label.
export function attachFilesState(managers: Managers, label: string, state: FilesTabState): void {
  const tab = managers.tab.byLabel(label);
  if (tab) tabRuntime(tab).filesState = state;
}

export function withFilesState<T>(
  managers: Managers, label: string, missing: T, use: (state: FilesTabState) => T,
): T {
  const state = filesStateOf(managers, label);
  return state ? use(state) : missing;
}

export function findOpenFilesTab(
  managers: Managers, label: string,
): { state: FilesTabState; tab: Tab } | undefined {
  const tab = managers.tab.byLabel(label);
  const state = tab?.runtime?.filesState;
  return tab?.files && state ? { state, tab } : undefined;
}
