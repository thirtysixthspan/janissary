import { useEffect } from 'react';
import { useLatestRef } from '../api';

// The tab's own refresh loop: an interval that recomputes the diff while the tab is mounted. The
// tab is in-memory only, so unmounting it stops the loop with it. `send` is held in a ref so it can
// change without restarting the interval.
export function useDiffRefresh(send: () => Promise<unknown>, intervalMs = 1000): void {
  const sendRef = useLatestRef(send);
  useEffect(() => {
    const timer = setInterval(() => { void sendRef.current(); }, intervalMs);
    return () => { clearInterval(timer); };
  }, [intervalMs, sendRef]);
}
