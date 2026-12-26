import { useEffect, useRef } from 'react';
import type React from 'react';

// The marker the bundled extension posts under when Cmd+R is pressed inside an embedded page — must
// match `chrome-extension/page-keys.js`'s `RELOAD_SOURCE` constant.
const RELOAD_SOURCE = 'janissary-page-reload';

// Whether a message came from this frame or from one nested inside it. `parent` is readable across
// origins, and a top-level window is its own parent.
function isFromFrame(source: MessageEventSource | null, frame: Window | null | undefined): boolean {
  if (!source || !frame || !('parent' in source)) return false;
  let current: Window = source;
  while (current !== frame) {
    if (current.parent === current) return false;
    current = current.parent;
  }
  return true;
}

// Reloads the tab's page when Cmd+R was pressed inside it, where the app cannot see the key. The reload
// replaces the frame that held focus, so focus moves to the new one, identified by `frameKey`.
export function usePageReloadRequest(
  iframeRef: React.RefObject<HTMLIFrameElement | null>,
  frameKey: number,
  reload: () => void,
): void {
  const refocusRef = useRef(false);

  useEffect(() => {
    function handleMessage(event: MessageEvent): void {
      const data = event.data as { source?: unknown } | null;
      if (data?.source !== RELOAD_SOURCE) return;
      if (!isFromFrame(event.source, iframeRef.current?.contentWindow)) return;
      refocusRef.current = true;
      reload();
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [iframeRef, reload]);

  useEffect(() => {
    if (!refocusRef.current) return;
    refocusRef.current = false;
    iframeRef.current?.focus();
  }, [iframeRef, frameKey]);
}
