import type { Tab } from './types.js';
import { rootTabOf } from './hierarchy.js';
import { tabIdentityOf, tabRuntime } from './runtime.js';

export function recordDisplayedSelection(tabs: Tab[], label: string | undefined): void {
  if (label === undefined) return;
  const tab = tabs.find((candidate) => candidate.label === label);
  if (!tab) return;
  const root = rootTabOf(tabs, tab);
  if (root === tab) {
    if (root.runtime?.displayedDescendantIdentity !== undefined) delete root.runtime.displayedDescendantIdentity;
    return;
  }
  tabRuntime(root).displayedDescendantIdentity = tabIdentityOf(tab);
}
