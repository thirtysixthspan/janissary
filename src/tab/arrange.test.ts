import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { messageBus } from '../bus.js';
import { makeTab } from './index.js';
import { moveToOtherPane } from './split.js';
import { TabManager } from './manager.js';
import { tabIdentityOf, tabRuntime } from './runtime.js';
import type { Tab } from './types.js';

const managers: TabManager[] = [];

afterEach(() => {
  for (const manager of managers) manager.dispose();
  managers.length = 0;
});

function tab(label: string, group = 1, fields: Partial<Tab> = {}): Tab {
  return { ...makeTab(label, '#123456', 1, [], [], undefined, group, `#${String(group).padStart(6, '0')}`), ...fields };
}

function nested(
  label: string, incarnation: string, parentIncarnation?: string, group = 1, fields: Partial<Tab> = {},
): Tab {
  const created = tab(label, group, fields);
  tabRuntime(created).incarnation = incarnation;
  if (parentIncarnation !== undefined) created.parentIncarnation = parentIncarnation;
  return created;
}

function setup(tabs: Tab[] = [tab('janus')], activeLabel = tabs[0]?.label ?? ''): TabManager {
  const services = {} as Managers;
  const manager = new TabManager(services, '/repo');
  services.tab = manager;
  manager.tabs = tabs;
  for (const [index, entry] of manager.tabs.entries()) entry.number = index + 1;
  manager.activeTab = manager.tabs.findIndex((entry) => entry.label === activeLabel);
  managers.push(manager);
  return manager;
}

function arrangeWithDirty(manager: TabManager, label: string, change: Parameters<TabManager['arrangeTab']>[1]) {
  const dirty = vi.fn();
  const subscription = messageBus.on('state', 'dirty', dirty);
  const result = manager.arrangeTab(label, change);
  subscription.unsubscribe();
  return { dirty, result };
}

