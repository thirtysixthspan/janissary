import { describe, expect, it } from 'vitest';
import type { TabView } from '@shared/protocol';
import type { TabEntry } from './tab-entries';
import { rootEntriesInPane, rootEntryOf } from './center-panes';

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
