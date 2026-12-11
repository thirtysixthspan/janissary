import { describe, expect, it } from 'vitest';
import { collectNavigatorSelections, publishNavigatorSelection } from './navigator-selection-registry';

describe('navigator selection registry', () => {
  it('leaves a successor selection in place when a previous owner unregisters', () => {
    const unregisterFirst = publishNavigatorSelection('navigator-stale', {
      cursor: 'a',
      anchor: 'a',
      selected: new Set(['a']),
    });
    const unregisterSecond = publishNavigatorSelection('navigator-stale', {
      cursor: 'b',
      anchor: null,
      selected: new Set(['b']),
    });

    unregisterFirst();

    expect(collectNavigatorSelections().filter((record) => record.label === 'navigator-stale')).toEqual([
      { label: 'navigator-stale', cursor: 'b', selected: ['b'] },
    ]);

    unregisterSecond();

    expect(collectNavigatorSelections().filter((record) => record.label === 'navigator-stale')).toEqual([]);
  });

  it('guards per publish even when a successor publishes the same shared selection', () => {
    const shared = { cursor: null, anchor: null, selected: new Set<string>() };
    const unregisterFirst = publishNavigatorSelection('navigator-shared', shared);
    const unregisterSecond = publishNavigatorSelection('navigator-shared', shared);

    unregisterFirst();

    expect(collectNavigatorSelections().filter((record) => record.label === 'navigator-shared')).toEqual([
      { label: 'navigator-shared', selected: [] },
    ]);

    unregisterSecond();

    expect(collectNavigatorSelections().filter((record) => record.label === 'navigator-shared')).toEqual([]);
  });
});
