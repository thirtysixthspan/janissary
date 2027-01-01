import { describe, expect, it } from 'vitest';
import type { TabView } from '@shared/protocol';
import type { TabEntry } from './tab-entries';
import { rootEntriesInPane, rootEntryOf, slotsInPane } from './center-panes';

function makeEntry(
  label: string,
  index: number,
  overrides: Partial<TabView> = {},
): TabEntry {
  return {
    tab: {
      label, number: index + 1, dotColor: '#fff', group: 0, groupColor: '#000',
      busy: false, hasUnread: false, cwd: '/tmp', connections: [], schedule: [],
      bufferLines: [], cmdHistory: [], commandQueue: [],
      ...overrides,
    } as TabView,
    index,
  };
}

describe('rootEntryOf', () => {
  it('resolves a grandchild to its root', () => {
    const entries = [
      makeEntry('root', 0, { tabIdentity: 'id-root' }),
      makeEntry('child', 1, { tabIdentity: 'id-child', parentIdentity: 'id-root' }),
      makeEntry('grandchild', 2, { tabIdentity: 'id-grandchild', parentIdentity: 'id-child' }),
    ];
    expect(rootEntryOf(entries[2], entries)).toBe(entries[0]);
    expect(rootEntryOf(entries[1], entries)).toBe(entries[0]);
  });

  it('treats a tab with no parent identity as its own root', () => {
    const entries = [
      makeEntry('root', 0, { tabIdentity: 'id-root' }),
      makeEntry('shell', 1, { tabIdentity: 'id-shell' }),
    ];
    expect(rootEntryOf(entries[1], entries)).toBe(entries[1]);
    expect(rootEntryOf(entries[0], entries)).toBe(entries[0]);
  });

  it('ends the walk at the last resolvable tab when a parent identity matches no entry', () => {
    const entries = [
      makeEntry('orphan', 0, { tabIdentity: 'id-orphan', parentIdentity: 'id-missing' }),
      makeEntry('grandchild', 1, { tabIdentity: 'id-grandchild', parentIdentity: 'id-orphan' }),
    ];
    expect(rootEntryOf(entries[0], entries)).toBe(entries[0]);
    expect(rootEntryOf(entries[1], entries)).toBe(entries[0]);
  });

  it('ends the walk defensively at a repeated identity', () => {
    const entries = [
      makeEntry('a', 0, { tabIdentity: 'id-a', parentIdentity: 'id-b' }),
      makeEntry('b', 1, { tabIdentity: 'id-b', parentIdentity: 'id-a' }),
    ];
    expect(rootEntryOf(entries[0], entries)).toBe(entries[1]);
    expect(rootEntryOf(entries[1], entries)).toBe(entries[0]);
  });
});

describe('rootEntriesInPane', () => {
  it('keeps per-pane root entries in tab-array order with descendants and an unrelated shell interleaved', () => {
    const entries = [
      makeEntry('root-left', 0, { tabIdentity: 'id-root-left' }),
      makeEntry('child-left', 1, { tabIdentity: 'id-child-left', parentIdentity: 'id-root-left' }),
      makeEntry('shell-left', 2, { tabIdentity: 'id-shell-left' }),
      makeEntry('root-right', 3, { pane: 'right', tabIdentity: 'id-root-right' }),
      makeEntry('grandchild-left', 4, { tabIdentity: 'id-grandchild-left', parentIdentity: 'id-child-left' }),
      makeEntry('child-right', 5, { pane: 'right', tabIdentity: 'id-child-right', parentIdentity: 'id-root-right' }),
      makeEntry('shell-right', 6, { pane: 'right', tabIdentity: 'id-shell-right' }),
    ];
    expect([...rootEntriesInPane(entries, 'left')].map((entry) => entry.tab.label)).toEqual([
      'root-left', 'shell-left',
    ]);
    expect([...rootEntriesInPane(entries, 'right')].map((entry) => entry.tab.label)).toEqual([
      'root-right', 'shell-right',
    ]);
    expect(rootEntriesInPane(entries, 'right').map((entry) => entry.index)).toEqual([3, 6]);
  });
});

