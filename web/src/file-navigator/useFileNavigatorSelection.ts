import { useCallback, useEffect, useRef, useState } from 'react';
import type { FileNavigatorRestoreHint, FileNavigatorRow } from '@shared/protocol';
import { nextInteractionOrder } from '../shared/interaction-order';
import { publishNavigatorSelection } from './file/navigator-selection-registry';
import { siblingSelection } from './file/navigator-siblings';
import {
  EMPTY_SELECTION,
  focusHintStatus,
  normalizeOperationPaths,
  rangeSelection,
  replaceRenamedPath,
  replaceSelection,
  selectFromPointer,
  type FileNavigatorSelection,
} from './file/navigator-selection';
import { focusHintOutcome, selectionAfterUpdate, type FocusHintOutcome } from './file/navigator-selection-update';

type FocusHintRecord = { revision: number; outcome: FocusHintOutcome };

export function useFileNavigatorSelection(
  rows: FileNavigatorRow[], absoluteRoot: string, label?: string, restore?: FileNavigatorRestoreHint,
) {
  const [state, setState] = useState<FileNavigatorSelection>(EMPTY_SELECTION);
  const [recordedFocus, setRecordedFocus] = useState<FocusHintRecord | undefined>(undefined);
  const previousRows = useRef(rows);
  const previousRoot = useRef(absoluteRoot);
  const appliedRestore = useRef<number | undefined>(undefined);
  const focusOrigin = useRef<{ revision?: number; root: string }>({ root: absoluteRoot });
  const userMoved = useRef(false);
  const lastInteractionOrder = useRef(0);

  const recordFocusOutcome = useCallback((revision: number, outcome: FocusHintOutcome) => {
    setRecordedFocus((current) => current?.revision === revision && current.outcome === outcome
      ? current
      : { revision, outcome });
  }, []);

  useEffect(() => {
    const rootChanged = previousRoot.current !== absoluteRoot;
    const rowsBefore = previousRows.current;
    const pendingRestore = restore && appliedRestore.current !== restore.revision ? restore : undefined;
    if (!rootChanged && rowsBefore === rows && !pendingRestore) return;
    previousRoot.current = absoluteRoot;
    previousRows.current = rows;

    if (pendingRestore?.focus === true && focusOrigin.current.revision !== pendingRestore.revision) {
      focusOrigin.current = { revision: pendingRestore.revision, root: absoluteRoot };
      // A press recorded after the reveal was requested outranks the hint even though it happened
      // before the hint arrived; a press from before the request leaves the reveal in charge.
      userMoved.current = pendingRestore.requestOrder !== undefined
        && lastInteractionOrder.current > pendingRestore.requestOrder;
    }
    const focusStatus = pendingRestore?.focus === true
      ? focusHintStatus(
        pendingRestore, rows, absoluteRoot, focusOrigin.current.root, appliedRestore.current, userMoved.current,
      )
      : 'none';

    setState((current) => selectionAfterUpdate(current, {
      rowsBefore, rows, rootChanged, pendingRestore, focusStatus,
    }));
    if (!pendingRestore) return;
    if (focusStatus !== 'pending') appliedRestore.current = pendingRestore.revision;
    const outcome = focusHintOutcome(focusStatus);
    if (outcome) recordFocusOutcome(pendingRestore.revision, outcome);
  }, [absoluteRoot, recordFocusOutcome, restore, rows]);

  // Publish into the registry `ws.ts` answers a `collect-tree-state` request from, and drop this
  // navigator's entry when it unmounts.
  const unregisterSelection = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    if (label === undefined) return;
    unregisterSelection.current = publishNavigatorSelection(label, state);
  }, [label, state]);

  useEffect(() => {
    if (label === undefined) return;
    return () => { unregisterSelection.current?.(); };
  }, [label]);

  const focusHint = restore?.focus === true && recordedFocus?.revision === restore.revision
    ? recordedFocus
    : undefined;

  const dropPendingFocus = useCallback(() => {
    // Every selection transition and row press passes through here, including a press that keeps an
    // already-selected row, so this order is what a later focus hint is judged against.
    lastInteractionOrder.current = nextInteractionOrder();
    if (focusHint?.outcome !== 'pending') return;
    userMoved.current = true;
    recordFocusOutcome(focusHint.revision, 'dropped');
  }, [focusHint, recordFocusOutcome]);

  const replace = useCallback((path: string | null) => {
    dropPendingFocus();
    setState(replaceSelection(path));
  }, [dropPendingFocus]);
  // Shift+Arrow's counterpart to a Shift-click: the range math stays in `rangeSelection`, and an
  // empty selection anchors on the top row so the first shifted arrow behaves like a plain one.
  const extend = useCallback((path: string) => {
    dropPendingFocus();
    setState((current) => rangeSelection(
      current.anchor === null && current.cursor === null
        ? { ...current, cursor: rows[0]?.path ?? null }
        : current,
      rows,
      path,
    ));
  }, [dropPendingFocus, rows]);
  const selectSiblings = useCallback(() => {
    dropPendingFocus();
    setState((current) => siblingSelection(current, rows));
  }, [dropPendingFocus, rows]);
  const pointer = useCallback((
    path: string,
    shiftKey: boolean,
    toggleKey: boolean,
  ): FileNavigatorSelection => {
    dropPendingFocus();
    const next = selectFromPointer(state, rows, path, shiftKey, toggleKey);
    setState(next);
    return next;
  }, [dropPendingFocus, rows, state]);
  const rename = useCallback((oldPath: string, newPath: string) => {
    setState((current) => replaceRenamedPath(current, oldPath, newPath));
  }, []);

  return {
    ...state,
    focusHint,
    dropPendingFocus,
    replace,
    extend,
    selectSiblings,
    pointer,
    rename,
    operationPaths: normalizeOperationPaths(rows, state.selected),
  };
}