describe('TabManager.arrangeTab move', () => {
  it('moves a center tab to each place in its group without crossing group or pane boundaries', () => {
    const root = tab('root');
    const second = tab('second');
    const otherGroup = tab('other', 2);
    const right = tab('right', 1, { pane: 'right' });
    const manager = setup([root, second, otherGroup, right]);

    expect(manager.arrangeTab('second', { kind: 'move', position: 1 })).toBe(true);
    expect(manager.tabs.map((entry) => entry.label)).toEqual(['second', 'root', 'other', 'right']);
    expect(manager.arrangeTab('second', { kind: 'move', position: 99 })).toBe(true);
    expect(manager.tabs.map((entry) => entry.label)).toEqual(['root', 'second', 'other', 'right']);
    expect(manager.activeTab).toBe(manager.findIndex('root'));
  });

  it('reorders docked tabs across groups, hidden system tabs in their group, and monitor tabs', () => {
    const sidebarA = tab('files', 1, { view: 'files', dock: 'left' });
    const sidebarB = tab('notifications', 2, { view: 'notifications', dock: 'left' });
    const sidebarC = tab('plugin', 3, { view: 'plugin', dock: 'left' });
    const manager = setup([tab('janus'), sidebarA, sidebarB, sidebarC]);
    manager.arrangeTab('plugin', { kind: 'move', position: 1 });
    expect(manager.tabs.map((entry) => entry.label)).toEqual(['janus', 'plugin', 'files', 'notifications']);

    const hidden = tab('system', 1, { hidden: true, systemShell: true });
    const visible = tab('visible', 1);
    const hiddenManager = setup([hidden, visible]);
    hiddenManager.arrangeTab('system', { kind: 'move', position: 2 });
    expect(hiddenManager.tabs.map((entry) => entry.label)).toEqual(['visible', 'system']);
    expect(hiddenManager.byLabel('system')?.hidden).toBe(true);

    const monitor = tab('monitor', 0, { view: 'monitor' });
    const report = tab('report', 0, { view: 'monitor' });
    const monitorManager = setup([tab('janus'), monitor, report]);
    monitorManager.arrangeTab('report', { kind: 'move', position: 1 });
    expect(monitorManager.tabs.map((entry) => entry.label)).toEqual(['janus', 'report', 'monitor']);
  });

  it('moves a named child among its direct siblings without moving its parent or unrelated roots', () => {
    const manager = setup([
      nested('parent', 'parent-incarnation'),
      nested('child-one', 'child-one-incarnation', 'parent-incarnation'),
      nested('child-two', 'child-two-incarnation', 'parent-incarnation'),
      nested('child-three', 'child-three-incarnation', 'parent-incarnation'),
      nested('other-root', 'other-root-incarnation'),
    ], 'other-root');
    const siblingLabels = () => manager.tabs
      .filter((entry) => entry.parentIncarnation === 'parent-incarnation')
      .map((entry) => entry.label);
    const rootLabels = () => manager.tabs
      .filter((entry) => entry.parentIncarnation === undefined)
      .map((entry) => entry.label);

    expect(manager.arrangeTab('child-three', { kind: 'move', position: 1 })).toBe(true);
    expect(siblingLabels()).toEqual(['child-three', 'child-one', 'child-two']);
    expect(manager.tabs[manager.activeTab]?.label).toBe('other-root');

    expect(manager.arrangeTab('child-three', { kind: 'move', position: 2 })).toBe(true);
    expect(siblingLabels()).toEqual(['child-one', 'child-three', 'child-two']);

    expect(manager.arrangeTab('child-one', { kind: 'move', position: 99 })).toBe(true);
    expect(siblingLabels()).toEqual(['child-three', 'child-two', 'child-one']);
    expect(rootLabels()).toEqual(['parent', 'other-root']);

    const { dirty, result } = arrangeWithDirty(manager, 'child-one', { kind: 'move', position: 3 });
    expect(result).toBe(true);
    expect(siblingLabels()).toEqual(['child-three', 'child-two', 'child-one']);
    expect(dirty).not.toHaveBeenCalled();
    expect(manager.tabs[manager.activeTab]?.label).toBe('other-root');
  });

  it('moves a hidden docked system tab among center mates without changing sidebar order', () => {
    const manager = setup([
      tab('center-one'),
      tab('right-pane', 1, { pane: 'right' }),
      tab('other-group', 2),
      tab('center-two'),
      tab('files', 2, { view: 'files', dock: 'left' }),
      tab('notifications', 3, { view: 'notifications', dock: 'left' }),
      tab('system', 1, { hidden: true, systemShell: true, view: 'plugin', dock: 'left' }),
    ]);

    manager.arrangeTab('system', { kind: 'move', position: 2 });

    expect(manager.tabs.filter((entry) => entry.group === 1 && entry.pane !== 'right').map((entry) => entry.label))
      .toEqual(['center-one', 'system', 'center-two']);
    expect(manager.tabs.filter((entry) => entry.dock === 'left' && !entry.hidden).map((entry) => entry.label))
      .toEqual(['files', 'notifications']);
    expect(manager.byLabel('system')).toMatchObject({ hidden: true, dock: 'left' });
  });
});

describe('TabManager.reorderTabTo string form', () => {
  it('moves a child forward into the destination sibling’s prior position through the string dispatch', () => {
    const parent = nested('parent', 'parent-incarnation');
    const first = nested('first', 'first-incarnation', 'parent-incarnation');
    const second = nested('second', 'second-incarnation', 'parent-incarnation');
    const third = nested('third', 'third-incarnation', 'parent-incarnation');
    const unrelated = nested('unrelated', 'unrelated-incarnation');
    const manager = setup([parent, first, second, third, unrelated]);

    manager.reorderTabTo(tabIdentityOf(parent), tabIdentityOf(first), tabIdentityOf(third));

    expect(manager.tabs.map((entry) => entry.label)).toEqual(['parent', 'second', 'third', 'first', 'unrelated']);
  });
});

