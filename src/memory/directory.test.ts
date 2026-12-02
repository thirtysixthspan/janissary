import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import type * as fsSync from 'node:fs';
import type * as fsPromises from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ID = '3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b';
const OTHER_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const DAY_MS = 86_400_000;
const LAUNCHED_AT = Date.parse('2026-06-01T00:00:00Z');

const removals = vi.hoisted(() => ({
  order: [] as string[],
  rejectPath: undefined as string | undefined,
  reverseListing: false,
}));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof fsPromises>();
  return {
    ...actual,
    rm: async (...args: Parameters<typeof actual.rm>) => {
      const target = String(args[0]);
      removals.order.push(target);
      if (target === removals.rejectPath) throw new Error(`EPERM: operation not permitted, rm '${target}'`);
      return actual.rm(...args);
    },
  };
});

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fsSync>();
  return {
    ...actual,
    readdirSync: (...args: Parameters<typeof actual.readdirSync>) => {
      const listing = actual.readdirSync(...args) as fsSync.Dirent[];
      return removals.reverseListing ? listing.toSorted((a, b) => b.name.localeCompare(a.name)) : listing;
    },
  };
});

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'janus-memory-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

// The directory is module state, so each case that needs a fresh (unset) directory loads its own instance.
function loadDirectory() {
  vi.resetModules();
  return import('./directory.js');
}

function makeFile(relative: string, mtimeMs: number = LAUNCHED_AT): string {
  const target = path.join(root, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, 'x');
  utimesSync(target, new Date(mtimeMs), new Date(mtimeMs));
  return target;
}

describe('isMemoryStoreId', () => {
  it('accepts a lowercase 8-4-4-4-12 hex id', async () => {
    const { isMemoryStoreId } = await loadDirectory();
    expect(isMemoryStoreId(ID)).toBe(true);
  });

  it('rejects uppercase hex, wrong lengths, and non-hex characters', async () => {
    const { isMemoryStoreId } = await loadDirectory();
    expect(isMemoryStoreId(ID.toUpperCase())).toBe(false);
    expect(isMemoryStoreId(ID.slice(0, 35))).toBe(false);
    expect(isMemoryStoreId(`${ID}0`)).toBe(false);
    expect(isMemoryStoreId(ID.replace('a', 'g'))).toBe(false);
  });
});

describe('memoryStorePath', () => {
  it('returns the store path under the memory directory after init', async () => {
    const { initMemoryDirectory, memoryStorePath } = await loadDirectory();
    initMemoryDirectory(root);
    expect(memoryStorePath(ID)).toBe(path.join(root, '.janissary', 'memory', `${ID}.sqlite`));
  });

  it('creates no .janissary directory on disk at init', async () => {
    const { initMemoryDirectory } = await loadDirectory();
    initMemoryDirectory(root);
    expect(existsSync(path.join(root, '.janissary'))).toBe(false);
  });

  it('throws for a malformed id', async () => {
    const { initMemoryDirectory, memoryStorePath } = await loadDirectory();
    initMemoryDirectory(root);
    expect(() => memoryStorePath('../escape')).toThrow();
  });

  it('throws when no memory directory has been set', async () => {
    const { memoryStorePath } = await loadDirectory();
    expect(() => memoryStorePath(ID)).toThrow();
  });
});

describe('listMemoryStoreFiles', () => {
  it('returns only regular files named with a well-formed id and .sqlite', async () => {
    const { initMemoryDirectory, listMemoryStoreFiles } = await loadDirectory();
    initMemoryDirectory(root);
    const dir = path.join(root, '.janissary', 'memory');
    const store = makeFile(path.join('.janissary', 'memory', `${ID}.sqlite`));
    makeFile(path.join('.janissary', 'memory', `${ID}.sqlite-wal`));
    makeFile(path.join('.janissary', 'memory', `${ID}.sqlite-shm`));
    makeFile(path.join('.janissary', 'memory', 'notes.sqlite'));
    mkdirSync(path.join(dir, `${OTHER_ID}.sqlite`));

    expect(listMemoryStoreFiles()).toEqual([store]);
  });

  it('returns an empty array when the directory does not exist or is unset', async () => {
    const { initMemoryDirectory, listMemoryStoreFiles } = await loadDirectory();
    expect(listMemoryStoreFiles()).toEqual([]);
    initMemoryDirectory(root);
    expect(listMemoryStoreFiles()).toEqual([]);
  });
});

