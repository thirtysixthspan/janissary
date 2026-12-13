import type { Tab } from './types.js';
import type { Managers } from '../managers.js';
import { messageBus } from '../bus.js';
import { closeTabResources } from './cleanup.js';
import { closeQuitsApp } from './placement.js';
import { removeTabs } from './reorder.js';
import { isSshTab } from './view-guards.js';
import { beginDwell } from './dwell.js';
import { tabRuntime } from './runtime.js';

// Resolves TabManager.closeTab: closing the last qualifying root tab exits the app exactly as `quit` does,
// releasing nothing first, since shutdown releases everything. Any other close releases the tab's external resources, removes it from `tabs`,
// and restores focus.
// `applyResult` is called with the new `tabs`/`activeTab` *before* the `state:dirty` emit below —
// mirroring `reorderTabOp`'s documented invariant — so the resulting broadcast (some listeners
// read manager state synchronously off that emit) reflects the tab's removal instead of the
// stale, pre-removal array.
function claimMembers(members: Tab[]): Tab[] {
  const newlyClaimed: Tab[] = [];
  for (const member of members) {
    const runtime = tabRuntime(member);
    const alreadyClaimed = runtime.closing === true;
    runtime.closing = true;
    if (!alreadyClaimed) newlyClaimed.push(member);
  }
  return newlyClaimed;
}

async function aggregateCloseWalks(walks: Promise<void>[], label: string): Promise<void> {
  const results = await Promise.allSettled(walks);
  const failures: unknown[] = [];
  for (const result of results) {
    if (result.status !== 'rejected') continue;
    if (result.reason instanceof AggregateError) failures.push(...result.reason.errors);
    else failures.push(result.reason);
  }
  if (failures.length > 0) throw new AggregateError(failures, `Closing tab "${label}" failed.`);
}

export function closeTabOp(
  tabs: Tab[],
  activeTab: number,
  index: number,
  managers: Managers,
  openFiles: Map<string, string>,
  discardFocusHistoryLabel: (label: string) => void,
  popFocusHistory: () => number | undefined,
  applyResult: (tabs: Tab[], activeTab: number) => number | void,
  resolveTabs?: () => Tab[],
  members?: Tab[],
): Promise<void> | undefined {
  const tab = tabs[index];
  if (!tab || tab.runtime?.closing) return;
  const memberList = members && members.length > 0 ? members : [tab];
  const newlyClaimed = claimMembers(memberList);
  for (const member of newlyClaimed) {
    managers.agent?.closeCaller(member);
    if (member.view === 'monitor' || member.plugin?.id === 'agent-monitor') managers.agent?.closeMonitor(member.label);
  }
  if (closeQuitsApp(tabs, index)) {
    messageBus.emit('app', { type: 'exit' });
    return;
  }
  const walks = newlyClaimed.map((member) => closeTabResources(member, managers, openFiles));
  const resourcesReleased = aggregateCloseWalks(walks, tab.label);
  const wasActive = index === activeTab;
  for (const member of memberList) discardFocusHistoryLabel(member.label);
  const nextTabs = removeTabs(tabs, memberList);
  const restored = wasActive ? popFocusHistory() : undefined;
  const restoredLabel = restored === undefined ? undefined : tabs[restored]?.label;
  const selectedLabel = wasActive ? restoredLabel : tabs[activeTab]?.label;
  const selectedIndex = nextTabs.findIndex((candidate) => candidate.label === selectedLabel);
  const nextActiveTab = selectedIndex === -1 ? Math.min(index, nextTabs.length - 1) : selectedIndex;
  const finalActiveTab = applyResult(nextTabs, nextActiveTab) ?? nextActiveTab;
  // The tab that just became active starts its unread dwell rather than dropping its badge, so a
  // glance at a tab the close moved focus onto is not mistaken for having read it. `resolveTabs` is
  // passed rather than `nextTabs` because that array is a fresh object per tab — `removeTabs` maps
  // each survivor into a new one — and the dwell fires later, by which time `port.tabs` may be a
  // newer array again.
  const active = nextTabs[finalActiveTab];
  if (active) beginDwell(resolveTabs ?? (() => nextTabs), active.label);
  messageBus.emit('state', { type: 'dirty' });
  // A plain ssh tab is a row in the sessions list, and every other manager's release has already
  // announced its own. Raised here rather than in the resource walk above because the list is
  // composed synchronously off this signal from `tabs` itself: the walk still runs with the closing
  // tab in the array, so a signal from there would recompose the very row it is meant to remove.
  if (memberList.some((member) => isSshTab(member))) messageBus.emit('sessions', { type: 'changed' });
  return resourcesReleased;
}
