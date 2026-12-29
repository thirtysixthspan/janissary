// Client logic for the in-editor persona-suggestion surface (see product/specs/editor-tab.md
// "In-editor persona suggestions"): fetching the persona list and firing a single-shot query from
// the ephemeral agent query line (useSuggestQueryLine), whose reply opens the pending hunks
// (usePendingHunks).
// Kept out of EditorTab.tsx (Decision 12 of the plan) to stay under the 200-line file cap,
// mirroring the existing useEditor/useEditorMouse/useEditorSync/useSyntaxHighlight hooks.

import { useEffect, useRef, useState } from 'react';
import type { EditorState } from './model';
import { toText } from './model';
import type { JanusClient } from '../shared/ws/ws';
import { parseSuggestRequest } from './suggest-request';
import type { KeyAction } from './keys';
import type { PendingHunk } from './editor-rows';
import { usePendingHunks } from './usePendingHunks';
import { useSuggestQueryLine } from './useSuggestQueryLine';

export type PendingSuggest = {
  hunks: PendingHunk[];
  acceptedAny: boolean;
};

// The ephemeral, non-buffer query line: its own single-line EditorState (reusing model.ts, not the
// buffer's), paired with the buffer line index it renders inline at (Decision 2).
export type QueryLine = { anchorLine: number; state: EditorState };

export type EditorSuggestApi = {
  personas: string[];
  pending: PendingSuggest | null;
  firingLine: string | null;
  noSuggestionLine: string | null;
  queryLine: QueryLine | null;
  // Whether the query line's status pill holds keyboard focus (via Tab), so Enter fires the
  // request instead of moving within the query text.
  pillFocused: boolean;
  setPillFocused: (focused: boolean) => void;
  // Which surface keyboard input (and its caret) currently targets — lets the query line stay
  // open while the buffer is edited, and vice versa, instead of one exclusively owning all input.
  focusTarget: 'buffer' | 'query';
  setFocusTarget: (target: 'buffer' | 'query') => void;
  openQueryLine: (anchorLine: number) => void;
  closeQueryLine: () => void;
  setQueryLineState: (s: EditorState) => void;
  // Moves focus (and the caret) from the query line into the buffer, landing on the buffer line
  // just past the query's anchor in the direction the cursor left the query (`dir`), at `col`.
  // A no-op when there is no buffer line in that direction (the anchor sits at the document edge).
  exitQueryToBuffer: (dir: -1 | 1, col: number, bufferState: EditorState) => void;
  // Moves focus (and the caret) from the buffer into the query line, landing on the query's first
  // line when entering from above (`dir` 1, moving down) or its last line when entering from below
  // (`dir` -1, moving up), at `col`.
  enterQueryFromBuffer: (dir: -1 | 1, col: number) => void;
  // Applies a symbolic key action (see keys.ts) to the query line's own text, undo, and kill
  // state — the same dispatch the buffer uses, so the query line's keybindings match it.
  applyQueryAction: (action: KeyAction, pageLines: number) => void;
  fireOnLine: (bufferState: EditorState) => void;
  acceptHunk: (state: EditorState, index: number) => void;
  declineHunk: (state: EditorState, index: number) => void;
};

export function useEditorSuggest(
  client: JanusClient,
  url: string,
  setState: (s: EditorState) => void,
  // Accepting a hunk goes through this undo-recording swap rather than `setState`, so the change
  // is its own undo step; `setState` is left for cursor moves that are not edits.
  replace: (s: EditorState) => void,
  onSave: () => void = () => {},
): EditorSuggestApi {
  const [personas, setPersonas] = useState<string[]>([]);
  const [firingLine, setFiringLine] = useState<string | null>(null);
  const [noSuggestionLine, setNoSuggestionLine] = useState<string | null>(null);
  const firingRef = useRef(false);
  const firingCancelledRef = useRef(false);
  const { queryLineRef, closeQueryLine: clearQueryLine, ...query } = useSuggestQueryLine(setState, onSave);

  // Cancels a request in progress before clearing the query line, so its reply is dropped.
  const closeQueryLine = () => {
    if (firingRef.current) firingCancelledRef.current = true;
    clearQueryLine();
  };

  // Closes the query line only if at least one hunk was accepted (Decision 8); otherwise it stays
  // open with its text intact so it can be edited and retried.
  const { pendingRef, openPending, ...review } = usePendingHunks(replace, (acceptedAny) => {
    if (acceptedAny) closeQueryLine();
  });

  useEffect(() => {
    void client.request({ method: 'editorPersonas', params: {} }).then((res) => {
      setPersonas(res.ok ? res.value.names : []);
    }).catch(() => setPersonas([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- persona discovery is intentionally fetched once per mounted editor
  }, []);

  // Fires the `editorSuggest` query from the ephemeral query text (now possibly several lines,
  // one per Shift+Enter), priming it with the live buffer (Decision 2: the buffer never contains
  // the request). A second request while one is already pending, or with no open query line, is
  // ignored (Decision 8).
  const fireOnLine = (bufferState: EditorState) => {
    const q = queryLineRef.current;
    if (pendingRef.current || firingRef.current || !q) return;
    const queryText = toText(q.state);
    const request = parseSuggestRequest(queryText, personas);
    if (!request) return;
    firingRef.current = true;
    setFiringLine(queryText);
    const settle = () => {
      firingRef.current = false;
      setFiringLine(null);
      firingCancelledRef.current = false;
    };
    void client.request({
      method: 'editorSuggest',
      params: { url, persona: request.persona, content: toText(bufferState), prompt: request.prompt },
    }).then((res) => {
      if (firingCancelledRef.current) return;
      const hunks = res.ok ? res.value.hunks : [];
      // Empty hunks/failure is already surfaced via a notification server-side (Decision 10); the
      // query line stays open with its text intact and no pending panel opens.
      if (hunks.length > 0) openPending(hunks);
      else setNoSuggestionLine(queryText);
    }).catch(() => {
      if (!firingCancelledRef.current) setNoSuggestionLine(queryText);
    }).finally(settle);
  };

  return { ...query, ...review, personas, firingLine, noSuggestionLine, closeQueryLine, fireOnLine };
}
