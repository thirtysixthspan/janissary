import { positiveInteger } from '../positive-integer.js';
import type { Tab } from './types.js';

export type TabGroup = { id: number; name: string; color: string };

export function defaultGroupName(id: number): string {
  return id === 1 ? 'launch' : `group-${id}`;
}

export function tabGroupName(tab: Pick<Tab, 'group' | 'groupName'>): string {
  return tab.groupName ?? defaultGroupName(tab.group);
}

function parseGroupSelector(selector: string): string | number | undefined {
  return /^\d+$/u.test(selector) ? positiveInteger(selector) : selector;
}

export function isValidGroupSelector(selector: string): boolean {
  return selector.length > 0 && parseGroupSelector(selector) !== undefined;
}

function matchGroup(tabs: readonly Tab[], selector: string | number): TabGroup | undefined {
  const key = typeof selector === 'string' ? selector.toLocaleLowerCase() : selector;
  const existing = typeof key === 'string'
    ? tabs.find((tab) => tabGroupName(tab).toLocaleLowerCase() === key)
    : tabs.find((tab) => tab.group === key);
  return existing
    ? { id: existing.group, name: tabGroupName(existing), color: existing.groupColor }
    : undefined;
}

export function findExistingTabGroup(tabs: readonly Tab[], selector: string): TabGroup | undefined {
  const parsed = parseGroupSelector(selector);
  return parsed === undefined || parsed === '' ? undefined : matchGroup(tabs, parsed);
}

export function resolveTabGroup(
  tabs: readonly Tab[], selector: string | undefined, creator: Tab | undefined, fallbackColor: string,
): TabGroup {
  if (selector === undefined) {
    const id = creator?.group ?? 1;
    return {
      id,
      name: creator ? tabGroupName(creator) : defaultGroupName(id),
      color: creator?.groupColor ?? fallbackColor,
    };
  }

  const parsed = parseGroupSelector(selector);
  if (parsed === undefined) {
    throw new Error('group id must be a positive integer');
  }
  const existing = matchGroup(tabs, parsed);
  if (existing) return existing;

  let maximumId = 1;
  for (const tab of tabs) {
    if (Number.isSafeInteger(tab.group) && tab.group > maximumId) maximumId = tab.group;
  }
  const id = typeof parsed === 'number' ? parsed : maximumId + 1;
  return {
    id,
    name: typeof parsed === 'string' ? parsed : defaultGroupName(id),
    color: fallbackColor,
  };
}

export function inheritGroupName(tab: Tab, tabs: readonly Tab[]): void {
  const existing = tabs.find((candidate) => candidate.group === tab.group);
  if (existing) tab.groupName = tabGroupName(existing);
}

export function inheritGroupNames(tabs: Tab[]): void {
  const names = new Map<number, string>();
  for (const tab of tabs) {
    const known = names.get(tab.group);
    if (known !== undefined) {
      tab.groupName = known;
      continue;
    }
    const name = tabGroupName(tab);
    tab.groupName = name;
    names.set(tab.group, name);
  }
}
