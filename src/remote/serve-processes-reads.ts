import type { ScreenCapture } from '../harness/screen.js';
import type { RemoteProcessState } from './protocol-frames.js';
import type { Entry } from './serve-processes-types.js';
import { spawnFrameState } from './process-state.js';

// Read-only projections of the far-side process table: what the table still holds, what one
// harness has captured, its busy snapshot, and whether a scheduled resume was delivered. Kept
// beside the table rather than inside it so serve-processes.ts stays under the file-size limit.

export function processStates(entries: Map<string, Entry>): RemoteProcessState[] {
  return [...entries.values()].map(({ frame, store, child }) => ({
    ...spawnFrameState(frame, store),
    ...(child !== undefined && { runId: child.runId, title: child.title, caller: child.caller }),
  }));
}

export function latestCaptureOf(entries: Map<string, Entry>, id: string): ScreenCapture | undefined {
  return entries.get(id)?.detection?.latestCapture();
}

export function busyStatesOf(entries: Map<string, Entry>): Array<{ id: string; busy: boolean; unread: boolean }> {
  return [...entries].flatMap(([id, entry]) => entry.detection === undefined ? [] : [{ id, ...entry.detection.snapshot() }]);
}

export function resumeDeliveredTo(entries: Map<string, Entry>, id: string): void {
  entries.get(id)?.detection?.delivered();
}
