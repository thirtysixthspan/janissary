import type { TabView } from '@shared/protocol';

export function busyWithDescendants(tab: TabView, tabs: readonly TabView[]): boolean {
  if (tab.busy) return true;
  if (tab.tabIdentity === undefined) return false;
  const visited = new Set<string>([tab.tabIdentity]);
  const pending = [tab.tabIdentity];
  for (let identity = pending.pop(); identity !== undefined; identity = pending.pop()) {
    for (const candidate of tabs) {
      if (candidate.parentIdentity !== identity) continue;
      if (candidate.busy) return true;
      if (candidate.tabIdentity === undefined || visited.has(candidate.tabIdentity)) continue;
      visited.add(candidate.tabIdentity);
      pending.push(candidate.tabIdentity);
    }
  }
  return false;
}
