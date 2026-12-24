import { useCallback, useLayoutEffect, useRef } from 'react';
import { useDialogKeyboard } from './useDialogKeyboard';

// Shared dialog keyboard wiring, an optional key-yield predicate, and remembered-submit focus behavior.
export function useLaunchDialog(
  onCancel: () => void,
  onCreate: () => void,
  canSubmit: boolean,
  hadRemembered: boolean,
  yieldsKey?: (event: KeyboardEvent) => boolean,
) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);

  const cancel = useCallback(() => onCancel(), [onCancel]);
  const create = useCallback(() => onCreate(), [onCreate]);

  useDialogKeyboard(dialogRef, (e) => {
    if (yieldsKey?.(e)) return;
    if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (canSubmit) create(); }
  });

  // A layout effect, so that a late focus never pulls the user out of a field they have already moved
  // to. It stays below `useDialogKeyboard`, whose own layout effect focuses the dialog element first.
  useLayoutEffect(() => {
    if (hadRemembered) submitButtonRef.current?.focus();
  }, [hadRemembered]);

  return { dialogRef, submitButtonRef, cancel, create };
}