describe('TabManager.arrangeTab pane and split', () => {
  it('opens a split for a non-active tab without changing focus', () => {
    const manager = setup([tab('active'), tab('moved')]);
    const { result, dirty } = arrangeWithDirty(manager, 'moved', { kind: 'pane', side: 'right' });
    expect(result).toBe(true);
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
    expect(manager.tabs[manager.findIndex('moved')]?.pane).toBe('right');
    expect(manager.secondaryTabLabel).toBe('moved');
    expect(dirty).toHaveBeenCalledOnce();
  });

  it('keeps an active tab active when split moves it, restoring the pane it left', () => {
    const manager = setup([tab('active'), tab('other')]);
    manager.arrangeTab('active', { kind: 'split' });
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
    expect(manager.tabs[manager.findIndex('active')]?.pane).toBe('right');
    expect(manager.secondaryTabLabel).toBe('other');
  });

  it('moves a visible secondary into the active pane and selects a recent tab in the pane it left', () => {
    const manager = setup([
      tab('active'), tab('right-one', 1, { pane: 'right' }), tab('right-two', 1, { pane: 'right' }),
    ]);
    manager.secondaryTabLabel = 'right-one';
    manager.focusHistory = ['right-two'];

    manager.arrangeTab('right-one', { kind: 'split' });

    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
    expect(manager.tabs[manager.findIndex('right-one')]?.pane).toBeUndefined();
    expect(manager.secondaryTabLabel).toBe('right-two');
  });

  it('collapses the split without changing focus when the moved tab empties its pane', () => {
    const manager = setup([tab('active'), tab('secondary', 1, { pane: 'right' })]);
    manager.secondaryTabLabel = 'secondary';

    manager.arrangeTab('secondary', { kind: 'split' });

    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
    expect(manager.tabs.every((entry) => entry.pane === undefined)).toBe(true);
    expect(manager.secondaryTabLabel).toBeUndefined();
  });

  it('selects the same surviving tab through the direct move and the arrange split path', () => {
    const manager = setup([
      tab('active'), tab('left-other'), tab('moved', 1, { pane: 'right' }), tab('survivor', 1, { pane: 'right' }),
    ], 'active');
    manager.secondaryTabLabel = 'survivor';

    const direct = moveToOtherPane(
      manager.tabs.map((entry) => ({ ...entry })),
      'moved', 'active', 'survivor', manager.focusHistory,
    );

    expect(manager.arrangeTab('moved', { kind: 'split' })).toBe(true);
    expect(direct?.secondaryLabel).toBe('survivor');
    expect(manager.secondaryTabLabel).toBe('survivor');
  });

  it('refuses hidden, docked, notification, and monitor tabs and a one-tab unsplit strip', () => {
    const manager = setup([
      tab('active'),
      tab('hidden', 1, { hidden: true }),
      tab('docked', 1, { view: 'files', dock: 'left' }),
      tab('notifications', 1, { view: 'notifications' }),
      tab('monitor', 0, { view: 'monitor' }),
    ]);
    for (const label of ['hidden', 'docked', 'notifications', 'monitor']) {
      expect(manager.arrangeTab(label, { kind: 'split' })).toBe(false);
    }
    const only = setup([tab('only')]);
    expect(only.arrangeTab('only', { kind: 'pane', side: 'right' })).toBe(false);
  });
});

