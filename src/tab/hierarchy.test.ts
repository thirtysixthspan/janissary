import { describe, expect, it } from 'vitest';
import { makeTab } from './index.js';
import { ancestorsOf, directChildrenOf, parentTabOf, rootTabOf, validateParentCandidate } from './hierarchy.js';
import { tabIncarnation } from './runtime.js';
import type { Tab } from './types.js';

function tab(label: string, parent?: Tab): Tab {
  const created = makeTab(label, '#fff');
  if (parent !== undefined) created.parentIncarnation = tabIncarnation(parent);
  return created;
}

describe('tab hierarchy', () => {
  it('resolves the live parent by incarnation and treats an unresolved reference as no parent', () => {
    const root = tab('root');
    const child = tab('child', root);
    const grandchild = tab('grandchild', child);
    const stale = tab('stale');
    stale.parentIncarnation = 'gone';
    const tabs = [root, child, grandchild, stale];

    expect(parentTabOf(tabs, child)).toBe(root);
    expect(parentTabOf(tabs, grandchild)).toBe(child);
    expect(parentTabOf(tabs, root)).toBeUndefined();
    expect(parentTabOf(tabs, stale)).toBeUndefined();
  });

  it('reads direct children in tab-array order after unrelated tabs intervene', () => {
    const root = tab('root');
    const first = tab('first', root);
    const unrelated = tab('unrelated');
    const otherChild = tab('other-child', unrelated);
    const second = tab('second', root);
    const tabs = [root, first, unrelated, otherChild, second];

    expect(directChildrenOf(tabs, root).map((child) => child.label)).toEqual(['first', 'second']);
    expect(directChildrenOf(tabs, unrelated).map((child) => child.label)).toEqual(['other-child']);
    expect(directChildrenOf(tabs, second)).toEqual([]);
  });

  it('walks ancestors nearest-first and finds the root', () => {
    const root = tab('root');
    const child = tab('child', root);
    const grandchild = tab('grandchild', child);
    const tabs = [root, child, grandchild];

    expect(ancestorsOf(tabs, grandchild)).toEqual([child, root]);
    expect(ancestorsOf(tabs, root)).toEqual([]);
    expect(rootTabOf(tabs, grandchild)).toBe(root);
    expect(rootTabOf(tabs, root)).toBe(root);
  });

  it('treats a stale parent reference as its own root', () => {
    const stale = tab('stale');
    stale.parentIncarnation = 'gone';
    const tabs = [stale];

    expect(ancestorsOf(tabs, stale)).toEqual([]);
    expect(rootTabOf(tabs, stale)).toBe(stale);
  });

  it('stops an ancestry walk at a repeated tab', () => {
    const first = tab('first');
    const second = tab('second');
    first.parentIncarnation = tabIncarnation(second);
    second.parentIncarnation = tabIncarnation(first);
    const tabs = [first, second];

    expect(ancestorsOf(tabs, first)).toEqual([second]);
  });

  it('accepts a live candidate parent by tab and by incarnation', () => {
    const root = tab('root');
    const child = tab('child');
    const tabs = [root, child];

    expect(validateParentCandidate(tabs, child, root)).toBe(true);
    expect(validateParentCandidate(tabs, child, tabIncarnation(root))).toBe(true);
    expect(validateParentCandidate(tabs, root)).toBe(true);
  });

  it('rejects the child itself as its own parent', () => {
    const root = tab('root');
    const tabs = [root];

    expect(validateParentCandidate(tabs, root, root)).toBe(false);
    expect(validateParentCandidate(tabs, root, tabIncarnation(root))).toBe(false);
  });

  it('rejects a candidate whose ancestors include the child', () => {
    const root = tab('root');
    const child = tab('child', root);
    const grandchild = tab('grandchild', child);
    const tabs = [root, child, grandchild];

    expect(validateParentCandidate(tabs, root, grandchild)).toBe(false);
    expect(validateParentCandidate(tabs, root, child)).toBe(false);
  });

  it('rejects a closing candidate parent', () => {
    const root = tab('root');
    const child = tab('child');
    root.runtime!.closing = true;
    const tabs = [root, child];

    expect(validateParentCandidate(tabs, child, root)).toBe(false);
    expect(validateParentCandidate(tabs, root)).toBe(false);
  });

  it('rejects stale and missing candidate references', () => {
    const root = tab('root');
    const child = tab('child');
    const outsider = tab('outsider');
    const tabs = [root, child];

    expect(validateParentCandidate(tabs, child, 'gone')).toBe(false);
    expect(validateParentCandidate(tabs, child, undefined)).toBe(false);
    expect(validateParentCandidate(tabs, undefined)).toBe(false);
    expect(validateParentCandidate(tabs, child, outsider)).toBe(false);
  });
});
