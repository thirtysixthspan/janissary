import { useEffect, useRef, type RefObject } from 'react';
import { useLatestRef } from '../shared/useLatestRef';
import type { Pos } from './model';
import { keepCaretRowVisible } from './scroll';

export function useEditorCaretScroll(
  active: boolean,
  cursor: Pos | undefined,
  requestedLine: number | undefined,
  bodyRef: RefObject<HTMLElement | null>,
  caretRef: RefObject<HTMLElement | null>,
): void {
  const initialScrollDone = useRef(false);
  const lastCursorRef = useRef<Pos | null>(null);
  const requestedLineRef = useLatestRef(requestedLine);
  const line = cursor?.line;
  const col = cursor?.col;
  useEffect(() => {
    if (!active || line === undefined || col === undefined) return;
    if (!initialScrollDone.current) {
      initialScrollDone.current = true;
      lastCursorRef.current = { line, col };
      caretRef.current?.scrollIntoView({ block: requestedLineRef.current === undefined ? 'nearest' : 'center' });
      return;
    }
    // Reactivating the tab re-runs this effect even when the cursor hasn't moved since it was
    // last visible; only scroll when the cursor position actually changed, so returning to a tab
    // never overrides a scroll position the user set deliberately while it was inactive.
    const last = lastCursorRef.current;
    const moved = !last || last.line !== line || last.col !== col;
    lastCursorRef.current = { line, col };
    // The whole screen row the caret lands on comes into view with it, not just the caret's own box:
    // a row is taller than the caret, so bounding the caret alone leaves the line it is on clipped
    // at the edge the move came from — below the fold, going down.
    if (moved && bodyRef.current && caretRef.current) keepCaretRowVisible(bodyRef.current, caretRef.current);
  }, [active, line, col, bodyRef, caretRef, requestedLineRef]);
}
