import { describe, expect, it, vi } from 'vitest';
import { closeTab, insertTab, moveTab, moveTabToOtherPane, reorderTab, reorderTabTo, reorderTabToSibling, setActiveTab, setDock } from './operations.js';
import { MANAGER_TAB_RELEASE } from '../managers.js';
import type { TabOperationsPort } from './operations.js';
import type { CenterPane, Tab } from './types.js';
import { beginDwell, UNREAD_DWELL_MS } from './dwell.js';
import { repairSelections, recordLeavingActiveTab, popFocusHistory } from './selection-operations.js';
import { tabIdentityOf, tabRuntime } from './runtime.js';
import { messageBus } from '../bus.js';

function tab(label: string, pane?: CenterPane, dock?: 'left' | 'right'): Tab {
  return { label, pane, dock, view: 'agent', hasUnread: true } as unknown as Tab;
}

function centerPaneOf(tabs: Tab[], label: string): string {
  return tabs.find((candidate) => candidate.label === label)?.pane ?? 'left';
}

function nestedTab(label: string, incarnation: string, parentIncarnation?: string, pane?: CenterPane): Tab {
  const nested = tab(label, pane);
  tabRuntime(nested).incarnation = incarnation;
  nested.parentIncarnation = parentIncarnation;
  return nested;
}

function pluginTab(label: string, id: string): Tab {
  return {
    ...tab(label),
    view: 'plugin',
    plugin: { id, instanceKey: id, schemaVersion: 1, payload: {}, fileRefs: [], sourceLabel: 'janus' },
  };
}

// Every manager a closing tab is released from, each answering `closeTab`. Built from the exported
// list rather than restated, so a manager added to the release order is covered without editing this.
function managerServices() {
  const services: Record<string, unknown> = { closeTab: vi.fn() };
  for (const name of MANAGER_TAB_RELEASE) services[name] = { closeTab: vi.fn() };
  return {
    ...services,
    tab: { deleteBusy: vi.fn(), forgetPersisted: vi.fn() },
    // `database` is in the release list too, so it keeps its `closeTab` alongside `closeAll`.
    database: { ...(services.database as object), closeAll: vi.fn() },
  };
}

// A port that answers only what these operations ask of it, and records the two things they are
// allowed to decide on their own: which tab is active, and which is the split's other side.
function makePort(tabs: Tab[], activeTab = 0, secondaryTabLabel?: string) {
  const port = {
    tabs,
    activeTab,
    secondaryTabLabel,
    focusHistory: [] as string[],
    managerServices: managerServices() as never,
    openFiles: new Map<string, string>(),
    findIndex: (label: string) => port.tabs.findIndex((t) => t.label === label),
    recordLeavingActiveTab: vi.fn((index: number) => recordLeavingActiveTab(port, index)),
    popFocusHistory: vi.fn((eligible?: (tab: Tab) => boolean) => popFocusHistory(port, eligible)),
    repairSelections: vi.fn(() => repairSelections(port)),
    persist: vi.fn(),
    buildAgentState: vi.fn(),
    registerFile: vi.fn(() => 'ref'),
    replaceFile: vi.fn((_r: string, p: string) => p),
  } as unknown as TabOperationsPort;
  return port;
}

// A left/right pair, which is what makes `hasSplit` true and brings the cascades into play.
const split = () => [tab('left-1', 'left'), tab('right-1', 'right')];