describe('slotsInPane views', () => {
  function slotTabsInPane(entries: TabEntry[], pane: 'left' | 'right', current: TabEntry): TabView[] {
    return slotsInPane(entries, pane, current).map((slot) => slot.view);
  }

  function paneEntries(): TabEntry[] {
    return [
      makeEntry('root-left', 0, {
        tabIdentity: 'id-root-left', dotColor: '#root-dot', groupColor: '#root-group', hasUnread: true,
      }),
      makeEntry('child-left', 1, {
        tabIdentity: 'id-child-left', parentIdentity: 'id-root-left',
        dotColor: '#child-dot', groupColor: '#child-group', busy: true,
      }),
      makeEntry('grandchild-left', 2, {
        tabIdentity: 'id-grandchild-left', parentIdentity: 'id-child-left',
        dotColor: '#grandchild-dot', groupColor: '#grandchild-group',
      }),
      makeEntry('shell-left', 3, { tabIdentity: 'id-shell-left', dotColor: '#shell-dot' }),
      makeEntry('root-right', 4, { pane: 'right', tabIdentity: 'id-root-right', dotColor: '#right-dot' }),
      makeEntry('child-right', 5, { pane: 'right', tabIdentity: 'id-child-right', parentIdentity: 'id-root-right' }),
    ];
  }

  it('shows the displayed child name and colors on its root slot while keeping the root unread state', () => {
    const entries = paneEntries();
    const slots = slotTabsInPane(entries, 'left', entries[1]);
    expect(slots.map((slot) => slot.label)).toEqual(['child-left', 'shell-left']);
    expect(slots[0].dotColor).toBe('#child-dot');
    expect(slots[0].groupColor).toBe('#child-group');
    expect(slots[0].busy).toBe(true);
    expect(slots[0].hasUnread).toBe(true);
    expect(slots[1]).toBe(entries[3].tab);
    expect(slots[1].dotColor).toBe('#shell-dot');
  });

  it('shows the displayed grandchild name and colors on its root slot', () => {
    const entries = paneEntries();
    const slots = slotTabsInPane(entries, 'left', entries[2]);
    expect(slots.map((slot) => slot.label)).toEqual(['grandchild-left', 'shell-left']);
    expect(slots[0].dotColor).toBe('#grandchild-dot');
    expect(slots[0].groupColor).toBe('#grandchild-group');
    expect(slots[0].busy).toBe(false);
  });

  it('shows an idle displayed child as idle on a busy root slot', () => {
    const entries = paneEntries();
    entries[0] = makeEntry('root-left', 0, { tabIdentity: 'id-root-left', busy: true });
    entries[1] = makeEntry('child-left', 1, { tabIdentity: 'id-child-left', parentIdentity: 'id-root-left' });
    expect(slotTabsInPane(entries, 'left', entries[1])[0].busy).toBe(false);
  });

  it('blinks a displayed idle root slot while its child is busy', () => {
    const entries = paneEntries();
    const slots = slotTabsInPane(entries, 'left', entries[0]);
    expect(slots[0].label).toBe('root-left');
    expect(slots[0].busy).toBe(true);
    expect(slots[0].dotColor).toBe('#root-dot');
    expect(entries[0].tab.busy).toBe(false);
  });

  it('blinks an idle root slot while only its grandchild is busy', () => {
    const entries = paneEntries();
    entries[1] = makeEntry('child-left', 1, { tabIdentity: 'id-child-left', parentIdentity: 'id-root-left' });
    entries[2] = makeEntry('grandchild-left', 2, {
      tabIdentity: 'id-grandchild-left', parentIdentity: 'id-child-left', busy: true,
    });
    expect(slotTabsInPane(entries, 'left', entries[0])[0].busy).toBe(true);
    expect(slotTabsInPane(entries, 'left', entries[3])[0].busy).toBe(true);
  });

  it('blinks a slot labelled by an idle child while that child has a busy descendant', () => {
    const entries = paneEntries();
    entries[1] = makeEntry('child-left', 1, { tabIdentity: 'id-child-left', parentIdentity: 'id-root-left' });
    entries[2] = makeEntry('grandchild-left', 2, {
      tabIdentity: 'id-grandchild-left', parentIdentity: 'id-child-left', busy: true,
    });
    const slots = slotTabsInPane(entries, 'left', entries[1]);
    expect(slots[0].label).toBe('child-left');
    expect(slots[0].busy).toBe(true);
  });

  it('keeps a root slot idle when its only busy child is not a center entry', () => {
    const entries = paneEntries().filter((entry) => entry.tab.label !== 'child-left');
    const slots = slotTabsInPane(entries, 'left', entries[0]);
    expect(slots[0].busy).toBe(false);
    expect(slots[0]).toBe(entries[0].tab);
  });

  it('shows the displayed child display alias on its root slot', () => {
    const entries = paneEntries();
    entries[1] = makeEntry('child-left', 1, {
      tabIdentity: 'id-child-left', parentIdentity: 'id-root-left', title: 'Child Alias',
    });
    const slots = slotTabsInPane(entries, 'left', entries[1]);
    expect(slots[0].label).toBe('child-left');
    expect(slots[0].title).toBe('Child Alias');
  });

  it('keeps the root slot tab unchanged while the root itself is displayed and its branch is idle', () => {
    const entries = paneEntries();
    entries[1] = makeEntry('child-left', 1, { tabIdentity: 'id-child-left', parentIdentity: 'id-root-left' });
    const slots = slotTabsInPane(entries, 'left', entries[0]);
    expect(slots[0]).toBe(entries[0].tab);
    expect(slots.map((slot) => slot.label)).toEqual(['root-left', 'shell-left']);
  });

  it('leaves the other pane slots unchanged for a displayed left descendant', () => {
    const entries = paneEntries();
    const slots = slotTabsInPane(entries, 'right', entries[1]);
    expect(slots.map((slot) => slot.label)).toEqual(['root-right']);
    expect(slots[0]).toBe(entries[4].tab);
  });

  it('relabels nothing when the displayed entry root is absent from the pane', () => {
    const entries = [
      makeEntry('left-root', 0, { tabIdentity: 'id-left-root' }),
      makeEntry('right-root', 1, { pane: 'right', tabIdentity: 'id-right-root' }),
      makeEntry('left-child', 2, { tabIdentity: 'id-left-child', parentIdentity: 'id-right-root' }),
    ];
    const slots = slotTabsInPane(entries, 'left', entries[2]);
    expect(slots.map((slot) => slot.label)).toEqual(['left-root']);
    expect(slots[0]).toBe(entries[0].tab);
  });

  it('labels and colors an inactive root slot from its remembered child', () => {
    const entries = paneEntries();
    entries[0] = makeEntry('root-left', 0, {
      tabIdentity: 'id-root-left', displayedDescendantIdentity: 'id-child-left',
      dotColor: '#root-dot', groupColor: '#root-group', hasUnread: true,
    });
    const slots = slotTabsInPane(entries, 'left', entries[3]);
    expect(slots.map((slot) => slot.label)).toEqual(['child-left', 'shell-left']);
    expect(slots[0].dotColor).toBe('#child-dot');
    expect(slots[0].groupColor).toBe('#child-group');
    expect(slots[0].busy).toBe(true);
    expect(slots[0].hasUnread).toBe(true);
  });

  it('labels an inactive root slot from its remembered grandchild', () => {
    const entries = paneEntries();
    entries[0] = makeEntry('root-left', 0, {
      tabIdentity: 'id-root-left', displayedDescendantIdentity: 'id-grandchild-left',
    });
    const slots = slotTabsInPane(entries, 'left', entries[3]);
    expect(slots.map((slot) => slot.label)).toEqual(['grandchild-left', 'shell-left']);
    expect(slots[0].dotColor).toBe('#grandchild-dot');
  });

  it('ignores a stale remembered identity or one outside the hierarchy or pane', () => {
    for (const identity of ['id-missing', 'id-shell-left', 'id-child-right']) {
      const entries = paneEntries();
      entries[0] = makeEntry('root-left', 0, {
        tabIdentity: 'id-root-left', displayedDescendantIdentity: identity,
      });
      const slots = slotTabsInPane(entries, 'left', entries[3]);
      expect(slots.map((slot) => slot.label)).toEqual(['root-left', 'shell-left']);
    }
  });

  it('shows the root slot unchanged when the root itself is displayed over a remembered identity', () => {
    const entries = paneEntries();
    entries[0] = makeEntry('root-left', 0, {
      tabIdentity: 'id-root-left', displayedDescendantIdentity: 'id-child-left',
    });
    entries[1] = makeEntry('child-left', 1, { tabIdentity: 'id-child-left', parentIdentity: 'id-root-left' });
    const slots = slotTabsInPane(entries, 'left', entries[0]);
    expect(slots.map((slot) => slot.label)).toEqual(['root-left', 'shell-left']);
    expect(slots[0]).toBe(entries[0].tab);
  });
});