describe('TabManager.arrangeTab branch placement', () => {
  it('moves the whole branch for a pane or split request naming a descendant', () => {
    const paneManager = setup([
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation'),
      tab('other'),
    ], 'other');
    expect(paneManager.arrangeTab('child', { kind: 'pane', side: 'right' })).toBe(true);
    expect(paneManager.byLabel('root')?.pane).toBe('right');
    expect(paneManager.byLabel('child')?.pane).toBe('right');
    expect(paneManager.tabs[paneManager.activeTab]?.label).toBe('other');
    expect(paneManager.secondaryTabLabel).toBe('child');

    const splitManager = setup([
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation'),
      tab('other'),
    ], 'other');
    expect(splitManager.arrangeTab('child', { kind: 'split' })).toBe(true);
    expect(splitManager.byLabel('root')?.pane).toBe('right');
    expect(splitManager.byLabel('child')?.pane).toBe('right');
    expect(splitManager.tabs[splitManager.activeTab]?.label).toBe('other');
  });

  it('keeps a displayed descendant active in the destination when another member is named', () => {
    const manager = setup([
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation'),
      tab('other'),
    ], 'child');
    expect(manager.arrangeTab('root', { kind: 'split' })).toBe(true);
    expect(manager.byLabel('root')?.pane).toBe('right');
    expect(manager.byLabel('child')?.pane).toBe('right');
    expect(manager.tabs[manager.activeTab]?.label).toBe('child');
    expect(manager.secondaryTabLabel).toBe('other');
  });

  it('keeps a displayed descendant as the secondary selection in the destination pane', () => {
    const manager = setup([
      tab('active'),
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation', 1, { pane: 'right' }),
      tab('other-right', 1, { pane: 'right' }),
    ], 'active');
    manager.secondaryTabLabel = 'child';
    expect(manager.arrangeTab('root', { kind: 'pane', side: 'right' })).toBe(true);
    expect(manager.byLabel('root')?.pane).toBe('right');
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
    expect(manager.secondaryTabLabel).toBe('child');
  });

  it('keeps the focused tab shown when a branch consolidates into its pane', () => {
    const manager = setup([
      tab('active'),
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation', 1, { pane: 'right' }),
      tab('other-right', 1, { pane: 'right' }),
    ], 'active');
    manager.secondaryTabLabel = 'child';
    expect(manager.arrangeTab('root', { kind: 'pane', side: 'left' })).toBe(true);
    expect(manager.byLabel('root')?.pane).toBeUndefined();
    expect(manager.byLabel('child')?.pane).toBeUndefined();
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
    expect(manager.secondaryTabLabel).toBe('other-right');
  });

  it('moves a named descendant branch into a group as one contiguous run', () => {
    const manager = setup([
      tab('active'),
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation'),
      tab('other'),
      tab('dest-a', 2, { groupName: 'Review', groupColor: '#aabbcc' }),
      tab('dest-b', 2, { groupName: 'Review', groupColor: '#aabbcc' }),
    ]);
    expect(manager.arrangeTab('child', { kind: 'group', selector: 'review' })).toBe(true);
    expect(manager.tabs.map((entry) => entry.label)).toEqual(['active', 'other', 'dest-a', 'dest-b', 'root', 'child']);
    expect(manager.byLabel('root')).toMatchObject({ group: 2, groupName: 'Review', groupColor: '#aabbcc' });
    expect(manager.byLabel('child')).toMatchObject({ group: 2, groupName: 'Review', groupColor: '#aabbcc' });
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
  });

  it('lands the branch after existing group members when the named member is already in the group', () => {
    const manager = setup([
      tab('active'),
      tab('dest-a', 2, { groupName: 'Review', groupColor: '#aabbcc' }),
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation', 2, { groupName: 'Review', groupColor: '#aabbcc' }),
      tab('other'),
      tab('dest-b', 2, { groupName: 'Review', groupColor: '#aabbcc' }),
    ]);
    expect(manager.arrangeTab('child', { kind: 'group', selector: 'review' })).toBe(true);
    expect(manager.tabs.map((entry) => entry.label)).toEqual(['active', 'dest-a', 'other', 'dest-b', 'root', 'child']);
    expect(manager.byLabel('root')?.group).toBe(2);
    expect(manager.byLabel('child')?.group).toBe(2);
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
  });

  it('refuses a pane move naming an ineligible descendant with the branch unchanged', () => {
    const manager = setup([
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation', 1, { dock: 'left', view: 'files' }),
      tab('other'),
    ]);
    expect(manager.arrangeTab('child', { kind: 'pane', side: 'right' })).toBe(false);
    expect(manager.arrangeTab('child', { kind: 'split' })).toBe(false);
    expect(manager.tabs.map((entry) => entry.label)).toEqual(['root', 'child', 'other']);
    expect(manager.byLabel('root')?.pane).toBeUndefined();
    expect(manager.byLabel('child')?.dock).toBe('left');
    expect(manager.byLabel('child')?.pane).toBeUndefined();
    expect(manager.tabs[manager.activeTab]?.label).toBe('root');
  });
});

