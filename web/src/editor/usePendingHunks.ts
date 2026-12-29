import { useRef, useState, type RefObject } from 'react';
import type { SuggestHunk } from '@shared/protocol';
import type { EditorState } from './model';
import { applyHunk } from './suggestDiff';
import type { EditorSuggestApi, PendingSuggest } from './useEditorSuggest';

type PendingHunks = Pick<EditorSuggestApi, 'pending' | 'acceptHunk' | 'declineHunk'> & {
  pendingRef: RefObject<PendingSuggest | null>;
  openPending: (hunks: SuggestHunk[]) => void;
};

// Owns the set of suggested changes under review and resolves them one at a time, reporting whether
// any was accepted once the last one is resolved. The ref changes with the state, not at the next
// render, so a second click in the same moment sees the change as already resolved.
export function usePendingHunks(
  replace: (s: EditorState) => void,
  onAllResolved: (acceptedAny: boolean) => void,
): PendingHunks {
  const [pending, setPending] = useState<PendingSuggest | null>(null);
  const pendingRef = useRef<PendingSuggest | null>(null);

  const setPendingBoth = (p: PendingSuggest | null) => { pendingRef.current = p; setPending(p); };

  const openPending = (hunks: SuggestHunk[]) => {
    setPendingBoth({ hunks: hunks.map((hunk) => ({ hunk, resolved: false })), acceptedAny: false });
  };

  // Marks one hunk resolved, or finalizes the whole set once no unresolved hunk remains. A call
  // against an already-resolved or out-of-range index is a no-op.
  const resolveHunk = (index: number, accepted: boolean) => {
    const p = pendingRef.current;
    if (!p || index < 0 || index >= p.hunks.length || p.hunks[index].resolved) return;
    const acceptedAny = p.acceptedAny || accepted;
    const hunks = p.hunks.map((entry, i) => (i === index ? { ...entry, resolved: true } : entry));
    if (hunks.some((entry) => !entry.resolved)) { setPendingBoth({ ...p, hunks, acceptedAny }); return; }
    setPendingBoth(null);
    onAllResolved(acceptedAny);
  };

  // A hunk whose anchor no longer matches is dropped: no buffer write, so no undo step either.
  const acceptHunk = (state: EditorState, index: number) => {
    const p = pendingRef.current;
    if (!p || index < 0 || index >= p.hunks.length || p.hunks[index].resolved) return;
    const applied = applyHunk(state, p.hunks[index].hunk);
    if (applied) replace(applied);
    resolveHunk(index, applied !== null);
  };

  // Declining never changes the buffer, so it writes nothing to it.
  const declineHunk = (_state: EditorState, index: number) => {
    resolveHunk(index, false);
  };

  return { pending, pendingRef, openPending, acceptHunk, declineHunk };
}
