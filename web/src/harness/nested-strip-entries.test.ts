import { describe, expect, it } from 'vitest';
import type { TabView } from '@shared/protocol';
import { nestedStripEntries } from './nested-strip-entries';

function makeTab(overrides: Partial<TabView> = {}): TabView {
  return {
    label: 'tab', number: 1, dotColor: '#111', group: 0, groupColor: '#222',
    busy: false, hasUnread: false, cwd: '/tmp', connections: [], schedule: [],
    bufferLines: [], cmdHistory: [], commandQueue: [],
    ...overrides,
  } as TabView;
}

function chain(): TabView[] {
  return [
    makeTab({ label: 'a', tabIdentity: 'id-a' }),
    makeTab({ label: 'unrelated', tabIdentity: 'id-unrelated' }),
    makeTab({ label: 'b', tabIdentity: 'id-b', parentIdentity: 'id-a', title: 'Bee' }),
    makeTab({ label: 'c', tabIdentity: 'id-c', parentIdentity: 'id-b' }),
    makeTab({ label: 'd', tabIdentity: 'id-d', parentIdentity: 'id-a', busy: true, hasUnread: true, groupColor: '#abc', dotColor: '#def' }),
  ];
}

describe('nestedStripEntries', () => {
  it('shows the immediate parent and direct children for the middle of A to B to C', () => {
    const entries = nestedStripEntries(chain(), 'b');
    expect(entries.parent).toMatchObject({ label: 'a', displayName: 'a', fullName: 'parent:a' });
    expect(entries.siblings.map((sibling) => sibling.label)).toEqual(['d']);
    expect(entries.children.map((child) => child.label)).toEqual(['c']);
    expect(entries.children.map((child) => child.fullName)).toEqual(['child:c']);
  });

  it('lists siblings in tab-array order with the displayed tab skipped and the alias as the sibling name', () => {
    const tabs = [
      makeTab({ label: 'a', tabIdentity: 'id-a' }),
      makeTab({ label: 'sib-1', tabIdentity: 'id-s1', parentIdentity: 'id-a', title: 'First Alias' }),
      makeTab({ label: 'displayed', tabIdentity: 'id-b', parentIdentity: 'id-a' }),
      makeTab({ label: 'sib-2', tabIdentity: 'id-s2', parentIdentity: 'id-a' }),
      makeTab({ label: 'unrelated', tabIdentity: 'id-u', parentIdentity: 'id-other' }),
    ];
    const entries = nestedStripEntries(tabs, 'displayed');
    expect(entries.siblings.map((sibling) => sibling.label)).toEqual(['sib-1', 'sib-2']);
    expect(entries.siblings.map((sibling) => sibling.fullName)).toEqual(['sibling:First Alias', 'sibling:sib-2']);
    expect(entries.siblings.map((sibling) => sibling.displayName)).toEqual(['First Alias', 'sib-2']);
    expect(entries.children).toEqual([]);
  });

  it('returns siblings when the parent is hidden, docked, or absent as a tab', () => {
    const sibling = () => makeTab({ label: 'sib', tabIdentity: 'id-s', parentIdentity: 'id-parent' });
    const displayed = () => makeTab({ label: 'displayed', tabIdentity: 'id-b', parentIdentity: 'id-parent' });
    const hiddenParent = [makeTab({ label: 'parent', tabIdentity: 'id-parent', hidden: true }), sibling(), displayed()];
    expect(nestedStripEntries(hiddenParent, 'displayed').parent).toBeUndefined();
    expect(nestedStripEntries(hiddenParent, 'displayed').siblings.map((entry) => entry.label)).toEqual(['sib']);
    const dockedParent = [makeTab({ label: 'parent', tabIdentity: 'id-parent', dock: 'left' }), sibling(), displayed()];
    expect(nestedStripEntries(dockedParent, 'displayed').siblings.map((entry) => entry.label)).toEqual(['sib']);
    const absentParent = [sibling(), displayed()];
    const absentEntries = nestedStripEntries(absentParent, 'displayed');
    expect(absentEntries.parent).toBeUndefined();
    expect(absentEntries.siblings.map((entry) => entry.label)).toEqual(['sib']);
    expect(absentEntries.children).toEqual([]);
  });

  it('excludes hidden and docked siblings while a shown sibling remains', () => {
    const tabs = [
      makeTab({ label: 'root', tabIdentity: 'id-root' }),
      makeTab({ label: 'hidden-sib', tabIdentity: 'id-hidden', parentIdentity: 'id-root', hidden: true }),
      makeTab({ label: 'docked-sib', tabIdentity: 'id-docked', parentIdentity: 'id-root', dock: 'right' }),
      makeTab({ label: 'shown-sib', tabIdentity: 'id-shown', parentIdentity: 'id-root' }),
      makeTab({ label: 'displayed', tabIdentity: 'id-displayed', parentIdentity: 'id-root' }),
    ];
    expect(nestedStripEntries(tabs, 'displayed').siblings.map((entry) => entry.label)).toEqual(['shown-sib']);
  });

  it('returns no siblings for a root and never matches other roots', () => {
    const tabs = [
      makeTab({ label: 'root-1', tabIdentity: 'id-r1' }),
      makeTab({ label: 'root-2', tabIdentity: 'id-r2' }),
      makeTab({ label: 'child', tabIdentity: 'id-c', parentIdentity: 'id-r1' }),
    ];
    expect(nestedStripEntries(tabs, 'root-1').siblings).toEqual([]);
    expect(nestedStripEntries(tabs, 'root-2').siblings).toEqual([]);
  });

  it('prefixes full names with the relationship, using the alias when present', () => {
    const rootEntries = nestedStripEntries(chain(), 'a');
    expect(rootEntries.children.map((child) => child.fullName)).toEqual(['child:Bee', 'child:d']);
    const leafEntries = nestedStripEntries(chain(), 'c');
    expect(leafEntries.parent).toMatchObject({ displayName: 'Bee', fullName: 'parent:Bee' });
  });

  it('shows only the parent for a leaf and only children for a root', () => {
    const tabs = chain();
    expect(nestedStripEntries(tabs, 'c').parent?.label).toBe('b');
    expect(nestedStripEntries(tabs, 'c').children).toEqual([]);
    const { parent, children } = nestedStripEntries(tabs, 'a');
    expect(parent).toBeUndefined();
    expect(children.map((child) => child.label)).toEqual(['b', 'd']);
  });

  it('keeps direct children in tab-array order with unrelated tabs interleaved', () => {
    const entries = nestedStripEntries(chain(), 'a');
    expect(entries.children.map((child) => child.label)).toEqual(['b', 'd']);
    expect(entries.children.find((child) => child.label === 'd')).toEqual({
      label: 'd', tabIdentity: 'id-d', parentIdentity: 'id-a', displayName: 'd', fullName: 'child:d', busy: true, hasUnread: true, groupColor: '#abc', dotColor: '#def',
    });
  });

  it('yields no parent for an absent or stale parent identity', () => {
    const absent = [makeTab({ label: 'orphan', tabIdentity: 'id-orphan' })];
    expect(nestedStripEntries(absent, 'orphan').parent).toBeUndefined();
    const stale = [
      makeTab({ label: 'orphan', tabIdentity: 'id-orphan', parentIdentity: 'id-missing' }),
      makeTab({ label: 'other', tabIdentity: 'id-other' }),
    ];
    expect(nestedStripEntries(stale, 'orphan').parent).toBeUndefined();
  });

  it('excludes hidden and docked candidates', () => {
    const tabs = [
      makeTab({ label: 'root', tabIdentity: 'id-root' }),
      makeTab({ label: 'hidden-child', tabIdentity: 'id-hidden', parentIdentity: 'id-root', hidden: true }),
      makeTab({ label: 'docked-child', tabIdentity: 'id-docked', parentIdentity: 'id-root', dock: 'left' }),
      makeTab({ label: 'shown-child', tabIdentity: 'id-shown', parentIdentity: 'id-root' }),
    ];
    expect(nestedStripEntries(tabs, 'root').children.map((child) => child.label)).toEqual(['shown-child']);

    const hiddenParent = [
      makeTab({ label: 'root', tabIdentity: 'id-root', hidden: true }),
      makeTab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' }),
    ];
    expect(nestedStripEntries(hiddenParent, 'child').parent).toBeUndefined();
  });

  it('blinks an idle parent entry while the displayed tab or another of its descendants is busy', () => {
    const tabs = [
      makeTab({ label: 'root', tabIdentity: 'id-root' }),
      makeTab({ label: 'shown', tabIdentity: 'id-shown', parentIdentity: 'id-root', busy: true }),
    ];
    expect(nestedStripEntries(tabs, 'shown').parent?.busy).toBe(true);
    expect(nestedStripEntries(chain(), 'c').parent).toMatchObject({ label: 'b', busy: false });
    expect(nestedStripEntries(chain(), 'b').parent).toMatchObject({ label: 'a', busy: true });
  });

  it('blinks an idle child entry while its own child is busy', () => {
    const tabs = [
      makeTab({ label: 'root', tabIdentity: 'id-root' }),
      makeTab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' }),
      makeTab({ label: 'grandchild', tabIdentity: 'id-grandchild', parentIdentity: 'id-child', busy: true }),
    ];
    expect(nestedStripEntries(tabs, 'root').children).toMatchObject([{ label: 'child', busy: true }]);
  });

  it('does not let a hidden or docked busy descendant light an entry', () => {
    for (const placement of [{ hidden: true as const }, { dock: 'left' as const }]) {
      const tabs = [
        makeTab({ label: 'root', tabIdentity: 'id-root' }),
        makeTab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' }),
        makeTab({ label: 'grandchild', tabIdentity: 'id-grandchild', parentIdentity: 'id-child', busy: true, ...placement }),
      ];
      expect(nestedStripEntries(tabs, 'root').children).toMatchObject([{ label: 'child', busy: false }]);
    }
  });

  it('excludes the displayed tab itself from its own strip', () => {
    const tabs = [
      makeTab({ label: 'self', tabIdentity: 'id-self', parentIdentity: 'id-self' }),
    ];
    const entries = nestedStripEntries(tabs, 'self');
    expect(entries.parent).toBeUndefined();
    expect(entries.siblings).toEqual([]);
    expect(entries.children).toEqual([]);
  });

  it('falls back from title display name to the routing label', () => {
    const entries = nestedStripEntries(chain(), 'a');
    expect(entries.children.find((child) => child.label === 'b')).toMatchObject({ label: 'b', displayName: 'Bee' });
    expect(entries.children.find((child) => child.label === 'd')).toMatchObject({ label: 'd', displayName: 'd' });
  });

  it('returns no entries for an unknown displayed tab or one without its own identity', () => {
    expect(nestedStripEntries(chain(), 'missing')).toEqual({ parent: undefined, siblings: [], children: [] });
    const tabs = [
      makeTab({ label: 'root' }),
      makeTab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' }),
    ];
    const entries = nestedStripEntries(tabs, 'root');
    expect(entries.parent).toBeUndefined();
    expect(entries.children).toEqual([]);
  });
});