describe('TabManager.arrangeTab color and group', () => {
  it('sets only the dot color, including on reporting tabs', () => {
    const first = tab('active');
    const monitor = tab('monitor', 0, { view: 'monitor', groupColor: '#abcdef' });
    const manager = setup([first, monitor]);
    manager.arrangeTab('monitor', { kind: 'color', color: '#FF8800' });
    expect(monitor.dotColor).toBe('#FF8800');
    expect(monitor.groupColor).toBe('#abcdef');
  });

  it('joins an existing group after its last member while retaining pane and dock placement', () => {
    const manager = setup([
      tab('active'),
      tab('moved', 3, { pane: 'right', dock: 'left' }),
      tab('group-two-a', 2, { groupName: 'Review', groupColor: '#aabbcc' }),
      tab('group-two-b', 2, { groupName: 'Review', groupColor: '#aabbcc' }),
    ]);
    manager.arrangeTab('moved', { kind: 'group', selector: 'review' });
    expect(manager.tabs.map((entry) => entry.label)).toEqual(['active', 'group-two-a', 'group-two-b', 'moved']);
    expect(manager.byLabel('moved')).toMatchObject({ group: 2, groupName: 'Review', groupColor: '#aabbcc', pane: 'right', dock: 'left' });
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
  });

  it('creates unknown named and numeric groups and refuses to group a monitor', () => {
    const manager = setup([tab('active'), tab('moved'), tab('existing', 4)]);
    manager.arrangeTab('moved', { kind: 'group', selector: 'Scratch' });
    expect(manager.byLabel('moved')).toMatchObject({ group: 5, groupName: 'Scratch', groupColor: '#123456' });
    manager.arrangeTab('moved', { kind: 'group', selector: '8' });
    expect(manager.byLabel('moved')).toMatchObject({ group: 8, groupName: 'group-8' });
    const monitorManager = setup([tab('active'), tab('monitor', 0, { view: 'monitor' })]);
    expect(monitorManager.arrangeTab('monitor', { kind: 'group', selector: 'Review' })).toBe(false);
  });

  it('can rearrange a hidden system tab when no center tab is active', () => {
    const system = tab('system', 1, { hidden: true, systemShell: true, view: 'plugin' });
    const docked = tab('files', 2, { view: 'files', dock: 'left' });
    const manager = setup([system, docked]);
    manager.activeTab = -1;

    expect(manager.arrangeTab('system', { kind: 'group', selector: 'background' })).toBe(true);
    expect(manager.byLabel('system')).toMatchObject({ hidden: true, groupName: 'background', group: 3 });
    expect(manager.activeTab).toBe(-1);
  });

  it('docks a hidden system plugin without revealing it or moving focus', () => {
    const manager = setup([
      tab('active'),
      tab('system', 1, { hidden: true, systemShell: true, view: 'plugin' }),
    ]);
    manager.arrangeTab('system', { kind: 'dock', side: 'left' });
    expect(manager.byLabel('system')).toMatchObject({ hidden: true, dock: 'left' });
    expect(manager.tabs[manager.activeTab]?.label).toBe('active');
  });
});

