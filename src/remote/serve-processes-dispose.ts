import type { E2EBrowserHandle } from '../browser/e2e-server.js';
import type { HarnessDetection } from './serve-processes-detect.js';
import type { BrowserHandle } from './serve-processes-types.js';
import { releaseSqlStore } from './serve-sql.js';

export type DisposableProcessEntry = {
  frame: { id: string };
  detection?: HarnessDetection;
  browser?: { close: () => void };
};

// The close-once handle over a spawned browser. The PTY-throw path and the entry's disposal both
// go through it, so a browser is never closed twice or stranded.
export function browserHandle(handle: E2EBrowserHandle | undefined): BrowserHandle {
  if (handle === undefined) return undefined;
  let live: E2EBrowserHandle | undefined = handle;
  return { close: () => { live?.close(); live = undefined; } };
}

export function disposeProcessResources(entry: DisposableProcessEntry): void {
  entry.detection?.dispose();
  entry.detection = undefined;
  entry.browser?.close();
  entry.browser = undefined;
  releaseSqlStore(entry.frame.id);
}
