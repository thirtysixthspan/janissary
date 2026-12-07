import { releaseSqlStore } from './serve-sql.js';
import type { Entry } from './serve-processes-types.js';
import type { RemoteProcessState, ServerFrame } from './protocol-frames.js';

// Drop one process's memory store and answer with the new process inventory. Kept beside the table
// so serve-processes.ts stays under the file-size limit, exactly as the read projections are.
export function clearEntryStore(
  entries: Map<string, Entry>,
  id: string,
  send: (frame: ServerFrame) => void,
  states: () => RemoteProcessState[],
): void {
  const entry = entries.get(id);
  if (entry?.store === undefined) return;
  delete entry.store;
  releaseSqlStore(id);
  send({ type: 'session-state-result', processes: states() });
}