describe('slotsInPane targets', () => {
  it('uses the current entry for the active slot and the remembered descendant for an inactive one', () => {
    const entries = [
      makeEntry('root', 0, { tabIdentity: 'id-root', displayedDescendantIdentity: 'id-child' }),
      makeEntry('child', 1, { tabIdentity: 'id-child', parentIdentity: 'id-root' }),
      makeEntry('shell', 2, { tabIdentity: 'id-shell' }),
    ];
    const active = slotsInPane(entries, 'left', entries[1]);
    expect(active[0].root).toBe(entries[0]);
    expect(active[0].displayed).toBe(entries[1]);
    expect(active[0].active).toBe(true);
    const inactive = slotsInPane(entries, 'left', entries[2]);
    expect(inactive[0].displayed).toBe(entries[1]);
    expect(inactive[0].view.label).toBe('child');
    expect(inactive[0].active).toBe(false);
    expect(inactive[1].displayed).toBe(entries[2]);
    expect(inactive[1].active).toBe(true);
  });

  it('falls back to the root when the remembered identity is stale or in another pane', () => {
    const entries = [
      makeEntry('root', 0, { tabIdentity: 'id-root', displayedDescendantIdentity: 'id-missing' }),
      makeEntry('other', 1, { tabIdentity: 'id-other' }),
    ];
    expect(slotsInPane(entries, 'left', entries[1])[0].displayed).toBe(entries[0]);
    entries[0] = makeEntry('root', 0, { tabIdentity: 'id-root', displayedDescendantIdentity: 'id-right-child' });
    entries.push(
      makeEntry('right-root', 2, { pane: 'right', tabIdentity: 'id-right-root' }),
      makeEntry('right-child', 3, { pane: 'right', tabIdentity: 'id-right-child', parentIdentity: 'id-right-root' }),
    );
    expect(slotsInPane(entries, 'left', entries[1])[0].displayed).toBe(entries[0]);
  });
});
