import type { TabView } from '@shared/protocol';
import { busyWithDescendants } from '../shared/tab/hierarchy-busy';
import { tabFullName } from '../shared/tab/tab-name';

export type NestedStripEntry = {
  label: string;
  tabIdentity?: string;
  parentIdentity?: string;
  displayName: string;
  fullName: string;
  busy: boolean;
  hasUnread: boolean;
  groupColor: string;
  dotColor: string;
};

export type NestedStripEntries = {
  parent?: NestedStripEntry;
  siblings: NestedStripEntry[];
  children: NestedStripEntry[];
};

export type NestedStripEntryView = NestedStripEntry & { visibleName: string };

export type NestedStripEntriesView = {
  parent?: NestedStripEntryView;
  siblings: NestedStripEntryView[];
  children: NestedStripEntryView[];
};

function toEntry(tab: TabView, prefix: string, stripTabs: readonly TabView[]): NestedStripEntry {
  const displayName = tabFullName(tab);
  return {
    label: tab.label,
    tabIdentity: tab.tabIdentity,
    parentIdentity: tab.parentIdentity,
    displayName,
    fullName: `${prefix}${displayName}`,
    busy: busyWithDescendants(tab, stripTabs),
    hasUnread: tab.hasUnread,
    groupColor: tab.groupColor,
    dotColor: tab.dotColor,
  };
}

function isEligible(tab: TabView, displayedLabel: string): boolean {
  return !tab.hidden && !tab.dock && tab.label !== displayedLabel;
}

export function nestedStripEntries(tabs: TabView[], displayedLabel: string): NestedStripEntries {
  const displayed = tabs.find((tab) => tab.label === displayedLabel);
  if (!displayed) return { siblings: [], children: [] };
  const stripTabs = tabs.filter((tab) => !tab.hidden && !tab.dock);
  const parent = displayed.parentIdentity === undefined
    ? undefined
    : tabs.find((tab) => isEligible(tab, displayedLabel) && tab.tabIdentity === displayed.parentIdentity);
  const siblings = displayed.parentIdentity === undefined
    ? []
    : tabs
      .filter((tab) => isEligible(tab, displayedLabel) && tab.parentIdentity === displayed.parentIdentity)
      .map((tab) => toEntry(tab, 'sibling:', stripTabs));
  const children = displayed.tabIdentity === undefined
    ? []
    : tabs
      .filter((tab) => isEligible(tab, displayedLabel) && tab.parentIdentity === displayed.tabIdentity)
      .map((tab) => toEntry(tab, 'child:', stripTabs));
  return { parent: parent ? toEntry(parent, 'parent:', stripTabs) : undefined, siblings, children };
}
