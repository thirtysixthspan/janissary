import { closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { OWNER_ONLY_FILE_MODE } from '../atomic-write.js';
import { memoryStorePath } from './directory.js';
import { createMemorySchema, hasRecordsTable } from './schema.js';

const BUSY_TIMEOUT_MS = 5000;
const OWNER_ONLY_DIRECTORY_MODE = 0o700;

export type MemoryStoreHandle = { database: DatabaseSync };

// Runs `work` in one transaction: a write transaction takes the write lock up front, a read one does not.
// Transactions do not nest, so `work` must not start one. A throw rolls everything back and is rethrown as is.
export function runInTransaction<T>(handle: MemoryStoreHandle, write: boolean, work: () => T): T {
  handle.database.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
  try {
    const result = work();
    handle.database.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      handle.database.exec('ROLLBACK');
    } catch {
      // The original error is the one worth reporting.
    }
    throw error;
  }
}

function ensureSchema(handle: MemoryStoreHandle): void {
  runInTransaction(handle, true, () => {
    if (hasRecordsTable(handle.database)) return;
    createMemorySchema(handle.database);
    handle.database.prepare('INSERT INTO meta (id, created) VALUES (1, ?)').run(new Date().toISOString());
  });
}

// Creates the store file readable by its owner only before SQLite opens it, because SQLite gives the `-wal`
// and `-shm` files the main file's mode. A file that already exists is left as it is.
function createOwnerOnlyFile(filePath: string): void {
  try {
    closeSync(openSync(filePath, 'wx', OWNER_ONLY_FILE_MODE));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
}

// Opens a store's file, creating its directory, journal mode, and schema when they are missing. The caller
// closes the handle with `closeMemoryStore` in a `finally`; nothing caches a handle.
// The busy timeout goes in the open options so it is set before any statement runs.
export function openMemoryStore(id: string): MemoryStoreHandle {
  const filePath = memoryStorePath(id);
  mkdirSync(path.dirname(filePath), { recursive: true, mode: OWNER_ONLY_DIRECTORY_MODE });
  createOwnerOnlyFile(filePath);
  const handle: MemoryStoreHandle = { database: new DatabaseSync(filePath, { timeout: BUSY_TIMEOUT_MS }) };
  try {
    handle.database.exec('PRAGMA journal_mode=WAL');
    ensureSchema(handle);
  } catch (error) {
    handle.database.close();
    throw error;
  }
  return handle;
}

// Checkpoints the WAL into the main file before closing. When this is the last open connection to the store,
// the file on disk is complete and no `-wal` or `-shm` file remains. While another connection is open the
// checkpoint cannot truncate the log, so those files stay and belong to the store until the last one closes.
export function closeMemoryStore(handle: MemoryStoreHandle): void {
  try {
    handle.database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } finally {
    handle.database.close();
  }
}

function readCreated(filePath: string): string | undefined {
  const database = new DatabaseSync(filePath, { timeout: BUSY_TIMEOUT_MS });
  try {
    const row = database.prepare('SELECT created FROM meta').get();
    return typeof row?.created === 'string' ? row.created : undefined;
  } finally {
    database.close();
  }
}

// The creation time of an existing store file, read without creating a schema or changing the file.
// A missing path is checked first because opening one creates an empty file. The connection is read-write
// because a read-only one leaves `-wal` and `-shm` files behind. A file that is not a store gives `undefined`.
export function readMemoryStoreCreated(filePath: string): string | undefined {
  if (!existsSync(filePath)) return undefined;
  try {
    return readCreated(filePath);
  } catch {
    return undefined;
  }
}
