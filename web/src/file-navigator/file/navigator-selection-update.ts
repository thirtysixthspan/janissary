import type { FileNavigatorRestoreHint, FileNavigatorRow } from '@shared/protocol';
import {
  EMPTY_SELECTION,
  reconcileSelection,
  selectionFromRestore,
  type focusHintStatus,
  type FileNavigatorSelection,
} from './navigator-selection';

type FocusHintStatus = ReturnType<typeof focusHintStatus>;

export type FocusHintOutcome = 'pending' | 'applied' | 'dropped';

type SelectionUpdate = {
  rowsBefore: FileNavigatorRow[];
  rows: FileNavigatorRow[];
  rootChanged: boolean;
  pendingRestore: FileNavigatorRestoreHint | undefined;
  focusStatus: FocusHintStatus;
};

function replacesSelection(hint: FileNavigatorRestoreHint): boolean {
  return hint.cursor !== undefined && hint.anchor !== undefined && hint.selected !== undefined;
}

export function selectionAfterUpdate(
  current: FileNavigatorSelection,
  { rowsBefore, rows, rootChanged, pendingRestore, focusStatus }: SelectionUpdate,
): FileNavigatorSelection {
  const base = rootChanged ? EMPTY_SELECTION : reconcileSelection(current, rowsBefore, rows);
  if (!pendingRestore || focusStatus === 'pending' || focusStatus === 'dropped') return base;

  if (focusStatus === 'ready' || rootChanged || replacesSelection(pendingRestore)) {
    return selectionFromRestore(pendingRestore, rows, base);
  }

  // A partial hint keeps the parts it doesn't name, so it goes onto the selection as it was and the
  // result is reconciled. Reconciling first would move a hidden anchor to the old cursor's
  // replacement row instead of to the cursor the hint names.
  return reconcileSelection(selectionFromRestore(pendingRestore, rows, current), rowsBefore, rows);
}

export function focusHintOutcome(status: FocusHintStatus): FocusHintOutcome | undefined {
  if (status === 'none') return undefined;
  return status === 'ready' ? 'applied' : status;
}
