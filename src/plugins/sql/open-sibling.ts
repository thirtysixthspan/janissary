import type { TabPluginServerCapabilities } from '../api/index.js';
import { openDatabase } from './open-tab.js';
import type { SqlTabs } from './tabs.js';

// The memory icon's guarded sibling route carries a far-side store target instead of a path. The
// source label comes from this call's own origin, so the join is bound to the harness the user
// clicked rather than whatever tab happens to be active.
export function openMemorySibling(capabilities: TabPluginServerCapabilities, tabs: SqlTabs): void {
  const target = capabilities.openMemoryTarget();
  if (target === undefined) return;
  const source = capabilities.originTab();
  if (source === null) return;
  openDatabase(target.store, capabilities, tabs, target, source.label);
}
