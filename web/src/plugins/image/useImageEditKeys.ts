import { useEffect } from 'react';

// A plugin tab stays mounted while hidden, so the undo chords consult the host's `active` flag
// rather than assuming this editor is the one on screen.
export function useImageEditKeys(active: boolean, undo: () => void, redo: () => void) {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'z' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    globalThis.addEventListener('keydown', onKey);
    return () => { globalThis.removeEventListener('keydown', onKey); };
  }, [active, redo, undo]);
}
