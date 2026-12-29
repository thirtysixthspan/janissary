import { useRef, useState, type RefObject } from 'react';
import type { EditorState } from './model';
import { clampPos } from './model';
import { applyKeyAction, type EditSurface } from './applyKeyAction';
import type { KeyAction } from './keys';
import { UndoBuffer } from './undo';
import type { EditorSuggestApi, QueryLine } from './useEditorSuggest';

type SuggestQueryLine = Pick<
  EditorSuggestApi,
  | 'queryLine' | 'pillFocused' | 'setPillFocused' | 'focusTarget' | 'setFocusTarget'
  | 'openQueryLine' | 'closeQueryLine' | 'setQueryLineState'
  | 'exitQueryToBuffer' | 'enterQueryFromBuffer' | 'applyQueryAction'
> & { queryLineRef: RefObject<QueryLine | null> };

const emptyQueryState = (): EditorState => ({ lines: ['>'], cursor: { line: 0, col: 1 }, anchor: null });

// Owns the ephemeral agent query line: its text, its own undo and kill buffers, and whether it, its
// status pill, or the buffer holds the keyboard.
export function useSuggestQueryLine(
  setBufferState: (s: EditorState) => void,
  onSave: () => void,
): SuggestQueryLine {
  const [queryLine, setQueryLine] = useState<QueryLine | null>(null);
  const [pillFocused, setPillFocused] = useState(false);
  const [focusTarget, setFocusTarget] = useState<'buffer' | 'query'>('buffer');
  const queryLineRef = useRef<QueryLine | null>(null);
  const queryUndo = useRef(new UndoBuffer()).current;
  const queryKill = useRef({ text: '' }).current;
  queryLineRef.current = queryLine;

  const openQueryLine = (anchorLine: number) => {
    queryUndo.clear();
    setQueryLine({ anchorLine, state: emptyQueryState() });
    setPillFocused(false);
    setFocusTarget('query');
  };
  const closeQueryLine = () => {
    setQueryLine(null);
    setPillFocused(false);
    setFocusTarget('buffer');
  };
  const setQueryLineState = (s: EditorState) => { setQueryLine((q) => (q ? { ...q, state: s } : q)); };

  const queryLineSurface: EditSurface = {
    getState: () => queryLineRef.current?.state ?? null,
    setState: setQueryLineState,
    undo: queryUndo,
    kill: queryKill,
    onSave,
  };
  const applyQueryAction = (action: KeyAction, pageLines: number) => {
    applyKeyAction(queryLineSurface, action, pageLines);
  };

  const exitQueryToBuffer = (dir: -1 | 1, col: number, bufferState: EditorState) => {
    const q = queryLineRef.current;
    if (!q) return;
    const target = q.anchorLine + dir;
    if (target < 0 || target >= bufferState.lines.length) return;
    setFocusTarget('buffer');
    setBufferState({ ...bufferState, cursor: clampPos(bufferState.lines, { line: target, col }), anchor: null, goalCol: undefined });
  };

  const enterQueryFromBuffer = (dir: -1 | 1, col: number) => {
    const q = queryLineRef.current;
    if (!q) return;
    const line = dir === 1 ? 0 : q.state.lines.length - 1;
    setFocusTarget('query');
    setQueryLineState({ ...q.state, cursor: clampPos(q.state.lines, { line, col }), anchor: null, goalCol: undefined });
  };

  return {
    queryLine, queryLineRef, pillFocused, setPillFocused, focusTarget, setFocusTarget,
    openQueryLine, closeQueryLine, setQueryLineState, exitQueryToBuffer, enterQueryFromBuffer,
    applyQueryAction,
  };
}
