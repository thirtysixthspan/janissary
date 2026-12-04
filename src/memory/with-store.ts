import { errorText } from '../error-text.js';
import { messageBus } from '../bus.js';
import { closeMemoryStore, openMemoryStore, runInTransaction, type MemoryStoreHandle } from './store.js';

function closeReportingFailure(handle: MemoryStoreHandle, memory: string): void {
  try {
    closeMemoryStore(handle);
  } catch (error) {
    process.stderr.write(`Memory store ${memory} could not be closed: ${errorText(error)}\n`);
  }
}

export function withMemoryStore<T>(memory: string, write: boolean, work: (handle: MemoryStoreHandle) => T): T {
  const handle = openMemoryStore(memory);
  try {
    return runInTransaction(handle, write, () => work(handle));
  } finally {
    closeReportingFailure(handle, memory);
    messageBus.emit('memory', { type: 'store-ready', memory });
  }
}
