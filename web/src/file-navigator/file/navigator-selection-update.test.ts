import { describe, expect, it } from 'vitest';
import type { FileNavigatorRestoreHint, FileNavigatorRow } from '@shared/protocol';
import type { FileNavigatorSelection } from './navigator-selection';
import { focusHintOutcome, selectionAfterUpdate } from './navigator-selection-update';

const rows = (paths: string[]): FileNavigatorRow[] =>
  paths.map((path) => ({ path, name: path.split('/').at(-1)!, depth: path.split('/').length - 1, dir: !path.includes('.') }));

// Every case collapses `dir`, which hides the cursor and the anchor. Reconciling alone moves both to
// `dir` and leaves only `z.txt` selected.
const rowsBefore = rows(['dir', 'dir/a.txt', 'dir/b.txt', 'z.txt']);
const rowsAfter = rows(['dir', 'z.txt']);
const current: FileNavigatorSelection = {
  cursor: 'dir/b.txt',
  anchor: 'dir/a.txt',
  selected: new Set(['dir/a.txt', 'dir/b.txt', 'z.txt']),
};
const reconciled: FileNavigatorSelection = { cursor: 'dir', anchor: 'dir', selected: new Set(['z.txt']) };
const empty: FileNavigatorSelection = { cursor: null, anchor: null, selected: new Set() };

type Update = Parameters<typeof selectionAfterUpdate>[1];

const update = (parts: Partial<Update>): Update => ({
  rowsBefore, rows: rowsAfter, rootChanged: false, pendingRestore: undefined, focusStatus: 'none', ...parts,
});

describe('selectionAfterUpdate without a hint', () => {
  it('reconciles the selection with the new rows', () => {
    expect(selectionAfterUpdate(current, update({}))).toEqual(reconciled);
  });

  it('empties the selection on a root change, even where a selected path is still a row', () => {
    expect(selectionAfterUpdate(current, update({ rootChanged: true }))).toEqual(empty);
  });
});

describe('selectionAfterUpdate with a focus hint that is not applied', () => {
  const pendingRestore: FileNavigatorRestoreHint = {
    revision: 1, focus: true, cursor: 'later.txt', anchor: 'later.txt', selected: ['later.txt', 'dir'],
  };

  it.each(['pending', 'dropped'] as const)('only reconciles while the hint is %s', (focusStatus) => {
    expect(selectionAfterUpdate(current, update({ pendingRestore, focusStatus }))).toEqual(reconciled);
  });

  it.each(['pending', 'dropped'] as const)('empties the selection on a root change while the hint is %s', (focusStatus) => {
    expect(selectionAfterUpdate(current, update({ pendingRestore, focusStatus, rootChanged: true }))).toEqual(empty);
  });
});

describe('selectionAfterUpdate with a hint to apply', () => {
  it('applies a ready focus hint over the reconciled selection', () => {
    const pendingRestore: FileNavigatorRestoreHint = { revision: 1, focus: true, cursor: 'z.txt' };
    expect(selectionAfterUpdate(current, update({ pendingRestore, focusStatus: 'ready' })))
      .toEqual({ cursor: 'z.txt', anchor: 'dir', selected: new Set(['z.txt']) });
  });

  it.each(['none', 'ready'] as const)('applies a hint with status %s over an empty selection on a root change', (focusStatus) => {
    const pendingRestore: FileNavigatorRestoreHint = { revision: 1, cursor: 'z.txt' };
    expect(selectionAfterUpdate(current, update({ pendingRestore, focusStatus, rootChanged: true })))
      .toEqual({ cursor: 'z.txt', anchor: null, selected: new Set() });
  });

  it('leaves a cleared anchor null when the hint replaces the whole selection', () => {
    const pendingRestore: FileNavigatorRestoreHint = { revision: 1, cursor: 'z.txt', anchor: null, selected: [] };
    expect(selectionAfterUpdate(current, update({ pendingRestore })))
      .toEqual({ cursor: 'z.txt', anchor: null, selected: new Set() });
  });

  it('keeps an anchor that is still visible when a partial hint names only the cursor', () => {
    const pendingRestore: FileNavigatorRestoreHint = { revision: 1, cursor: 'z.txt' };
    expect(selectionAfterUpdate({ ...current, anchor: 'dir' }, update({ pendingRestore })))
      .toEqual({ cursor: 'z.txt', anchor: 'dir', selected: new Set(['z.txt']) });
  });

  it.each<{ missing: string; hint: Omit<FileNavigatorRestoreHint, 'revision'>; expected: FileNavigatorSelection }>([
    {
      missing: 'cursor',
      hint: { anchor: null, selected: [] },
      expected: { cursor: 'dir', anchor: 'dir', selected: new Set() },
    },
    {
      missing: 'anchor',
      hint: { cursor: 'z.txt', selected: [] },
      expected: { cursor: 'z.txt', anchor: 'z.txt', selected: new Set() },
    },
    {
      missing: 'selected rows',
      hint: { cursor: 'z.txt', anchor: null },
      expected: { cursor: 'z.txt', anchor: 'z.txt', selected: new Set(['z.txt']) },
    },
  ])('resets the anchor to the resulting cursor when a partial hint leaves out the $missing', ({ hint, expected }) => {
    expect(selectionAfterUpdate(current, update({ pendingRestore: { revision: 1, ...hint } }))).toEqual(expected);
  });
});

describe('focusHintOutcome', () => {
  it.each([
    { status: 'pending', outcome: 'pending' },
    { status: 'ready', outcome: 'applied' },
    { status: 'dropped', outcome: 'dropped' },
    { status: 'none', outcome: undefined },
  ] as const)('records $outcome for a hint with status $status', ({ status, outcome }) => {
    expect(focusHintOutcome(status)).toBe(outcome);
  });
});
