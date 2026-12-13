import type { Tab } from './types.js';
import { tabIncarnation } from './runtime.js';

export function parentTabOf(tabs: Tab[], tab: Tab): Tab | undefined {
  if (tab.parentIncarnation === undefined) return undefined;
  return tabs.find((candidate) => tabIncarnation(candidate) === tab.parentIncarnation);
}

export function directChildrenOf(tabs: Tab[], parent: Tab): Tab[] {
  const parentIncarnation = tabIncarnation(parent);
  return tabs.filter((tab) => tab.parentIncarnation === parentIncarnation);
}

export function ancestorsOf(tabs: Tab[], tab: Tab): Tab[] {
  const ancestors: Tab[] = [];
  const seen = new Set<Tab>([tab]);
  let current = tab;
  for (;;) {
    const parent = parentTabOf(tabs, current);
    if (parent === undefined || seen.has(parent)) return ancestors;
    ancestors.push(parent);
    seen.add(parent);
    current = parent;
  }
}

export function rootTabOf(tabs: Tab[], tab: Tab): Tab {
  return ancestorsOf(tabs, tab).at(-1) ?? tab;
}

function resolveCandidate(tabs: Tab[], candidate: Tab | string | undefined): Tab | undefined {
  if (candidate === undefined) return undefined;
  const incarnation = typeof candidate === 'string' ? candidate : tabIncarnation(candidate);
  return tabs.find((tab) => tabIncarnation(tab) === incarnation);
}

function sameTab(first: Tab, second: Tab): boolean {
  if (first === second) return true;
  const incarnation = first.runtime?.incarnation;
  return incarnation !== undefined && incarnation === second.runtime?.incarnation;
}

export function validateParentCandidate(
  tabs: Tab[],
  ...args: [candidate: Tab | string | undefined] | [child: Tab, candidate: Tab | string | undefined]
): boolean {
  const child: Tab | undefined = args.length === 2 ? args[0] : undefined;
  const candidate: Tab | string | undefined = args.length === 2 ? args[1] : args[0];
  const candidateTab = resolveCandidate(tabs, candidate);
  if (candidateTab === undefined) return false;
  if (candidateTab.runtime?.closing === true) return false;
  if (child !== undefined) {
    if (sameTab(candidateTab, child)) return false;
    if (ancestorsOf(tabs, candidateTab).some((ancestor) => sameTab(ancestor, child))) return false;
  }
  return true;
}
