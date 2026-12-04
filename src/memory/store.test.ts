import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as FsModule from 'node:fs';
import type * as SchemaModule from './schema.js';
import { messageBus } from '../bus.js';
import { initMemoryDirectory, memoryStorePath } from './directory.js';
import {
  closeMemoryStore,
  openMemoryStore,
  readMemoryStoreCreated,
  runInTransaction,
  withReadOnlyMemoryStore,
  type MemoryStoreHandle,
} from './store.js';

const schemaFailure = vi.hoisted(() => ({ armed: false, error: new Error('schema creation failed') }));

const chmodFailure = vi.hoisted(() => ({ armed: false }));

const vanishingStore = vi.hoisted(() => ({ armed: false }));

vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal<typeof FsModule>();
  return {
    ...original,
    chmodSync: (...args: Parameters<typeof FsModule.chmodSync>): void => {
      if (chmodFailure.armed) throw new Error('chmod refused');
      original.chmodSync(...args);
    },
    statSync: ((...args: Parameters<typeof FsModule.statSync>) => {
      const info = original.statSync(...args);
      if (vanishingStore.armed && typeof args[0] === 'string') {
        vanishingStore.armed = false;
        original.rmSync(args[0], { force: true });
      }
      return info;
    }) as typeof FsModule.statSync,
  };
});

vi.mock('./schema.js', async (importOriginal) => {
  const original = await importOriginal<typeof SchemaModule>();
  return {
    ...original,
    createMemorySchema: (database: DatabaseSync): void => {
      original.createMemorySchema(database);
      if (!schemaFailure.armed) return;
      schemaFailure.armed = false;
      throw schemaFailure.error;
    },
  };
});

const ID = '3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b';
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

let projectDir: string;
let handles: MemoryStoreHandle[];

function open(id = ID): MemoryStoreHandle {
  const handle = openMemoryStore(id);
  handles.push(handle);
  return handle;
}

function modeOf(target: string): number {
  return statSync(target).mode & 0o777;
}

function rows(handle: MemoryStoreHandle, sql: string): Record<string, unknown>[] {
  return handle.database.prepare(sql).all();
}

function insertRecord(handle: MemoryStoreHandle): void {
  handle.database
    .prepare(
      `INSERT INTO records (title, content, refs, refs_text, identifiers, created, updated)
       VALUES ('t', 'c', '[]', '', '', 'x', 'x')`,
    )
    .run();
}

beforeEach(() => {
  projectDir = mkdtempSync(path.join(tmpdir(), 'janus-memory-store-'));
  initMemoryDirectory(projectDir);
  handles = [];
  schemaFailure.armed = false;
  chmodFailure.armed = false;
  vanishingStore.armed = false;
});

afterEach(() => {
  messageBus.clear();
  vi.restoreAllMocks();
  for (const handle of handles) {
    try {
      handle.database.close();
    } catch {
      // Already closed by the test.
    }
  }
  rmSync(projectDir, { recursive: true, force: true });
});

