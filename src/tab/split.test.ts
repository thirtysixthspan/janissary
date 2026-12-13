import { describe, expect, it } from 'vitest';
import type { Tab } from './types.js';
import { centerPane } from './placement.js';
import { tabRuntime } from './runtime.js';
import { moveToOtherPane } from './split.js';

function tab(label: string, extra: Partial<Tab> = {}): Tab {
  return {
    label, dotColor: '#fff', number: 1, group: 1, groupColor: '#fff',
    log: [], cmdHistory: [], cmdHistoryIdx: -1, scrollOffset: 0, ...extra,
  };
}

function nested(label: string, incarnation: string, parentIncarnation?: string, extra: Partial<Tab> = {}): Tab {
  const created = tab(label, { ...extra, ...(parentIncarnation !== undefined && { parentIncarnation }) });
  tabRuntime(created).incarnation = incarnation;
  return created;
}

describe('moveToOtherPane', () => {
  it('creates a split and restores the most recent eligible tab on the left', () => {
    const result = moveToOtherPane(
      [tab('one'), tab('two'), tab('three')], 'three', 'three', undefined, ['one', 'two'],
    );
    expect(result?.tabs.find((item) => item.label === 'three')?.pane).toBe('right');
    expect(result?.activeLabel).toBe('three');
    expect(result?.secondaryLabel).toBe('two');
  });

  it('does not split a single center tab', () => {
    expect(moveToOtherPane([tab('one')], 'one', 'one', undefined, [])).toBeUndefined();
  });

  it('moves right to left and preserves a selection in the source pane', () => {
    const result = moveToOtherPane(
      [tab('left'), tab('right', { pane: 'right' }), tab('other-right', { pane: 'right' })],
      'right', 'right', 'left', ['other-right'],
    );
    expect(centerPane(result!.tabs.find((item) => item.label === 'right')!)).toBe('left');
    expect(result?.secondaryLabel).toBe('other-right');
  });

  it('collapses and normalizes when the source pane becomes empty', () => {
    const result = moveToOtherPane(
      [tab('left'), tab('right', { pane: 'right' })], 'right', 'right', 'left', [],
    );
    expect(result?.tabs.every((item) => item.pane === undefined)).toBe(true);
    expect(result?.secondaryLabel).toBeUndefined();
  });

  it('moves a descendant named branch together and returns the displayed descendant active', () => {
    const tabs = [
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation'),
      nested('grandchild', 'grandchild-incarnation', 'child-incarnation'),
      tab('other'),
    ];
    const result = moveToOtherPane(tabs, 'child', 'child', undefined, ['other']);
    expect(result?.tabs.filter((item) => item.label !== 'other').every((item) => item.pane === 'right')).toBe(true);
    expect(result?.tabs.find((item) => item.label === 'other')?.pane).toBeUndefined();
    expect(result?.activeLabel).toBe('child');
    expect(result?.secondaryLabel).toBe('other');
  });

  it('consolidates a branch spanning both panes into the named destination', () => {
    const tabs = [
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation', { pane: 'right' }),
      tab('other-left'),
      tab('other-right', { pane: 'right' }),
    ];
    const toggled = moveToOtherPane(tabs, 'root', 'other-left', 'child', []);
    expect(toggled?.tabs.find((item) => item.label === 'root')?.pane).toBe('right');
    expect(toggled?.tabs.find((item) => item.label === 'child')?.pane).toBe('right');
    expect(toggled?.activeLabel).toBe('child');

    const explicit = moveToOtherPane(tabs, 'root', 'other-left', 'child', [], 'left');
    expect(centerPane(explicit!.tabs.find((item) => item.label === 'root')!)).toBe('left');
    expect(centerPane(explicit!.tabs.find((item) => item.label === 'child')!)).toBe('left');
    expect(explicit?.activeLabel).toBe('child');
  });

  it('refuses a new split for a lone hierarchy', () => {
    const tabs = [
      nested('root', 'root-incarnation'),
      nested('child', 'child-incarnation', 'root-incarnation'),
      nested('grandchild', 'grandchild-incarnation', 'child-incarnation'),
    ];
    expect(moveToOtherPane(tabs, 'child', 'root', undefined, [])).toBeUndefined();
    expect(moveToOtherPane(tabs, 'root', 'root', undefined, [])).toBeUndefined();
  });

  it('collapses when the branch empties its source pane', () => {
    const tabs = [
      tab('left-active'),
      nested('root', 'root-incarnation', undefined, { pane: 'right' }),
      nested('child', 'child-incarnation', 'root-incarnation', { pane: 'right' }),
    ];
    const result = moveToOtherPane(tabs, 'child', 'left-active', 'root', []);
    expect(result?.tabs.every((item) => item.pane === undefined)).toBe(true);
    expect(result?.activeLabel).toBe('root');
    expect(result?.secondaryLabel).toBeUndefined();
  });

  it('keeps an ineligible branch member in its placement and refuses an ineligible named descendant', () => {
    const tabs = [
      nested('root', 'root-incarnation', undefined, { pane: 'right' }),
      nested('child', 'child-incarnation', 'root-incarnation', { pane: 'right', dock: 'left' }),
      tab('other-right', { pane: 'right' }),
      tab('other-left'),
    ];
    const result = moveToOtherPane(tabs, 'root', 'other-left', 'other-right', []);
    expect(result?.tabs.find((item) => item.label === 'root')?.pane).toBeUndefined();
    expect(result?.tabs.find((item) => item.label === 'child')?.pane).toBe('right');
    expect(moveToOtherPane(tabs, 'child', 'other-left', 'other-right', [])).toBeUndefined();
  });

  it.each([
    ['missing', {}],
    ['docked', { dock: 'left' as const }],
    ['monitor', { view: 'monitor' as const }],
    ['notifications', { view: 'notifications' as const }],
  ])('rejects %s targets', (_name, extra) => {
    const tabs = [tab('one'), tab('target', extra)];
    expect(moveToOtherPane(tabs, _name === 'missing' ? 'nope' : 'target', 'one', undefined, [])).toBeUndefined();
  });
});
