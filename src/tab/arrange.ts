import type { CenterPane, Tab } from './types.js';
import type { TabOperationsPort } from './operations.js';
import { messageBus } from '../bus.js';
import { resolveTabGroup } from './groups.js';
import { isDockableTab } from './dock.js';
import { isCenterActionTab, isReportingTab, isSplitEligibleTab, centerPane } from './placement.js';
import { focusedPane } from './split-selection.js';
import { moveToOtherPane, hasSplit } from './split.js';
import { selectSurvivor } from './survivor.js';
import { applyBranchGroup, branchMembersOf, oppositePane } from './branch-placement.js';
import { removeTabAt } from './reorder.js';
import { renumberTabs } from './utils.js';
import { reorderTabToSibling, setDock } from './operations.js';
import { directChildrenOf, parentTabOf } from './hierarchy.js';
import { tabIdentityOf } from './runtime.js';

export type TabArrangement =
  | { kind: 'move'; position: number }
  | { kind: 'pane'; side: CenterPane }
  | { kind: 'split' }
  | { kind: 'color'; color: string }
  | { kind: 'group'; selector: string }
  | { kind: 'dock'; side: 'left' | 'right' }
  | { kind: 'undock' };

export function arrangeTab(port: TabOperationsPort, label: string, change: TabArrangement): boolean {
  const index = port.findIndex(label);
  const tab = port.tabs[index];
  if (!tab) return false;
  switch (change.kind) {
    case 'move': { return moveTab(port, tab, change.position); }
    case 'pane': { return movePane(port, tab, change.side); }
    case 'split': { return movePane(port, tab); }
    case 'color': { return setColor(port, tab, change.color); }
    case 'group': { return moveGroup(port, tab, change.selector); }
    case 'dock': { return dockTab(port, tab, index, change.side); }
    case 'undock': { return undockTab(port, tab); }
  }
}

function moveTab(port: TabOperationsPort, tab: Tab, position: number): boolean {
  const parent = parentTabOf(port.tabs, tab);
  if (parent) {
    const siblings = directChildrenOf(port.tabs, parent);
    const destination = siblings[Math.min(position, siblings.length) - 1];
    if (!destination || destination.label === tab.label) return true;
    reorderTabToSibling(port, tabIdentityOf(parent), tabIdentityOf(tab), tabIdentityOf(destination));
    return true;
  }
  const mates = port.tabs.filter((candidate) => {
    if (candidate.label === tab.label) return true;
    if (tab.hidden) return isCenterActionTab(candidate) && candidate.group === tab.group && centerPane(candidate) === centerPane(tab);
    if (tab.dock) return candidate.dock === tab.dock;
    if (isReportingTab(tab)) return isReportingTab(candidate);
    return isCenterActionTab(candidate) && candidate.group === tab.group && centerPane(candidate) === centerPane(tab);
  });
  const destination = mates[Math.min(position, mates.length) - 1];
  if (!destination || destination.label === tab.label) return true;
  const activeLabel = port.tabs[port.activeTab]?.label;
  const index = port.findIndex(tab.label);
  const destinationIndex = port.findIndex(destination.label);
  const remaining = removeTabAt(port.tabs, index);
  remaining.splice(destinationIndex, 0, tab);
  port.tabs = renumberTabs(remaining);
  repairAfterReorder(port, activeLabel);
  return true;
}

function setColor(port: TabOperationsPort, tab: Tab, color: string): boolean {
  if (tab.dotColor === color) return true;
  tab.dotColor = color;
  messageBus.emit('state', { type: 'dirty' });
  return true;
}

function moveGroup(port: TabOperationsPort, tab: Tab, selector: string): boolean {
  if (isReportingTab(tab)) return false;
  const group = resolveTabGroup(port.tabs, selector, tab, tab.dotColor);
  const branch = branchMembersOf(port.tabs, tab);
  if (branch.every((member) => member.group === group.id)) return true;
  const activeLabel = port.tabs[port.activeTab]?.label;
  port.tabs = applyBranchGroup(port.tabs, branch, group);
  repairAfterReorder(port, activeLabel);
  return true;
}

function paneMoveSecondary(
  tabs: Tab[],
  branchLabels: ReadonlySet<string>,
  tabLabel: string,
  sourcePane: CenterPane,
  activeLabel: string,
  activePane: CenterPane,
  targetPane: CenterPane,
  secondaryLabel: string | undefined,
  focusHistory: string[],
  splitRemains: boolean,
): string | undefined {
  if (!splitRemains) return undefined;
  if (branchLabels.has(activeLabel)) {
    return selectSurvivor(tabs, oppositePane(targetPane), [secondaryLabel, activeLabel], focusHistory);
  }
  if (targetPane === activePane) {
    return selectSurvivor(tabs, oppositePane(targetPane), [secondaryLabel], focusHistory);
  }
  if (secondaryLabel !== undefined && branchLabels.has(secondaryLabel)) return secondaryLabel;
  if (sourcePane === activePane) return tabLabel;
  return selectSurvivor(tabs, targetPane, [secondaryLabel], focusHistory);
}

function movePane(port: TabOperationsPort, tab: Tab, side?: CenterPane): boolean {
  if (!isSplitEligibleTab(tab)) return false;
  const active = port.tabs[port.activeTab];
  if (!active) return false;
  const branch = branchMembersOf(port.tabs, tab);
  const branchLabels = new Set(branch.map((member) => member.label));
  const sourcePane = centerPane(tab);
  const targetPane = side ?? oppositePane(sourcePane);
  const eligibleBranch = branch.filter((member) => isSplitEligibleTab(member));
  if (side !== undefined && eligibleBranch.every((member) => centerPane(member) === side)) return true;
  const activeLabel = active.label;
  const activePane = centerPane(active);
  const result = moveToOtherPane(
    port.tabs, tab.label, activeLabel, port.secondaryTabLabel, port.focusHistory, side,
  );
  if (!result) return false;
  if (result.tabs.every((candidate) => candidate.label !== tab.label)) return false;
  port.tabs = result.tabs;
  port.activeTab = port.findIndex(activeLabel);
  port.secondaryTabLabel = paneMoveSecondary(
    result.tabs, branchLabels, tab.label, sourcePane, activeLabel, activePane, targetPane,
    port.secondaryTabLabel, port.focusHistory, hasSplit(result.tabs),
  );
  port.repairSelections();
  messageBus.emit('state', { type: 'dirty' });
  return true;
}

function dockTab(port: TabOperationsPort, tab: Tab, index: number, side: 'left' | 'right'): boolean {
  if (!isDockableTab(tab)) return false;
  if (isCenterActionTab(tab) && port.tabs.filter(isCenterActionTab).length <= 1) return false;
  if (tab.dock === side) return true;
  setDock(port, index, side);
  return true;
}

function undockTab(port: TabOperationsPort, tab: Tab): boolean {
  if (tab.hidden) return false;
  if (!tab.dock) return true;
  tab.dock = undefined;
  tab.pane = focusedPane(port.tabs, port.activeTab) === 'right' ? 'right' : undefined;
  port.repairSelections();
  messageBus.emit('state', { type: 'dirty' });
  return true;
}

function repairAfterReorder(port: TabOperationsPort, activeLabel: string | undefined): void {
  port.activeTab = activeLabel === undefined ? -1 : port.findIndex(activeLabel);
  port.repairSelections();
  messageBus.emit('state', { type: 'dirty' });
}
