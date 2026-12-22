import { describe, expect, it } from 'vitest';
import type { TabView } from '@shared/protocol';
import { busyWithDescendants } from './hierarchy-busy';

function tab(overrides: Partial<TabView> = {}): TabView {
  return {
    label: 'a', number: 1, dotColor: '#fff', group: 0, groupColor: '#000', busy: false, hasUnread: false,
    cwd: '/repo', connections: [], schedule: [], bufferLines: [], cmdHistory: [], commandQueue: [],
    ...overrides,
  } as TabView;
}

describe('busyWithDescendants', () => {
  it('is busy when the tab itself is busy', () => {
    const root = tab({ label: 'root', tabIdentity: 'id-root', busy: true });
    expect(busyWithDescendants(root, [root])).toBe(true);
  });

  it('is busy when an idle tab has a busy child', () => {
    const root = tab({ label: 'root', tabIdentity: 'id-root' });
    const child = tab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root', busy: true });
    expect(busyWithDescendants(root, [root, child])).toBe(true);
  });

  it('is busy when a grandchild is busy below an idle child', () => {
    const root = tab({ label: 'root', tabIdentity: 'id-root' });
    const child = tab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' });
    const grandchild = tab({ label: 'grandchild', tabIdentity: 'id-grandchild', parentIdentity: 'id-child', busy: true });
    expect(busyWithDescendants(root, [root, child, grandchild])).toBe(true);
  });

  it('is idle when only a sibling, an ancestor, or an unrelated tab is busy', () => {
    const root = tab({ label: 'root', tabIdentity: 'id-root', busy: true });
    const child = tab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' });
    const sibling = tab({ label: 'sibling', tabIdentity: 'id-sibling', parentIdentity: 'id-root', busy: true });
    const unrelated = tab({ label: 'unrelated', tabIdentity: 'id-unrelated', busy: true });
    expect(busyWithDescendants(child, [root, child, sibling, unrelated])).toBe(false);
  });

  it('is idle when the whole branch is idle', () => {
    const root = tab({ label: 'root', tabIdentity: 'id-root' });
    const child = tab({ label: 'child', tabIdentity: 'id-child', parentIdentity: 'id-root' });
    expect(busyWithDescendants(root, [root, child])).toBe(false);
  });

  it('answers only its own busy state for a tab without an identity', () => {
    const orphanChild = tab({ label: 'child', tabIdentity: 'id-child', busy: true });
    expect(busyWithDescendants(tab({ label: 'plain' }), [orphanChild])).toBe(false);
  });

  it('terminates on a parent identity cycle', () => {
    const first = tab({ label: 'first', tabIdentity: 'id-first', parentIdentity: 'id-second' });
    const second = tab({ label: 'second', tabIdentity: 'id-second', parentIdentity: 'id-first' });
    expect(busyWithDescendants(first, [first, second])).toBe(false);
  });
});
