import { describe, expect, it } from 'vitest';
import { makeTab } from './index.js';
import { findExistingTabGroup, resolveTabGroup, tabGroupName } from './groups.js';

describe('tab group identity', () => {
  it('uses the first matching name and its original color for both lookups', () => {
    const tabs = [
      makeTab('one', '#111', 1, [], [], undefined, 4, '#444', 'Review'),
      makeTab('two', '#222', 2, [], [], undefined, 7, '#777', 'REVIEW'),
    ];
    const expected = { id: 4, name: 'Review', color: '#444' };
    expect(findExistingTabGroup(tabs, 'review')).toEqual(expected);
    expect(resolveTabGroup(tabs, 'review', undefined, '#555')).toEqual(expected);
  });

  it('matches a padded ID before a name with the same digits', () => {
    const tabs = [
      makeTab('one', '#111', 1, [], [], undefined, 7, '#777', '004'),
      makeTab('two', '#222', 2, [], [], undefined, 4, '#444', 'Review'),
    ];
    const expected = { id: 4, name: 'Review', color: '#444' };
    expect(findExistingTabGroup(tabs, '004')).toEqual(expected);
    expect(resolveTabGroup(tabs, '004', undefined, '#555')).toEqual(expected);
  });

  it.each(['0', '9007199254740992'])('rejects invalid ID %s even when a group has that name', (selector) => {
    const tabs = [makeTab('one', '#111', 1, [], [], undefined, 4, '#444', selector)];
    expect(findExistingTabGroup(tabs, selector)).toBeUndefined();
    expect(() => resolveTabGroup(tabs, selector, undefined, '#555')).toThrow('group id must be a positive integer');
  });

  it('accepts the largest safe group ID', () => {
    const tabs = [makeTab('one', '#111', 1, [], [], undefined, Number.MAX_SAFE_INTEGER, '#444', 'Review')];
    expect(findExistingTabGroup(tabs, '9007199254740991')).toEqual({
      id: Number.MAX_SAFE_INTEGER, name: 'Review', color: '#444',
    });
  });

  it('rejects an empty selector in existing group lookup', () => {
    const tabs = [makeTab('one', '#111', 1, [], [], undefined, 4, '#444', '')];
    expect(findExistingTabGroup(tabs, '')).toBeUndefined();
  });

  it('retains an explicit empty name when creating a group directly', () => {
    expect(resolveTabGroup([], '', undefined, '#555')).toEqual({ id: 2, name: '', color: '#555' });
  });

  it('names group 1 launch and gives other numeric groups a stable generated name', () => {
    expect(tabGroupName(makeTab('janus', '#111'))).toBe('launch');
    expect(tabGroupName(makeTab('review', '#222', 2, [], [], undefined, 7))).toBe('group-7');
  });

  it('inherits the creator group when no selector is given', () => {
    const creator = makeTab('janus', '#111');
    creator.groupName = 'launch';
    expect(resolveTabGroup([creator], undefined, creator, '#222')).toEqual({
      id: 1, name: 'launch', color: creator.groupColor,
    });
  });

  it('finds a named group without regard to case', () => {
    const tab = makeTab('review', '#222', 2, [], [], undefined, 4, '#444', 'Review');
    expect(resolveTabGroup([tab], 'review', undefined, '#555')).toEqual({
      id: 4, name: 'Review', color: '#444',
    });
  });

  it('finds a group by ID and creates an unknown numeric group with a generated name', () => {
    const tab = makeTab('review', '#222', 2, [], [], undefined, 4, '#444', 'Review');
    expect(resolveTabGroup([tab], '4', undefined, '#555')).toEqual({ id: 4, name: 'Review', color: '#444' });
    expect(resolveTabGroup([tab], '9', undefined, '#555')).toEqual({ id: 9, name: 'group-9', color: '#555' });
  });

  it('creates a new named group with the next available ID', () => {
    const tabs = [
      makeTab('janus', '#111'), makeTab('review', '#222', 2, [], [], undefined, 7),
    ];
    expect(resolveTabGroup(tabs, 'feature', undefined, '#333')).toEqual({
      id: 8, name: 'feature', color: '#333',
    });
  });

  it('rejects zero and unsafe numeric IDs', () => {
    expect(() => resolveTabGroup([], '0', undefined, '#111')).toThrow('group id must be a positive integer');
    expect(() => resolveTabGroup([], '9007199254740992', undefined, '#111')).toThrow('group id must be a positive integer');
  });
});
