import type { Tab } from './types.js';
import type { Managers } from '../managers.js';
import { TAB_RENAME_MAX_LENGTH } from './rename-limits.js';
import { messageBus } from '../bus.js';
import { notify } from '../notifications/index.js';
import { closeTabOp } from './close.js';
import { renameTabOp } from './rename.js';
import { retargetRemoteFile } from '../editor/remote-rename.js';
import { applyDock, canDockTab } from './dock.js';
import { insertTabInGroup } from './utils.js';
import { setActiveTabOp, moveTabOp, reorderTabOp, reorderTabToOp } from './navigation-commands.js';
import { centerPane, isCenterActionTab } from './placement.js';
import { hasSplit, moveToOtherPane } from './split.js';
import { focusedPane, recentLabel } from './split-selection.js';
import { revealTab } from './visibility.js';
import { ancestorsOf, directChildrenOf, parentTabOf } from './hierarchy.js';
import { selectSurvivor } from './survivor.js';
import { computeReorderTo } from './reorder.js';
import { tabIdentityOf } from './runtime.js';

export type TabOperationsPort = {
  tabs: Tab[];
  activeTab: number;
  secondaryTabLabel?: string;
  focusHistory: string[];
  managerServices: Managers;
  openFiles: Map<string, string>;
  findIndex(label: string): number;
  recordLeavingActiveTab(newIndex: number): void;
  popFocusHistory(eligible?: (tab: Tab) => boolean): number | undefined;
  repairSelections(): void;
  registerFile(path: string): string;
  replaceFile(reference: string, path: string): string;
};

export function setActiveTab(port: TabOperationsPort, index: number): void {
  if (!revealTab(port, index)) return;
  setActiveTabOp(port.tabs, index, (i) => port.recordLeavingActiveTab(i), (i) => {
    const previous = port.tabs[port.activeTab];
    const next = port.tabs[i];
    if (previous && next && hasSplit(port.tabs) && isCenterActionTab(previous) && isCenterActionTab(next)
      && centerPane(previous) !== centerPane(next)) port.secondaryTabLabel = previous.label;
    port.activeTab = i;
    port.repairSelections();
    return port.activeTab;
  }, () => port.tabs);
}

export function moveTab(port: TabOperationsPort, dir: -1 | 1): void {
  moveTabOp(port.tabs, port.activeTab, dir, (index) => setActiveTab(port, index));
}

export function setDock(port: TabOperationsPort, index: number, dock: 'left' | 'right' | null): void {
  const tab = port.tabs[index];
  if (!tab || !canDockTab(tab)) return;
  const sourcePane = centerPane(tab);
  const wasActive = index === port.activeTab;
  const wasSecondary = tab.label === port.secondaryTabLabel;
  const pane = focusedPane(port.tabs, port.activeTab);
  tab.pane = dock === null && pane === 'right' ? 'right' : undefined;
  port.activeTab = applyDock(port.tabs, port.activeTab, index, dock, (i) => port.recordLeavingActiveTab(i), () => port.tabs);
  if (dock !== null && wasActive && hasSplit(port.tabs)) {
    const replacement = recentLabel(port.tabs, port.focusHistory, (candidate) => isCenterActionTab(candidate) && centerPane(candidate) === sourcePane, tab.label);
    if (replacement) port.activeTab = port.findIndex(replacement);
  }
  if (dock !== null && wasSecondary) port.secondaryTabLabel = undefined;
  port.repairSelections();
  messageBus.emit('state', { type: 'dirty' });
}

export function moveTabToOtherPane(port: TabOperationsPort, index: number): void {
  const target = port.tabs[index];
  const active = port.tabs[port.activeTab];
  if (!target || !active) return;
  const result = moveToOtherPane(port.tabs, target.label, active.label, port.secondaryTabLabel, port.focusHistory);
  if (!result) return;
  if (target.label !== active.label) port.recordLeavingActiveTab(index);
  port.tabs = result.tabs;
  port.activeTab = port.findIndex(result.activeLabel);
  port.secondaryTabLabel = result.secondaryLabel;
  port.repairSelections();
  messageBus.emit('state', { type: 'dirty' });
}

export function reorderTab(port: TabOperationsPort, dir: -1 | 1): void {
  reorderTabOp(port.tabs, port.activeTab, dir, (tabs, activeTab) => { port.tabs = tabs; port.activeTab = activeTab; }, () => port.tabs);
}

export function reorderTabTo(port: TabOperationsPort, from: number, to: number): void {
  reorderTabToOp(port.tabs, port.activeTab, from, to, (tabs, activeTab) => { port.tabs = tabs; port.activeTab = activeTab; }, () => port.tabs);
}

export function reorderTabToSibling(
  port: TabOperationsPort, parentIdentity: string, sourceIdentity: string, destinationIdentity: string,
): void {
  const byIdentity = (identity: string) => port.tabs.find((tab) => tabIdentityOf(tab) === identity);
  const parent = byIdentity(parentIdentity);
  const source = byIdentity(sourceIdentity);
  const destination = byIdentity(destinationIdentity);
  if (!parent || !source || !destination) return;
  if (parent.runtime?.closing || source.runtime?.closing || destination.runtime?.closing) return;
  if (source === destination) return;
  if (parentTabOf(port.tabs, source) !== parent || parentTabOf(port.tabs, destination) !== parent) return;
  const result = computeReorderTo(port.tabs, port.tabs.indexOf(source), port.tabs.indexOf(destination));
  if (!result) return;
  const activeLabel = port.tabs[port.activeTab]?.label;
  port.tabs = result.tabs;
  port.activeTab = activeLabel === undefined ? -1 : port.findIndex(activeLabel);
  port.repairSelections();
  messageBus.emit('state', { type: 'dirty' });
}