describe('reapMemoryStores', () => {
  const memoryDir = path.join('.janissary', 'memory');
  const tenDaysOld = LAUNCHED_AT - 10 * DAY_MS;
  const oneDayOld = LAUNCHED_AT - DAY_MS;

  beforeEach(() => {
    removals.order = [];
    removals.rejectPath = undefined;
    removals.reverseListing = false;
  });

  it('deletes store files, WAL, and shared-memory files last modified before the window', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const old = [`${ID}.sqlite`, `${ID}.sqlite-wal`, `${ID}.sqlite-shm`]
      .map((name) => makeFile(path.join(memoryDir, name), tenDaysOld));

    await reapMemoryStores(LAUNCHED_AT, 7);

    for (const file of old) expect(existsSync(file)).toBe(false);
  });

  it('leaves newer store files in place', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const fresh = makeFile(path.join(memoryDir, `${OTHER_ID}.sqlite`), oneDayOld);

    await reapMemoryStores(LAUNCHED_AT, 7);

    expect(existsSync(fresh)).toBe(true);
  });

  it('keeps all three files of a store whose database is older than the window while its WAL is recent', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const files = [
      makeFile(path.join(memoryDir, `${ID}.sqlite`), tenDaysOld),
      makeFile(path.join(memoryDir, `${ID}.sqlite-wal`), oneDayOld),
      makeFile(path.join(memoryDir, `${ID}.sqlite-shm`), tenDaysOld),
    ];

    await reapMemoryStores(LAUNCHED_AT, 7);

    for (const file of files) expect(existsSync(file)).toBe(true);
  });

  it('removes all three files of a store whose files are all older than the window', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const files = [`${ID}.sqlite`, `${ID}.sqlite-wal`, `${ID}.sqlite-shm`]
      .map((name) => makeFile(path.join(memoryDir, name), tenDaysOld));

    await reapMemoryStores(LAUNCHED_AT, 7);

    for (const file of files) expect(existsSync(file)).toBe(false);
  });

  it('does nothing and does not throw when no memory directory has been set', async () => {
    const { reapMemoryStores } = await loadDirectory();
    await expect(reapMemoryStores(LAUNCHED_AT, 7)).resolves.toBeUndefined();
  });

  it('removes the WAL, then the shared-memory, then the main file of a store older than the window', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const wal = makeFile(path.join(memoryDir, `${ID}.sqlite-wal`), tenDaysOld);
    const shm = makeFile(path.join(memoryDir, `${ID}.sqlite-shm`), tenDaysOld);
    const main = makeFile(path.join(memoryDir, `${ID}.sqlite`), tenDaysOld);

    await reapMemoryStores(LAUNCHED_AT, 7);

    expect(removals.order).toEqual([wal, shm, main]);
  });

  it('sweeps stores in name order even when the directory lists them in reverse name order', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    removals.reverseListing = true;
    const otherStore = [`${OTHER_ID}.sqlite-wal`, `${OTHER_ID}.sqlite-shm`, `${OTHER_ID}.sqlite`]
      .map((name) => makeFile(path.join(memoryDir, name), tenDaysOld));
    const idStore = [`${ID}.sqlite-wal`, `${ID}.sqlite-shm`, `${ID}.sqlite`]
      .map((name) => makeFile(path.join(memoryDir, name), tenDaysOld));

    await reapMemoryStores(LAUNCHED_AT, 7);

    expect(removals.order).toEqual([...otherStore, ...idStore]);
  });

  it('stops a store at a failed shared-memory removal and keeps its database and shared-memory files', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const wal = makeFile(path.join(memoryDir, `${ID}.sqlite-wal`), tenDaysOld);
    const shm = makeFile(path.join(memoryDir, `${ID}.sqlite-shm`), tenDaysOld);
    const main = makeFile(path.join(memoryDir, `${ID}.sqlite`), tenDaysOld);
    removals.rejectPath = shm;

    await expect(reapMemoryStores(LAUNCHED_AT, 7)).resolves.toBeUndefined();

    expect(removals.order).toEqual([wal, shm]);
    expect(existsSync(wal)).toBe(false);
    expect(existsSync(shm)).toBe(true);
    expect(existsSync(main)).toBe(true);
  });

  it('removes one store entirely and keeps a second store in the same directory whose WAL is recent', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const first = [`${ID}.sqlite`, `${ID}.sqlite-wal`, `${ID}.sqlite-shm`]
      .map((name) => makeFile(path.join(memoryDir, name), tenDaysOld));
    const second = [
      makeFile(path.join(memoryDir, `${OTHER_ID}.sqlite`), tenDaysOld),
      makeFile(path.join(memoryDir, `${OTHER_ID}.sqlite-wal`), oneDayOld),
    ];

    await reapMemoryStores(LAUNCHED_AT, 7);

    for (const file of first) expect(existsSync(file)).toBe(false);
    for (const file of second) expect(existsSync(file)).toBe(true);
  });

  it('a rejected WAL removal leaves all three files of the store and resolves', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const wal = makeFile(path.join(memoryDir, `${ID}.sqlite-wal`), tenDaysOld);
    const shm = makeFile(path.join(memoryDir, `${ID}.sqlite-shm`), tenDaysOld);
    const main = makeFile(path.join(memoryDir, `${ID}.sqlite`), tenDaysOld);
    removals.rejectPath = wal;

    await expect(reapMemoryStores(LAUNCHED_AT, 7)).resolves.toBeUndefined();

    expect(removals.order).toEqual([wal]);
    for (const file of [wal, shm, main]) expect(existsSync(file)).toBe(true);
  });

  it('a rejected main-file removal keeps only the main file after the WAL and shared-memory are removed', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const wal = makeFile(path.join(memoryDir, `${ID}.sqlite-wal`), tenDaysOld);
    const shm = makeFile(path.join(memoryDir, `${ID}.sqlite-shm`), tenDaysOld);
    const main = makeFile(path.join(memoryDir, `${ID}.sqlite`), tenDaysOld);
    removals.rejectPath = main;

    await expect(reapMemoryStores(LAUNCHED_AT, 7)).resolves.toBeUndefined();

    expect(removals.order).toEqual([wal, shm, main]);
    expect(existsSync(wal)).toBe(false);
    expect(existsSync(shm)).toBe(false);
    expect(existsSync(main)).toBe(true);
  });

  it('a rejected removal in one store still removes a second old store in the same directory', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    // Stores are swept in name order, so OTHER_ID, whose name sorts before ID, is always reached first.
    const failingShm = makeFile(path.join(memoryDir, `${OTHER_ID}.sqlite-shm`), tenDaysOld);
    makeFile(path.join(memoryDir, `${OTHER_ID}.sqlite-wal`), tenDaysOld);
    makeFile(path.join(memoryDir, `${OTHER_ID}.sqlite`), tenDaysOld);
    const second = [`${ID}.sqlite`, `${ID}.sqlite-wal`, `${ID}.sqlite-shm`]
      .map((name) => makeFile(path.join(memoryDir, name), tenDaysOld));
    removals.rejectPath = failingShm;

    await reapMemoryStores(LAUNCHED_AT, 7);

    expect(removals.order).toContain(failingShm);
    for (const file of second) expect(existsSync(file)).toBe(false);
  });

  it('a later sweep after a rejected shared-memory removal removes the remaining files', async () => {
    const { initMemoryDirectory, reapMemoryStores } = await loadDirectory();
    initMemoryDirectory(root);
    const wal = makeFile(path.join(memoryDir, `${ID}.sqlite-wal`), tenDaysOld);
    const shm = makeFile(path.join(memoryDir, `${ID}.sqlite-shm`), tenDaysOld);
    const main = makeFile(path.join(memoryDir, `${ID}.sqlite`), tenDaysOld);
    removals.rejectPath = shm;

    await reapMemoryStores(LAUNCHED_AT, 7);

    expect(existsSync(wal)).toBe(false);
    expect(existsSync(shm)).toBe(true);
    expect(existsSync(main)).toBe(true);

    removals.rejectPath = undefined;
    await reapMemoryStores(LAUNCHED_AT, 7);

    expect(existsSync(shm)).toBe(false);
    expect(existsSync(main)).toBe(false);
  });
});
