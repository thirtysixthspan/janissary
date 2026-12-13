import type { TabGroup } from './groups.js';
import { tabGroupName } from './groups.js';
import { directChildrenOf, rootTabOf } from './hierarchy.js';
import { centerPane, isCenterActionTab, isSplitEligibleTab } from './placement.js';
import { removeTabAt } from './reorder.js';
import { focusedPane } from './split-selection.js';
import { selectSurvivor } from './survivor.js';
import type { CenterPane, Tab } from './types.js';
import { insertTabInGroup } from './utils.js';

export type BranchPlacementPort = {
  tabs: Tab[];
  activeTab: number;
  secondaryTabLabel?: string;
  focusHistory: string[];
  repairSelections(): void;
};

export function branchMembersOf(tabs: Tab[], member: Tab): Tab[] {
  const root = rootTabOf(tabs, member);
  const visited = new Set<Tab>([root]);
  const queue = [root];
  for (let index = 0; index < queue.length; index++) {
    const children = directChildrenOf(tabs, queue[index]);
    for (const child of children) {
      if (visited.has(child)) continue;
      visited.add(child);
      queue.push(child);
    }
  }
  return tabs.filter((tab) => visited.has(tab));
}

export function applyBranchPane(tabs: Tab[], branchLabels: ReadonlySet<string>, pane: CenterPane): void {
  for (const tab of tabs) {
    if (!branchLabels.has(tab.label) || !isSplitEligibleTab(tab)) continue;
    tab.pane = pane === 'right' ? 'right' : undefined;
  }
}

export function applyBranchGroup(tabs: Tab[], members: Tab[], group: TabGroup): Tab[] {
  let next = tabs;
  for (const member of members) {
    const current = next.find((tab) => tab.label === member.label);
    if (!current) continue;
    const remaining = removeTabAt(next, next.indexOf(current));
    current.group = group.id;
    current.groupName = group.name;
    current.groupColor = group.color;
    next = insertTabInGroup(remaining, current);
  }
  return next;
}

export function oppositePane(pane: CenterPane): CenterPane {
  return pane === 'right' ? 'left' : 'right';
}

function selectionAfterAttach(
  port: BranchPlacementPort,
  activeLabel: string | undefined,
  secondaryLabel: string | undefined,
  focused: CenterPane,
  childPane: CenterPane,
  destinationPane: CenterPane,
  callerLabel: string,
): { activeLabel: string | undefined; secondaryLabel: string | undefined } {
  if (destinationPane === focused) {
    return {
      activeLabel: callerLabel,
      secondaryLabel: selectSurvivor(port.tabs, childPane, [secondaryLabel, activeLabel], port.focusHistory),
    };
  }
  const survivor = selectSurvivor(port.tabs, focused, [activeLabel, secondaryLabel], port.focusHistory);
  return {
    activeLabel: survivor ?? callerLabel,
    secondaryLabel: survivor === undefined ? undefined : callerLabel,
  };
}

export function placeBranchUnderCaller(
  port: BranchPlacementPort, childLabel: string, callerLabel: string, incarnation: string,
): boolean {
  const child = port.tabs.find((tab) => tab.label === childLabel);
  const caller = port.tabs.find((tab) => tab.label === callerLabel);
  if (!child || !caller) return false;
  const branch = branchMembersOf(port.tabs, child);
  const branchLabels = new Set(branch.map((member) => member.label));
  const activeLabel = port.tabs[port.activeTab]?.label;
  const secondaryLabel = port.secondaryTabLabel;
  const focused = focusedPane(port.tabs, port.activeTab);
  const childPane = centerPane(child);
  const callerCenter = isCenterActionTab(caller);
  const destinationPane = callerCenter ? centerPane(caller) : childPane;
  const displayed = activeLabel === childLabel || secondaryLabel === childLabel;
  child.parentIncarnation = incarnation;
  const group: TabGroup = { id: caller.group, name: tabGroupName(caller), color: caller.groupColor };
  const grouped = applyBranchGroup(port.tabs, branch, group);
  if (grouped !== port.tabs) port.tabs.splice(0, port.tabs.length, ...grouped);
  if (callerCenter) applyBranchPane(port.tabs, branchLabels, destinationPane);
  const selection = displayed && callerCenter && childPane !== destinationPane
    ? selectionAfterAttach(port, activeLabel, secondaryLabel, focused, childPane, destinationPane, callerLabel)
    : { activeLabel, secondaryLabel };
  port.activeTab = selection.activeLabel === undefined
    ? -1
    : port.tabs.findIndex((tab) => tab.label === selection.activeLabel);
  port.secondaryTabLabel = selection.secondaryLabel;
  port.repairSelections();
  return true;
}
