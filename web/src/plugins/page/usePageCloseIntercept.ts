import { useEffect } from 'react';

// Keyboard events inside a cross-origin iframe never reach the host's window listener, so Cmd+W
// would close the browser window instead of this tab. The browser-level close is intercepted here
// and turned back into closing the tab the shortcut was aimed at.
export function usePageCloseIntercept(active: boolean, close: () => void): void {
  useEffect(() => {
    if (!active) return;
    let reEntryGuard = false;
    const onBeforeUnload = (e: Event) => {
      if (reEntryGuard) return;
      reEntryGuard = true;
      e.preventDefault();
      close();
    };
    globalThis.addEventListener('beforeunload', onBeforeUnload);
    return () => globalThis.removeEventListener('beforeunload', onBeforeUnload);
  }, [active, close]);
}
