import type { CenterPane, Tab } from './types.js';
import { applyBranchPane, branchMembersOf } from './branch-placement.js';
import { rootTabOf } from './hierarchy.js';
import { centerPane, isCenterActionTab, isSplitEligibleTab } from './placement.js';
import { selectSurvivor } from './survivor.js';

export type SplitState = {
  tabs: Tab[];
  activeLabel: string;
  secondaryLabel?: string;
};

export function hasSplit(tabs: Tab[]): boolean {
  return tabs.some((tab) => isSplitEligibleTab(tab) && tab.pane === 'right');
}

function distinctEligibleRoots(tabs: Tab[]): number {
  const roots = new Set<string>();
  for (const tab of tabs) {
    if (isSplitEligibleTab(tab)) roots.add(rootTabOf(tabs, tab).label);
  }
  return roots.size;
}

function displayedBranchMember(
  branchLabels: ReadonlySet<string>, activeLabel: string, secondaryLabel: string | undefined,
): string | undefined {
  if (branchLabels.has(activeLabel)) return activeLabel;
  return secondaryLabel !== undefined && branchLabels.has(secondaryLabel) ? secondaryLabel : undefined;
}

export function moveToOtherPane(
  tabs: Tab[],
  targetLabel: string,
  activeLabel: string,
  secondaryLabel: string | undefined,
  focusHistory: string[],
  destinationPane?: CenterPane,
): SplitState | undefined {
  const targetIndex = tabs.findIndex((tab) => tab.label === targetLabel);
  const target = tabs[targetIndex];
  if (!target || !isSplitEligibleTab(target)) return undefined;
  if (!hasSplit(tabs) && distinctEligibleRoots(tabs) < 2) return undefined;
  const branch = branchMembersOf(tabs, target);
  const branchLabels = new Set(branch.map((member) => member.label));
  const returnedActiveLabel = displayedBranchMember(branchLabels, activeLabel, secondaryLabel) ?? targetLabel;

  const nextTabs = tabs.map((tab) => ({ ...tab }));
  const nextTarget = nextTabs[targetIndex];
  const sourcePane = centerPane(nextTarget);
  const targetPane: CenterPane = destinationPane ?? (sourcePane === 'left' ? 'right' : 'left');
  applyBranchPane(nextTabs, branchLabels, targetPane);

  if (!hasSplit(tabs)) {
    const restored = selectSurvivor(nextTabs, 'left', [], focusHistory);
    if (!restored) return undefined;
    return { tabs: nextTabs, activeLabel: returnedActiveLabel, secondaryLabel: restored };
  }

  const sourceTabs = nextTabs.filter(
    (tab) => isSplitEligibleTab(tab) && centerPane(tab) === sourcePane,
  );
  if (sourceTabs.length === 0) {
    for (const tab of nextTabs) if (isCenterActionTab(tab)) tab.pane = undefined;
    return { tabs: nextTabs, activeLabel: returnedActiveLabel };
  }

  const restored = selectSurvivor(nextTabs, sourcePane, [activeLabel, secondaryLabel], focusHistory);
  return { tabs: nextTabs, activeLabel: returnedActiveLabel, secondaryLabel: restored };
}
