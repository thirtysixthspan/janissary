import type { HarnessDetection } from './serve-processes-detect.js';
import { releaseSqlStore } from './serve-sql.js';

export type DisposableProcessEntry = {
  frame: { id: string };
  detection?: HarnessDetection;
  browser?: { close: () => void };
};

export function disposeProcessResources(entry: DisposableProcessEntry): void {
  entry.detection?.dispose();
  entry.detection = undefined;
  entry.browser?.close();
  entry.browser = undefined;
  releaseSqlStore(entry.frame.id);
}
