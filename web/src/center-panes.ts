import type { TabView } from '@shared/protocol';
import { centerPane } from '@shared/tab/placement';
import { busyWithDescendants } from './shared/tab/hierarchy-busy';
import type { TabEntry } from './tab-entries';

// The rules that decide which tab shows in which pane of the split centre strip, as plain
// functions a test can call without rendering the area. Which pane a single tab occupies is the
// server's rule, shared through `@shared/tab/placement`.

export function entriesInPane(entries: TabEntry[], pane: 'left' | 'right'): TabEntry[] {
  return entries.filter((entry) => centerPane(entry.tab) === pane);
}

export function rootEntryOf(entry: TabEntry, entries: TabEntry[]): TabEntry {
  const seen = new Set<TabEntry>([entry]);
  let current = entry;
  while (current.tab.parentIdentity !== undefined) {
    const parent = entries.find((candidate) => candidate.tab.tabIdentity === current.tab.parentIdentity);
    if (parent === undefined || seen.has(parent)) return current;
    seen.add(parent);
    current = parent;
  }
  return current;
}

export function rootEntriesInPane(entries: TabEntry[], pane: 'left' | 'right'): TabEntry[] {
  return entriesInPane(entries, pane).filter((entry) => rootEntryOf(entry, entries) === entry);
}

function rememberedDescendantEntry(
  root: TabEntry,
  entries: TabEntry[],
  pane: 'left' | 'right',
): TabEntry | undefined {
  const identity = root.tab.displayedDescendantIdentity;
  if (identity === undefined) return undefined;
  const displayed = entries.find((entry) => entry.tab.tabIdentity === identity
    && !entry.tab.hidden && !entry.tab.dock
    && centerPane(entry.tab) === pane
    && rootEntryOf(entry, entries) === root);
  return displayed === root ? undefined : displayed;
}

function projectSlotTab(root: TabEntry, displayed: TabEntry, tabs: TabView[]): TabView {
  const busy = busyWithDescendants(displayed.tab, tabs);
  if (displayed === root) return busy === root.tab.busy ? root.tab : { ...root.tab, busy };
  return {
    ...root.tab,
    label: displayed.tab.label,
    title: displayed.tab.title,
    dotColor: displayed.tab.dotColor,
    busy,
    groupColor: displayed.tab.groupColor,
  };
}

type CenterSlot = {
  root: TabEntry;
  displayed: TabEntry;
  view: TabView;
  active: boolean;
};

export function slotsInPane(entries: TabEntry[], pane: 'left' | 'right', current: TabEntry): CenterSlot[] {
  const currentRoot = rootEntryOf(current, entries);
  const tabs = entries.map((entry) => entry.tab);
  return rootEntriesInPane(entries, pane).map((root) => {
    const active = root === currentRoot;
    const displayed = active ? current : rememberedDescendantEntry(root, entries, pane) ?? root;
    return { root, displayed, view: projectSlotTab(root, displayed, tabs), active };
  });
}

export function selectedIndexForPane(
  tabs: TabView[],
  activeTab: number,
  secondaryTab: number | undefined,
  pane: 'left' | 'right',
): number | undefined {
  const focused = tabs[activeTab];
  return focused && centerPane(focused) === pane ? activeTab : secondaryTab;
}

// The entry a pane shows: the one matching the pane's selected index, or the first visible entry
// when that index is not in this pane.
export function currentEntryForPane(
  visibleEntries: TabEntry[],
  selected: number | undefined,
): TabEntry | undefined {
  return visibleEntries.find((entry) => entry.index === selected) ?? visibleEntries[0];
}