describe('openMemoryStore', () => {
  it('creates the store file for a new well-formed id', () => {
    const handle = open();
    expect(memoryStorePath(ID)).toBe(path.join(projectDir, '.janissary', 'memory', `${ID}.sqlite`));
    expect(existsSync(memoryStorePath(ID))).toBe(true);
    closeMemoryStore(handle);
  });

  it('uses WAL mode and a 5000 ms busy timeout', () => {
    const handle = open();
    expect(rows(handle, 'PRAGMA journal_mode')[0]).toEqual({ journal_mode: 'wal' });
    expect(rows(handle, 'PRAGMA busy_timeout')[0]).toEqual({ timeout: 5000 });
  });

  it('writes one meta row with an ISO 8601 UTC creation time', () => {
    const handle = open();
    const meta = rows(handle, 'SELECT id, created FROM meta');
    expect(meta).toHaveLength(1);
    expect(meta[0]?.id).toBe(1);
    expect(meta[0]?.created).toMatch(ISO_UTC);
  });

  it('leaves the meta row and rank setting unchanged on a second open', () => {
    const first = open();
    const meta = rows(first, 'SELECT * FROM meta');
    const config = rows(first, 'SELECT * FROM records_fts_config');
    closeMemoryStore(first);
    const second = open();
    expect(rows(second, 'SELECT * FROM meta')).toEqual(meta);
    expect(rows(second, 'SELECT * FROM records_fts_config')).toEqual(config);
  });

  it('creates the memory directory readable by its owner only', () => {
    closeMemoryStore(open());
    expect(modeOf(path.dirname(memoryStorePath(ID)))).toBe(0o700);
  });

  it('creates the store file readable by its owner only', () => {
    closeMemoryStore(open());
    expect(modeOf(memoryStorePath(ID))).toBe(0o600);
  });

  it('gives the -wal and -shm files of an open connection the same owner-only mode', () => {
    const handle = open();
    insertRecord(handle);
    const filePath = memoryStorePath(ID);
    expect(modeOf(`${filePath}-wal`)).toBe(0o600);
    expect(modeOf(`${filePath}-shm`)).toBe(0o600);
  });

  it('tightens a pre-created looser directory and store file to owner-only on open', () => {
    const filePath = memoryStorePath(ID);
    mkdirSync(path.dirname(filePath), { recursive: true });
    chmodSync(path.dirname(filePath), 0o755);
    writeFileSync(filePath, '');
    chmodSync(filePath, 0o644);
    const handle = open();
    insertRecord(handle);
    expect(rows(handle, 'SELECT id FROM records')).toHaveLength(1);
    expect(modeOf(path.dirname(filePath))).toBe(0o700);
    expect(modeOf(filePath)).toBe(0o600);
    expect(modeOf(`${filePath}-wal`)).toBe(0o600);
  });

  it('does not follow a symlink at the store path and leaves its target mode unchanged', () => {
    const filePath = memoryStorePath(ID);
    const target = path.join(projectDir, 'target.sqlite');
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(target, '');
    chmodSync(target, 0o644);
    symlinkSync(target, filePath);
    closeMemoryStore(open());
    expect(modeOf(target)).toBe(0o644);
  });

  it('opens a looser store file normally when the mode change is refused', () => {
    const filePath = memoryStorePath(ID);
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, '');
    chmodSync(filePath, 0o644);
    chmodFailure.armed = true;
    const handle = open();
    chmodFailure.armed = false;
    insertRecord(handle);
    expect(rows(handle, 'SELECT id FROM records')).toHaveLength(1);
    expect(modeOf(filePath)).toBe(0o644);
  });

  it('throws for a malformed id before creating any directory', () => {
    expect(() => openMemoryStore('not-an-id')).toThrow('Not a memory store id');
    expect(existsSync(path.join(projectDir, '.janissary'))).toBe(false);
  });

  it('closes the connection and rethrows when the file is not a database', () => {
    const filePath = memoryStorePath(ID);
    openMemoryStore(ID).database.close();
    writeFileSync(filePath, 'not a database file, not a database file');
    const close = vi.spyOn(DatabaseSync.prototype, 'close');
    expect(() => openMemoryStore(ID)).toThrow();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('rolls back the schema when the first open fails during schema creation', () => {
    schemaFailure.armed = true;
    expect(() => openMemoryStore(ID)).toThrow(schemaFailure.error);
    const check = new DatabaseSync(memoryStorePath(ID));
    expect(check.prepare('SELECT name FROM sqlite_master').all()).toEqual([]);
    check.close();
    expect(rows(open(), 'SELECT id FROM meta')).toHaveLength(1);
  });

  it('rolls back the schema when the first open fails recording the creation time', () => {
    const failure = new Error('creation time failed');
    const toISOString = vi.spyOn(Date.prototype, 'toISOString').mockImplementationOnce(() => {
      throw failure;
    });
    expect(() => openMemoryStore(ID)).toThrow(failure);
    expect(toISOString).toHaveBeenCalledTimes(1);
    const check = new DatabaseSync(memoryStorePath(ID));
    expect(check.prepare('SELECT name FROM sqlite_master').all()).toEqual([]);
    check.close();
    expect(rows(open(), 'SELECT id FROM meta')).toHaveLength(1);
  });
});

describe('runInTransaction', () => {
  it('returns the work value and commits', () => {
    const handle = open();
    const result = runInTransaction(handle, true, () => {
      insertRecord(handle);
      return 'done';
    });
    expect(result).toBe('done');
    expect(rows(handle, 'SELECT id FROM records')).toHaveLength(1);
  });

  it('runs a read transaction', () => {
    const handle = open();
    expect(runInTransaction(handle, false, () => rows(handle, 'SELECT id FROM records'))).toEqual([]);
  });

  it('rolls back and rethrows the same error when the work throws', () => {
    const handle = open();
    const failure = new Error('boom');
    expect(() =>
      runInTransaction(handle, true, () => {
        insertRecord(handle);
        throw failure;
      }),
    ).toThrow(failure);
    expect(rows(handle, 'SELECT id FROM records')).toEqual([]);
    expect(handle.database.isTransaction).toBe(false);
  });
});

describe('withReadOnlyMemoryStore', () => {
  it('returns undefined for a well-formed id with no store and creates no directory or file', () => {
    const events: unknown[] = [];
    messageBus.on('memory', 'store-ready', (event) => {
      events.push(event);
    });
    expect(withReadOnlyMemoryStore(ID, (store) => store.database)).toBeUndefined();
    expect(existsSync(path.dirname(memoryStorePath(ID)))).toBe(false);
    expect(existsSync(memoryStorePath(ID))).toBe(false);
    expect(events).toEqual([]);
  });

  it('runs work in a read transaction and closes the file without a readiness event', () => {
    const handle = open();
    insertRecord(handle);
    closeMemoryStore(handle);
    const events: unknown[] = [];
    messageBus.on('memory', 'store-ready', (event) => {
      events.push(event);
    });
    const close = vi.spyOn(DatabaseSync.prototype, 'close');
    expect(
      withReadOnlyMemoryStore(ID, (store) => {
        expect(store.database.isTransaction).toBe(true);
        return rows(store, 'SELECT title FROM records');
      }),
    ).toEqual([{ title: 't' }]);
    expect(events).toEqual([]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('treats a store that vanishes between the probe and the open as absent', () => {
    closeMemoryStore(open());
    vanishingStore.armed = true;
    expect(withReadOnlyMemoryStore(ID, () => 'never')).toBeUndefined();
    expect(existsSync(memoryStorePath(ID))).toBe(false);
  });

  it('propagates a database error that is not a missing file', () => {
    const filePath = memoryStorePath(ID);
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, 'this is plain text, not a database, and it is long enough to read');
    expect(() => withReadOnlyMemoryStore(ID, (store) => rows(store, 'SELECT name FROM sqlite_master'))).toThrow();
  });

  it('closes the read-only handle when the work throws', () => {
    closeMemoryStore(open());
    const failure = new Error('read failed');
    const close = vi.spyOn(DatabaseSync.prototype, 'close');
    expect(() =>
      withReadOnlyMemoryStore(ID, () => {
        throw failure;
      }),
    ).toThrow(failure);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('closeMemoryStore', () => {
  it('leaves the store file with no -wal or -shm file', () => {
    const handle = open();
    insertRecord(handle);
    closeMemoryStore(handle);
    expect(readdirSync(path.dirname(memoryStorePath(ID)))).toEqual([`${ID}.sqlite`]);
  });

  it('keeps the store readable through another open connection after one closes', () => {
    const first = open();
    const second = open();
    insertRecord(first);
    closeMemoryStore(second);
    expect(rows(first, 'SELECT title FROM records')).toEqual([{ title: 't' }]);
    closeMemoryStore(first);
    const reopened = open();
    expect(rows(reopened, 'SELECT title FROM records')).toEqual([{ title: 't' }]);
    closeMemoryStore(reopened);
  });
});

describe('readMemoryStoreCreated', () => {
  it('returns the stored creation time', () => {
    const handle = open();
    const created = rows(handle, 'SELECT created FROM meta')[0]?.created;
    closeMemoryStore(handle);
    expect(readMemoryStoreCreated(memoryStorePath(ID))).toBe(created);
  });

  it('returns undefined for a missing path and creates nothing', () => {
    const missing = path.join(projectDir, 'missing.sqlite');
    expect(readMemoryStoreCreated(missing)).toBeUndefined();
    expect(existsSync(missing)).toBe(false);
  });

  it('reads a file that holds only a meta table without creating a records table', () => {
    const filePath = path.join(projectDir, 'meta-only.sqlite');
    const database = new DatabaseSync(filePath);
    database.exec(`CREATE TABLE meta (id INTEGER PRIMARY KEY, created TEXT NOT NULL)`);
    database.exec(`INSERT INTO meta (id, created) VALUES (1, '2026-11-30T14:02:11.482Z')`);
    database.close();
    expect(readMemoryStoreCreated(filePath)).toBe('2026-11-30T14:02:11.482Z');
    const check = new DatabaseSync(filePath);
    expect(check.prepare(`SELECT name FROM sqlite_master WHERE name = 'records'`).all()).toEqual([]);
    check.close();
  });

  it('returns undefined for a non-SQLite file', () => {
    const filePath = path.join(projectDir, 'plain.sqlite');
    writeFileSync(filePath, 'this is plain text, not a database, and it is long enough to read');
    expect(readMemoryStoreCreated(filePath)).toBeUndefined();
  });

  it('leaves no -wal or -shm file behind on a real store', () => {
    closeMemoryStore(open());
    readMemoryStoreCreated(memoryStorePath(ID));
    expect(readdirSync(path.dirname(memoryStorePath(ID)))).toEqual([`${ID}.sqlite`]);
  });
});
