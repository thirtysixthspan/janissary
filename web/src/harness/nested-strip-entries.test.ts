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
    expect(entries.children.map((child) => child.label)).toEqual(['c']);
    expect(entries.children.map((child) => child.fullName)).toEqual(['child:c']);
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

  it('excludes the displayed tab itself from its own strip', () => {
    const tabs = [
      makeTab({ label: 'self', tabIdentity: 'id-self', parentIdentity: 'id-self' }),
    ];
    const entries = nestedStripEntries(tabs, 'self');
    expect(entries.parent).toBeUndefined();
    expect(entries.children).toEqual([]);
  });

  it('falls back from title display name to the routing label', () => {
    const entries = nestedStripEntries(chain(), 'a');
    expect(entries.children.find((child) => child.label === 'b')).toMatchObject({ label: 'b', displayName: 'Bee' });
    expect(entries.children.find((child) => child.label === 'd')).toMatchObject({ label: 'd', displayName: 'd' });
  });

  it('returns no entries for an unknown displayed tab or one without its own identity', () => {
    expect(nestedStripEntries(chain(), 'missing')).toEqual({ parent: undefined, children: [] });
    const tabs = [
      makeTab({ label: 'root' }),
      makeTab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' }),
    ];
    const entries = nestedStripEntries(tabs, 'root');
    expect(entries.parent).toBeUndefined();
    expect(entries.children).toEqual([]);
  });
});