describe('setDock', () => {
  it('does nothing for an index naming no tab', () => {
    const port = makePort([tab('a')]);
    setDock(port, 5, 'left');
    expect(port.tabs[0].dock).toBeUndefined();
    expect(port.repairSelections).not.toHaveBeenCalled();
  });

  it('docks a tab into a sidebar', () => {
    const port = makePort([tab('a'), tab('b')]);
    setDock(port, 1, 'right');
    expect(port.tabs[1].dock).toBe('right');
  });

  it('leaves the Hosts plugin in the center but still docks another plugin', () => {
    const port = makePort([tab('keeper'), pluginTab('hosts', 'hosts'), pluginTab('shell', 'shell')]);
    setDock(port, 1, 'left');
    expect(port.tabs[1].dock).toBeUndefined();
    expect(port.repairSelections).not.toHaveBeenCalled();

    setDock(port, 2, 'left');
    expect(port.tabs[2].dock).toBe('left');
  });

  // Undocking a tab while the right pane is showing it is not a move back to the left: the pane it
  // is being looked at in is where it stays, or the split would close under the user.
  it('leaves a tab in the right pane when it is undocked while that pane is focused', () => {
    const port = makePort(split(), 1, 'left-1');
    setDock(port, 1, null);
    expect(port.tabs[1].pane).toBe('right');
  });

  it('drops a docked tab back to the left pane while that pane is focused', () => {
    const port = makePort(split(), 0, 'right-1');
    setDock(port, 1, null);
    expect(port.tabs[1].pane).toBeUndefined();
  });

  // Docking the tab the user is looking at takes it out of the center, so focus has to land on
  // another tab in the pane it came from — otherwise the center goes empty behind the sidebar.
  it('moves focus to another tab in the same pane when the active tab is docked', () => {
    const tabs = [tab('left-1', 'left'), tab('left-2', 'left'), tab('right-1', 'right')];
    const port = makePort(tabs, 1);
    port.focusHistory = ['left-1'];

    setDock(port, 1, 'right');

    expect(port.activeTab).toBe(port.findIndex('left-1'));
  });

  it('leaves focus alone when the docked tab was not the active one', () => {
    const tabs = [tab('left-1', 'left'), tab('left-2', 'left')];
    const port = makePort(tabs, 0);
    port.focusHistory = ['left-2'];

    setDock(port, 1, 'right');

    expect(port.activeTab).toBe(0);
  });

  // Nothing left in the pane the tab came from to take focus, so there is no replacement to find —
  // focus stays where the dock put it rather than jumping to a tab the user did not ask for.
  it('leaves focus where the dock put it when the pane it came from is now empty', () => {
    const port = makePort(split(), 0, 'right-1');
    setDock(port, 0, 'right');
    expect(port.tabs).toHaveLength(2);
    expect(port.activeTab).toBeGreaterThanOrEqual(0);
  });

  it('skips a hidden tab when docking the active tab chooses its nearest center replacement', () => {
    const tabs = [tab('active'), tab('system'), tab('visible')];
    tabs[1].hidden = true;
    const port = makePort(tabs, 0);
    setDock(port, 0, 'left');
    expect(port.activeTab).toBe(2);
    expect(port.tabs[1].hidden).toBe(true);
    expect(port.tabs[1].dock).toBeUndefined();
  });

  // The split's other side just left the center too, so the pair is no longer a pair.
  it('clears the secondary when the secondary tab is docked', () => {
    const port = makePort(split(), 0, 'right-1');
    setDock(port, 1, 'left');
    expect(port.secondaryTabLabel).toBeUndefined();
  });

  // Undocking back to the center strip makes the tab the active one, so its badge waits out the
  // unread dwell rather than going with the undock.
  it('clears the unread mark of a tab that leaves the center once it has been dwelled on', () => {
    vi.useFakeTimers();
    try {
      const port = makePort(split(), 0, 'right-1');
      setDock(port, 1, null);
      expect(port.tabs[1].hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs[1].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('displayed nested member memory', () => {
  const family = () => {
    const root = nestedTab('root', 'root-incarnation');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation');
    const otherChild = nestedTab('other-child', 'other-child-incarnation', 'root-incarnation');
    const shell = nestedTab('shell', 'shell-incarnation');
    return { root, child, grandchild, otherChild, shell, tabs: [root, child, grandchild, otherChild, shell] };
  };

  it('records the displayed child identity and keeps it across a switch to another hierarchy', () => {
    const { root, child, tabs } = family();
    const port = makePort(tabs, 0);

    setActiveTab(port, 1);
    expect(root.runtime?.displayedDescendantIdentity).toBe(tabIdentityOf(child));

    setActiveTab(port, 4);
    expect(port.tabs[port.activeTab]?.label).toBe('shell');
    expect(root.runtime?.displayedDescendantIdentity).toBe(tabIdentityOf(child));
  });

  it('replaces the remembered member with a grandchild and clears it when the root itself is selected', () => {
    const { root, grandchild, otherChild, tabs } = family();
    const port = makePort(tabs, 0);

    setActiveTab(port, 2);
    expect(root.runtime?.displayedDescendantIdentity).toBe(tabIdentityOf(grandchild));

    setActiveTab(port, 3);
    expect(root.runtime?.displayedDescendantIdentity).toBe(tabIdentityOf(otherChild));

    setActiveTab(port, 0);
    expect(root.runtime?.displayedDescendantIdentity).toBeUndefined();
  });

  it('records the remembered member for both pane selections', () => {
    const rootLeft = nestedTab('root-left', 'root-left-incarnation', undefined, 'left');
    const childLeft = nestedTab('child-left', 'child-left-incarnation', 'root-left-incarnation', 'left');
    const rootRight = nestedTab('root-right', 'root-right-incarnation', undefined, 'right');
    const childRight = nestedTab('child-right', 'child-right-incarnation', 'root-right-incarnation', 'right');
    const port = makePort([rootLeft, childLeft, rootRight, childRight], 1, 'child-right');

    repairSelections(port);

    expect(rootLeft.runtime?.displayedDescendantIdentity).toBe(tabIdentityOf(childLeft));
    expect(rootRight.runtime?.displayedDescendantIdentity).toBe(tabIdentityOf(childRight));
  });

  it('clears the remembered member when the displayed descendant closes back to its ancestor', () => {
    const { root, tabs } = family();
    const port = makePort(tabs, 1);

    closeTab(port, 1);

    expect(port.tabs[port.activeTab]?.label).toBe('root');
    expect(root.runtime?.displayedDescendantIdentity).toBeUndefined();
  });
});

describe('moveTabToOtherPane', () => {
  it('does nothing for an index naming no tab, or with no active tab', () => {
    const port = makePort(split());
    const before = [...port.tabs];

    moveTabToOtherPane(port, 9);
    const noActive = makePort(split());
    noActive.activeTab = 9;
    moveTabToOtherPane(noActive, 0);

    expect(port.tabs).toEqual(before);
    expect(noActive.tabs).toEqual(before);
  });

  // A lone tab has no other pane to move to, so the operation answers nothing rather than inventing
  // a split to put it in.
  it('does nothing when there is no pane to move to', () => {
    const port = makePort([tab('only')]);
    moveTabToOtherPane(port, 0);
    expect(port.tabs[0].pane).toBeUndefined();
    expect(port.repairSelections).not.toHaveBeenCalled();
  });

  it('moves the target into the other pane and puts a tab in the one it left', () => {
    const port = makePort([tab('left-1', 'left'), tab('left-2', 'left'), tab('right-1', 'right')], 0, 'right-1');
    moveTabToOtherPane(port, 0);
    expect(port.tabs[0].pane).toBe('right');
    expect(port.tabs[1].pane).toBe('left');
    expect(port.activeTab).toBe(port.findIndex('left-1'));
    expect(port.secondaryTabLabel).toBe('left-2');
  });

  it('moves the whole branch through the split route and keeps a displayed descendant active', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'left');
    const other = nestedTab('other', 'other-incarnation', undefined, 'left');
    const port = makePort([root, child, other], 1);
    moveTabToOtherPane(port, 0);
    expect(port.tabs.find((candidate) => candidate.label === 'root')?.pane).toBe('right');
    expect(port.tabs[port.activeTab]?.label).toBe('child');
    expect(centerPaneOf(port.tabs, 'child')).toBe('right');
    expect(port.secondaryTabLabel).toBe('other');
  });

  it('refuses a split for a lone hierarchy through the split route', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'left');
    const port = makePort([root, child], 0);
    moveTabToOtherPane(port, 1);
    expect(port.tabs.every((candidate) => candidate.pane === undefined || candidate.pane === 'left')).toBe(true);
    expect(port.tabs[port.activeTab]?.label).toBe('root');
    expect(port.repairSelections).not.toHaveBeenCalled();
  });
});

describe('moveTab', () => {
  const hierarchy = () => {
    const rootA = nestedTab('root-a', 'root-a-incarnation');
    const childA = nestedTab('child-a', 'child-a-incarnation', 'root-a-incarnation');
    const rootB = nestedTab('root-b', 'root-b-incarnation');
    const childB = nestedTab('child-b', 'child-b-incarnation', 'root-b-incarnation');
    return [rootA, childA, rootB, childB];
  };

  it('lands on the next root body when cycling forward from a displayed descendant', () => {
    const port = makePort(hierarchy(), 1);
    moveTab(port, 1);
    expect(port.tabs[port.activeTab]?.label).toBe('root-b');
  });

  it('wraps to the last root when cycling backward from the first root', () => {
    const port = makePort(hierarchy(), 0);
    moveTab(port, -1);
    expect(port.tabs[port.activeTab]?.label).toBe('root-b');
  });

  it('cycles a displayed descendant in a sole-hierarchy list to its own root body', () => {
    const forward = makePort(hierarchy().slice(0, 2), 1);
    moveTab(forward, 1);
    expect(forward.tabs[forward.activeTab]?.label).toBe('root-a');

    const backward = makePort(hierarchy().slice(0, 2), 1);
    moveTab(backward, -1);
    expect(backward.tabs[backward.activeTab]?.label).toBe('root-a');
  });

  it('steps from a docked active tab with no root among the candidates to the next root in the direction', () => {
    const docked = tab('docked', undefined, 'left');
    const port = makePort([docked, ...hierarchy()], 0);
    moveTab(port, 1);
    expect(port.tabs[port.activeTab]?.label).toBe('root-a');
  });

  it('does nothing when the list has no center-action roots', () => {
    const docked = tab('docked', undefined, 'left');
    const hidden = { ...tab('hidden'), hidden: true } as Tab;
    const port = makePort([docked, hidden], 0);
    moveTab(port, 1);
    expect(port.activeTab).toBe(0);
  });
});

describe('closeTab', () => {
  it('does nothing for an index naming no tab', () => {
    const port = makePort(split());
    closeTab(port, 9);
    expect(port.tabs).toHaveLength(2);
  });

  // Closing the active side of a split can leave focus on a tab in the *other* pane while the pane
  // the closed tab was in still has a tab of its own. That is the state a user does not expect: they
  // closed something on the right and are now looking at the left with the right still split open, so
  // focus is handed back into the pane that lost the tab.
  it('hands focus back into the pane the closed tab was in when the split survives', () => {
    const tabs = [tab('right-1', 'right'), tab('left-1', 'left'), tab('right-2', 'right')];
    const port = makePort(tabs, 0, 'left-1');
    port.focusHistory = ['right-2'];

    closeTab(port, 0);

    expect(port.tabs.map((t) => t.label)).toEqual(['left-1', 'right-2']);
    expect(port.activeTab).toBe(port.findIndex('right-2'));
  });

  // With no right-pane tab in the focus history, the replacement falls back to the only right-pane tab
  // still open rather than leaving focus on the other side of a split the user is looking across.
  it('falls back to the surviving tab in the pane the closed one was in', () => {
    const tabs = [tab('right-1', 'right'), tab('left-1', 'left'), tab('right-2', 'right')];
    const port = makePort(tabs, 0, 'left-1');
    port.focusHistory = ['left-1'];

    closeTab(port, 0);

    expect(port.tabs.map((t) => t.label)).toEqual(['left-1', 'right-2']);
    expect(port.activeTab).toBe(port.findIndex('right-2'));
  });

  // The pane that emptied outright is not a split any more, so nothing is refilled: the center is
  // simply the tabs that are left, and focus goes to the first of them.
  it('does not refill a pane that emptied, because there is no split left to refill', () => {
    const tabs = [tab('left-1', 'left'), tab('left-2', 'left'), tab('right-1', 'right')];
    const port = makePort(tabs, 2, 'left-1');
    port.focusHistory = ['left-1'];

    closeTab(port, 2);

    expect(port.tabs.map((t) => t.label)).toEqual(['left-1', 'left-2']);
    expect(port.tabs.some((t) => t.pane === 'right')).toBe(false);
  });

  // Note on the branch this cannot cover: the "no replacement" side of the close cascade is
  // unreachable. It is guarded on the split having survived, which means a right-pane tab is still
  // open, and that tab is exactly what `recentLabel` falls back to — so a replacement always exists
  // whenever the guard lets the cascade run at all.

  it('clears the secondary when the secondary tab is closed', () => {
    const port = makePort(split(), 0, 'right-1');
    closeTab(port, 1);
    expect(port.secondaryTabLabel).toBeUndefined();
  });

  it('drops the closed tab from the focus history', () => {
    const port = makePort(split(), 0, 'right-1');
    port.focusHistory = ['left-1', 'right-1'];
    closeTab(port, 1);
    expect(port.focusHistory).toEqual(['left-1']);
  });

  it('closes a visible child subtree, leaves an unrelated sibling open, and renumbers survivors', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'left');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'left');
    const sibling = nestedTab('sibling', 'sibling-incarnation', undefined, 'left');
    root.number = 10;
    child.number = 11;
    grandchild.number = 12;
    sibling.number = 13;
    const port = makePort([root, child, grandchild, sibling], 0);
    port.focusHistory = ['root', 'child', 'grandchild', 'sibling'];

    closeTab(port, 1);

    expect(port.tabs.map((t) => t.label)).toEqual(['root', 'sibling']);
    expect(port.tabs.map((t) => t.number)).toEqual([1, 2]);
    expect(port.focusHistory).toEqual(['root', 'sibling']);
    expect(port.managerServices.shell.closeTab).toHaveBeenCalledWith('child');
    expect(port.managerServices.shell.closeTab).toHaveBeenCalledWith('grandchild');
    expect(port.managerServices.shell.closeTab).not.toHaveBeenCalledWith('sibling');
    expect(port.managerServices.shell.closeTab).not.toHaveBeenCalledWith('root');
  });

  it('closes an ancestor subtree and preserves the relative order of surviving siblings', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const first = nestedTab('first', 'first-incarnation', undefined, 'left');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'left');
    const second = nestedTab('second', 'second-incarnation', undefined, 'left');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'left');
    const port = makePort([root, first, child, second, grandchild], 3);

    closeTab(port, 0);

    expect(port.tabs.map((t) => t.label)).toEqual(['first', 'second']);
    expect(port.tabs.map((t) => t.number)).toEqual([1, 2]);
    expect(port.tabs[port.activeTab]?.label).toBe('second');
  });

  it('replaces a displayed descendant in the active pane with its nearest surviving ancestor', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'left');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'left');
    const other = nestedTab('other', 'other-incarnation', undefined, 'left');
    const port = makePort([root, child, grandchild, other], 2);
    port.focusHistory = ['other'];

    closeTab(port, 1);

    expect(port.tabs.map((t) => t.label)).toEqual(['root', 'other']);
    expect(port.tabs[port.activeTab]?.label).toBe('root');
  });

  it('replaces a displayed descendant in the secondary pane with its ancestor in that pane', () => {
    const left = nestedTab('left-active', 'left-incarnation', undefined, 'left');
    const root = nestedTab('root', 'root-incarnation', undefined, 'right');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'right');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'right');
    const leftOther = nestedTab('left-other', 'left-other-incarnation', undefined, 'left');
    const port = makePort([left, root, child, grandchild, leftOther], 0, 'grandchild');

    closeTab(port, 2);

    expect(port.tabs.map((t) => t.label)).toEqual(['left-active', 'root', 'left-other']);
    expect(port.tabs[port.activeTab]?.label).toBe('left-active');
    expect(port.secondaryTabLabel).toBe('root');
  });

  it('falls back within the secondary pane when the surviving ancestor sits in the other pane', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const otherRight = nestedTab('other-right', 'other-right-incarnation', undefined, 'right');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'right');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'right');
    const port = makePort([root, otherRight, child, grandchild], 0, 'grandchild');

    closeTab(port, 2);

    expect(port.tabs.map((t) => t.label)).toEqual(['root', 'other-right']);
    expect(port.tabs[port.activeTab]?.label).toBe('root');
    expect(port.secondaryTabLabel).toBe('other-right');
  });

  it('uses the existing outside-subtree fallback when a root with a displayed descendant closes', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'left');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'right');
    const unrelatedLeft = nestedTab('unrelated-left', 'unrelated-left-incarnation', undefined, 'left');
    const unrelatedRight = nestedTab('unrelated-right', 'unrelated-right-incarnation', undefined, 'right');
    const port = makePort([root, child, grandchild, unrelatedLeft, unrelatedRight], 2, 'unrelated-left');

    closeTab(port, 0);

    expect(port.tabs.map((t) => t.label)).toEqual(['unrelated-left', 'unrelated-right']);
    expect(port.tabs[port.activeTab]?.label).toBe('unrelated-right');
    expect(port.secondaryTabLabel).toBe('unrelated-left');
  });

  it('collapses the split when the close empties a pane', () => {
    const left = nestedTab('left-survivor', 'left-incarnation', undefined, 'left');
    const root = nestedTab('root', 'root-incarnation', undefined, 'right');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'right');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'right');
    const port = makePort([left, root, child, grandchild], 0, 'grandchild');

    closeTab(port, 1);

    expect(port.tabs.map((t) => t.label)).toEqual(['left-survivor']);
    expect(port.tabs.some((t) => t.pane === 'right')).toBe(false);
    expect(port.secondaryTabLabel).toBeUndefined();
  });

  it('defers the badge of the nearest surviving ancestor a close promotes to active', () => {
    vi.useFakeTimers();
    try {
      const root = nestedTab('root', 'root-incarnation');
      const child = nestedTab('child', 'child-incarnation', 'root-incarnation');
      const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation');
      const port = makePort([root, child, grandchild], 2);

      closeTab(port, 1);

      expect(port.tabs[port.activeTab]?.label).toBe('root');
      expect(port.tabs[port.activeTab]?.hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs[port.activeTab]?.hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('removes an already-claimed member without releasing it again', () => {
    const root = nestedTab('root', 'root-incarnation', undefined, 'left');
    const child = nestedTab('child', 'child-incarnation', 'root-incarnation', 'left');
    const grandchild = nestedTab('grandchild', 'grandchild-incarnation', 'child-incarnation', 'left');
    tabRuntime(grandchild).closing = true;
    const sibling = nestedTab('sibling', 'sibling-incarnation', undefined, 'left');
    const port = makePort([root, child, grandchild, sibling], 0);

    closeTab(port, 1);

    expect(port.tabs.map((t) => t.label)).toEqual(['root', 'sibling']);
    expect(port.managerServices.shell.closeTab).toHaveBeenCalledWith('child');
    expect(port.managerServices.shell.closeTab).not.toHaveBeenCalledWith('grandchild');
  });
});

describe('insertTab', () => {
  it('puts a new tab in the focused pane', () => {
    const port = makePort(split(), 1, 'left-1');
    insertTab(port, tab('new'));
    expect(port.tabs.at(-1)?.pane).toBe('right');
  });

  it('leaves a new tab undocked while the left pane is focused', () => {
    const port = makePort(split(), 0, 'right-1');
    insertTab(port, tab('new'));
    expect(port.tabs.at(-1)?.pane).toBeUndefined();
  });

  it('leaves a docked tab docked, wherever it is focused', () => {
    const port = makePort(split(), 0, 'right-1');
    const report = { label: 'security', view: 'monitor' } as unknown as Tab;
    insertTab(port, report);
    expect(port.tabs.at(-1)?.pane).toBeUndefined();
  });

  // A reporting tab reports and never takes commands, so it is not a center action tab and takes no
  // pane: it sits outside the split whatever the center is showing.
  it('gives a reporting tab no pane even when the right pane is focused', () => {
    const port = makePort(split(), 1, 'left-1');
    const report = { label: 'quality', view: 'monitor' } as unknown as Tab;
    insertTab(port, report);
    expect(port.tabs.at(-1)?.pane).toBeUndefined();
  });

  // A tab joining an earlier group lands mid-strip and pushes every later tab one index right, so the
  // active index has to follow the tab it named or the view slides onto its left neighbour.
  it('keeps the active tab when a tab joins an earlier group', () => {
    const port = makePort([{ ...tab('a'), group: 1 }, { ...tab('b'), group: 2 }], 1);
    insertTab(port, { ...tab('a2'), group: 1 });
    expect(port.tabs.map((t) => t.label)).toEqual(['a', 'a2', 'b']);
    expect(port.tabs[port.activeTab]?.label).toBe('b');
  });

  it('keeps the active tab when a tab joins the active tab\'s own group', () => {
    const port = makePort([{ ...tab('a'), group: 1 }, { ...tab('b'), group: 2 }], 1);
    insertTab(port, { ...tab('b2'), group: 2 });
    expect(port.tabs.map((t) => t.label)).toEqual(['a', 'b', 'b2']);
    expect(port.tabs[port.activeTab]?.label).toBe('b');
  });
});

// Each of these three operations re-selects a tab and wires its own call into the dwell, so the badge
// has to survive the operation itself and go only once the interval is up. The two reorders carry the
// *same* tab along to its new index rather than changing which one is selected, so what they prove is
// that the dwell is re-armed for it; the close promotes a different tab outright. Read back through
// `port.tabs` because `removeTabAt` maps every survivor into a fresh object.
describe('operations that reselect a tab and the unread dwell', () => {
  const strip = () => [tab('a'), tab('b'), tab('c')];

  it('defers the badge of the tab a reorder carries to its new index', () => {
    vi.useFakeTimers();
    try {
      const port = makePort(strip());
      reorderTab(port, 1);
      expect(port.tabs[port.activeTab].label).toBe('a');

      expect(port.tabs[port.activeTab].hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs[port.activeTab].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('defers the badge of the tab a reorder-to carries to its new index', () => {
    vi.useFakeTimers();
    try {
      const port = makePort(strip());
      reorderTabTo(port, 0, 2);
      expect(port.tabs[port.activeTab].label).toBe('a');

      expect(port.tabs[port.activeTab].hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs[port.activeTab].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('defers the badge of the tab a close promotes to active', () => {
    vi.useFakeTimers();
    try {
      const port = makePort(strip());
      closeTab(port, 0);
      expect(port.tabs.map((t) => t.label)).toEqual(['b', 'c']);
      expect(port.tabs[port.activeTab].label).toBe('b');

      expect(port.tabs[port.activeTab].hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs[port.activeTab].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

// The dwell has one candidate, and every new dwell replaces the pending one, so each operation has to
// name the tab it actually leaves active — not the tab it was asked about, when the two differ.
describe('the unread dwell follows the tab an operation leaves active', () => {
  // Dragging a docked tab leaves the active tab where it was, so the active tab's dwell must survive
  // the drag and the docked tab — never visited — must keep its badge.
  it('keeps the active tab\'s dwell when a docked tab is reordered', () => {
    vi.useFakeTimers();
    try {
      const port = makePort([tab('a'), tab('b'), tab('c'), tab('d', undefined, 'right')]);
      beginDwell(() => port.tabs, 'a');
      reorderTabTo(port, 3, 2);
      expect(port.tabs[port.activeTab].label).toBe('a');
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs.find((t) => t.label === 'a')?.hasUnread).toBe(false);
      expect(port.tabs.find((t) => t.label === 'd')?.hasUnread).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  // Selecting a monitor tab on a split strip hands the active slot to the first left-pane tab, so that
  // tab is the one the user is on and the one whose badge the dwell takes off.
  it('dwells the tab a selection repair makes active, not the one that was clicked', () => {
    vi.useFakeTimers();
    try {
      const watch = { label: 'watch', view: 'monitor', hasUnread: false } as unknown as Tab;
      const port = makePort([tab('left-1', 'left'), tab('right-1', 'right'), watch], 1, 'left-1');
      port.repairSelections = () => repairSelections(port);
      setActiveTab(port, 2);
      expect(port.tabs[port.activeTab].label).toBe('left-1');
      expect(port.tabs[0].hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs[0].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('reorderTabToSibling', () => {
  const family = () => {
    const parent = nestedTab('parent', 'parent-incarnation');
    const first = nestedTab('first', 'first-incarnation', 'parent-incarnation');
    const second = nestedTab('second', 'second-incarnation', 'parent-incarnation');
    const third = nestedTab('third', 'third-incarnation', 'parent-incarnation');
    const unrelated = nestedTab('unrelated', 'unrelated-incarnation');
    return { parent, first, second, third, unrelated, tabs: [parent, first, second, third, unrelated] };
  };
  const labelsOf = (port: TabOperationsPort) => port.tabs.map((entry) => entry.label);
  const expectRefused = (port: TabOperationsPort, parentIdentity: string, sourceIdentity: string, destinationIdentity: string) => {
    const before = labelsOf(port);
    const dirty = vi.fn();
    const subscription = messageBus.on('state', 'dirty', dirty);
    reorderTabToSibling(port, parentIdentity, sourceIdentity, destinationIdentity);
    subscription.unsubscribe();
    expect(labelsOf(port)).toEqual(before);
    expect(port.repairSelections).not.toHaveBeenCalled();
    expect(dirty).not.toHaveBeenCalled();
  };

  it('moves a child forward into the destination sibling’s prior position', () => {
    const { parent, first, third, tabs } = family();
    const port = makePort(tabs);
    reorderTabToSibling(port, tabIdentityOf(parent), tabIdentityOf(first), tabIdentityOf(third));
    expect(labelsOf(port)).toEqual(['parent', 'second', 'third', 'first', 'unrelated']);
  });

  it('moves a child backward into the destination sibling’s prior position', () => {
    const { parent, first, third, tabs } = family();
    const port = makePort(tabs);
    reorderTabToSibling(port, tabIdentityOf(parent), tabIdentityOf(third), tabIdentityOf(first));
    expect(labelsOf(port)).toEqual(['parent', 'third', 'first', 'second', 'unrelated']);
  });

  it('retains the active tab when an inactive child moves and starts no dwell for the moved child', () => {
    vi.useFakeTimers();
    try {
      const { parent, first, third, tabs } = family();
      const port = makePort(tabs, 4);
      reorderTabToSibling(port, tabIdentityOf(parent), tabIdentityOf(first), tabIdentityOf(third));
      expect(port.tabs[port.activeTab]?.label).toBe('unrelated');
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(port.tabs.find((entry) => entry.label === 'first')?.hasUnread).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('retains the active tab when the active child itself moves', () => {
    const { parent, first, second, tabs } = family();
    const port = makePort(tabs, 2);
    reorderTabToSibling(port, tabIdentityOf(parent), tabIdentityOf(second), tabIdentityOf(first));
    expect(labelsOf(port)).toEqual(['parent', 'second', 'first', 'third', 'unrelated']);
    expect(port.tabs[port.activeTab]?.label).toBe('second');
  });

  it('refuses an unknown parent identity without moving, repairing, or emitting', () => {
    const { first, second, tabs } = family();
    const port = makePort(tabs);
    const stale = nestedTab('stale-parent', 'stale-parent-incarnation');
    expectRefused(port, tabIdentityOf(stale), tabIdentityOf(first), tabIdentityOf(second));
  });

  it('refuses an unknown source identity without moving, repairing, or emitting', () => {
    const { parent, second, tabs } = family();
    const port = makePort(tabs);
    const stale = nestedTab('stale-source', 'stale-source-incarnation', 'parent-incarnation');
    expectRefused(port, tabIdentityOf(parent), tabIdentityOf(stale), tabIdentityOf(second));
  });

  it('refuses an unknown destination identity without moving, repairing, or emitting', () => {
    const { parent, first, tabs } = family();
    const port = makePort(tabs);
    const stale = nestedTab('stale-destination', 'stale-destination-incarnation', 'parent-incarnation');
    expectRefused(port, tabIdentityOf(parent), tabIdentityOf(first), tabIdentityOf(stale));
  });

  it('refuses a label played as an identity', () => {
    const { parent, first, second, tabs } = family();
    const port = makePort(tabs);
    expectRefused(port, parent.label, first.label, second.label);
  });

  it('refuses a destination that belongs to another parent', () => {
    const { parent, first, tabs } = family();
    const otherParent = nestedTab('other-parent', 'other-parent-incarnation');
    const otherChild = nestedTab('other-child', 'other-child-incarnation', 'other-parent-incarnation');
    const port = makePort([...tabs, otherParent, otherChild]);
    expectRefused(port, tabIdentityOf(parent), tabIdentityOf(first), tabIdentityOf(otherChild));
  });

  it('refuses a source equal to the destination', () => {
    const { parent, second, tabs } = family();
    const port = makePort(tabs);
    expectRefused(port, tabIdentityOf(parent), tabIdentityOf(second), tabIdentityOf(second));
  });

  it('refuses a named tab that is closing', () => {
    const { parent, first, second, tabs } = family();
    tabRuntime(first).closing = true;
    const port = makePort(tabs);
    expectRefused(port, tabIdentityOf(parent), tabIdentityOf(first), tabIdentityOf(second));
  });
});