describe('TabManager.arrangeTab dock and undock', () => {
  it('docks plugin tabs, displaces focus only for an active target, and refuses unsupported kinds or the last center tab', () => {
    const activePlugin = tab('shell', 1, { view: 'plugin' });
    const manager = setup([activePlugin, tab('keeper')]);
    manager.arrangeTab('shell', { kind: 'dock', side: 'left' });
    expect(manager.byLabel('shell')?.dock).toBe('left');
    expect(manager.tabs[manager.activeTab]?.label).toBe('keeper');

    const nonActive = tab('files', 1, { view: 'files' });
    const nonActiveManager = setup([tab('active'), nonActive]);
    nonActiveManager.arrangeTab('files', { kind: 'dock', side: 'right' });
    expect(nonActiveManager.tabs[nonActiveManager.activeTab]?.label).toBe('active');

    const unsupported = setup([
      tab('active'),
      tab('harness', 1, { view: 'harness' }),
      tab('editor', 1, { view: 'editor' }),
      tab('monitor', 0, { view: 'monitor' }),
      tab('plain'),
    ]);
    for (const label of ['harness', 'editor', 'monitor', 'plain']) {
      expect(unsupported.arrangeTab(label, { kind: 'dock', side: 'left' })).toBe(false);
    }
    const last = setup([tab('only', 1, { view: 'plugin' })]);
    expect(last.arrangeTab('only', { kind: 'dock', side: 'left' })).toBe(false);
  });

  it('refuses the Hosts plugin from the generic dock operation but still docks another plugin', () => {
    const hosts = tab('hosts', 1, {
      view: 'plugin',
      plugin: { id: 'hosts', instanceKey: 'hosts', schemaVersion: 1, payload: {}, fileRefs: [], sourceLabel: 'janus' },
    });
    const other = tab('shell', 1, {
      view: 'plugin',
      plugin: { id: 'shell', instanceKey: 'shell', schemaVersion: 1, payload: {}, fileRefs: [], sourceLabel: 'janus' },
    });
    const manager = setup([tab('keeper'), hosts, other]);

    expect(manager.arrangeTab('hosts', { kind: 'dock', side: 'left' })).toBe(false);
    expect(manager.byLabel('hosts')?.dock).toBeUndefined();
    expect(manager.arrangeTab('shell', { kind: 'dock', side: 'right' })).toBe(true);
    expect(manager.byLabel('shell')?.dock).toBe('right');
  });

  it('undocks into the focused pane without activation and activates the tab when no center tab is active', () => {
    const manager = setup([
      tab('left'), tab('active-right', 1, { pane: 'right' }), tab('docked', 2, { view: 'files', dock: 'left' }),
    ], 'active-right');
    manager.arrangeTab('docked', { kind: 'undock' });
    expect(manager.byLabel('docked')).toMatchObject({ dock: undefined, pane: 'right' });
    expect(manager.tabs[manager.activeTab]?.label).toBe('active-right');

    const hiddenSystem = tab('system', 1, { hidden: true, systemShell: true });
    const docked = tab('docked', 2, { view: 'files', dock: 'right' });
    const hiddenManager = setup([hiddenSystem, docked], 'system');
    hiddenManager.arrangeTab('docked', { kind: 'undock' });
    expect(hiddenManager.tabs[hiddenManager.activeTab]?.label).toBe('docked');
    expect(hiddenManager.byLabel('docked')?.dock).toBeUndefined();
    expect(hiddenManager.arrangeTab('system', { kind: 'undock' })).toBe(false);
  });

  it('keeps a docked tab at its moved overall position when it is undocked', () => {
    const manager = setup([
      tab('group-one-before', 1),
      tab('files', 1, { view: 'files', dock: 'left' }),
      tab('group-one-after', 1),
      tab('group-two-center', 2),
      tab('notifications', 2, { view: 'notifications', dock: 'left' }),
    ]);

    manager.arrangeTab('files', { kind: 'move', position: 2 });
    expect(manager.tabs.filter((entry) => entry.dock === 'left').map((entry) => entry.label))
      .toEqual(['notifications', 'files']);

    manager.arrangeTab('files', { kind: 'undock' });

    expect(manager.tabs.filter((entry) => !entry.dock).map((entry) => entry.label))
      .toEqual(['group-one-before', 'group-one-after', 'group-two-center', 'files']);
    expect(manager.byLabel('files')).toMatchObject({ group: 1, dock: undefined });
  });
});

describe('TabManager.arrangeTab no-ops', () => {
  it('returns success without emitting a state update for completed changes', () => {
    const manager = setup([tab('janus'), tab('plugin', 1, { view: 'plugin', dock: 'left' })]);
    const dirty = vi.fn();
    const subscription = messageBus.on('state', 'dirty', dirty);
    for (const change of [
      { kind: 'move', position: 1 },
      { kind: 'pane', side: 'left' },
      { kind: 'color', color: '#123456' },
      { kind: 'group', selector: 'launch' },
      { kind: 'undock' },
    ] as const) {
      expect(manager.arrangeTab('janus', change)).toBe(true);
    }
    expect(manager.arrangeTab('plugin', { kind: 'dock', side: 'left' })).toBe(true);
    subscription.unsubscribe();
    expect(dirty).not.toHaveBeenCalled();
  });
});