function subtreeMembersOf(tabs: Tab[], target: Tab): Tab[] {
  const visited = new Set<Tab>([target]);
  const discovered = [target];
  for (let i = 0; i < discovered.length; i++) {
    const children = directChildrenOf(tabs, discovered[i]);
    for (const child of children) {
      if (visited.has(child)) continue;
      visited.add(child);
      discovered.push(child);
    }
  }
  return [target, ...tabs.filter((tab) => tab !== target && visited.has(tab))];
}

function nearestSurvivingAncestor(tabs: Tab[], displayed: Tab | undefined, memberSet: Set<Tab>): Tab | undefined {
  if (!displayed || !memberSet.has(displayed)) return undefined;
  const ancestors = ancestorsOf(tabs, displayed);
  return ancestors.find((ancestor) => !memberSet.has(ancestor));
}

export function closeTab(port: TabOperationsPort, index: number): Promise<void> | undefined {
  const closing = port.tabs[index];
  if (!closing) return;
  const members = subtreeMembersOf(port.tabs, closing);
  const memberSet = new Set(members);
  const memberLabels = new Set(members.map((member) => member.label));
  const closingPane = centerPane(closing);
  const wasActive = index === port.activeTab;
  const wasSecondary = closing.label === port.secondaryTabLabel;
  const activeDisplayed = port.tabs[port.activeTab];
  const activePane = activeDisplayed ? centerPane(activeDisplayed) : closingPane;
  const activeAncestor = nearestSurvivingAncestor(port.tabs, activeDisplayed, memberSet);
  const activeWasRemoved = activeDisplayed !== undefined && memberSet.has(activeDisplayed);
  const secondaryDisplayed = port.secondaryTabLabel === undefined
    ? undefined : port.tabs.find((tab) => tab.label === port.secondaryTabLabel);
  const secondaryAncestor = nearestSurvivingAncestor(port.tabs, secondaryDisplayed, memberSet);
  return closeTabOp(port.tabs, port.activeTab, index, port.managerServices, port.openFiles, (label) => {
    port.focusHistory = port.focusHistory.filter((entry) => entry !== label);
  }, () => port.popFocusHistory((tab) => isCenterActionTab(tab) && centerPane(tab) === closingPane && !memberLabels.has(tab.label)), (tabs, activeTab) => {
    port.tabs = tabs;
    port.activeTab = activeTab;
    const selected = tabs[activeTab];
    if (activeAncestor) {
      const survivor = selectSurvivor(tabs, activePane, [activeAncestor.label], port.focusHistory);
      if (survivor) port.activeTab = port.findIndex(survivor);
    } else if ((wasActive || activeWasRemoved) && hasSplit(tabs) && (!selected || centerPane(selected) !== activePane)) {
      const replacement = recentLabel(tabs, port.focusHistory, (tab) => isCenterActionTab(tab) && centerPane(tab) === activePane);
      if (replacement) port.activeTab = port.findIndex(replacement);
    }
    if (secondaryAncestor && secondaryDisplayed) {
      const survivor = selectSurvivor(tabs, centerPane(secondaryDisplayed), [secondaryAncestor.label], port.focusHistory);
      if (survivor) port.secondaryTabLabel = survivor;
      else if (wasSecondary) port.secondaryTabLabel = undefined;
    } else if (wasSecondary) port.secondaryTabLabel = undefined;
    port.repairSelections();
    return port.activeTab;
  }, () => port.tabs, members);
}

export function renameTab(port: TabOperationsPort, index: number, title: string): string | undefined {
  const refusal = renameTabOp(port.tabs, index, title, TAB_RENAME_MAX_LENGTH, (reference, path) => port.replaceFile(reference, path), (label, path) => port.managerServices.editorWatch.watch(label, path), (path) => port.managerServices.shellTranscript.isWriting(path), (oldPath, newPath) => retargetRemoteFile(port.managerServices, oldPath, newPath));
  const label = port.tabs[index]?.label;
  if (refusal && label) notify(port.managerServices, 'file-operation', label, refusal);
  return refusal;
}

export function insertTab(port: TabOperationsPort, tab: Tab): void {
  if (isCenterActionTab(tab)) tab.pane = focusedPane(port.tabs, port.activeTab) === 'right' ? 'right' : undefined;
  const activeLabel = port.tabs[port.activeTab]?.label;
  port.tabs = insertTabInGroup(port.tabs, tab);
  if (activeLabel !== undefined) port.activeTab = port.findIndex(activeLabel);
}

// A plugin tab's busy dot and page snapshot are host-owned. The capability asking for a change has
// already resolved the exact tab; these own the write and the broadcast that goes with it, so a
// caller cannot change one of these fields and forget to tell connected clients. `pageSnapshot` is
// server-only and never reaches a TabView, so it needs no broadcast.
export function setPluginBusy(tab: Tab, busy: boolean): void {
  if (!tab.plugin) return;
  tab.plugin.busy = busy;
  messageBus.emit('state', { type: 'dirty' });
}

export function setPageSnapshot(tab: Tab, text: string): void {
  tab.pageSnapshot = { text, capturedAt: Date.now() };
}
