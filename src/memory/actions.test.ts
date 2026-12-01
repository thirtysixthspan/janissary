import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as RecordsModule from './records.js';
import type * as StoreModule from './store.js';
import { getMemory, recordMemory, removeMemory, runMemoryAction, updateMemory } from './actions.js';
import { initMemoryDirectory, memoryStorePath } from './directory.js';
import { splitIdentifiers } from './identifiers.js';
import { searchMemory } from './search.js';
import { closeMemoryStore, openMemoryStore, runInTransaction } from './store.js';
import { validateMemoryArgs, type MemoryRequest } from './validate.js';

const hooks = vi.hoisted(() => ({
  afterGet: undefined as (() => void) | undefined,
  afterUpdate: undefined as (() => void) | undefined,
  closeFailure: undefined as Error | undefined,
}));

vi.mock('./store.js', async (importOriginal) => {
  const original = await importOriginal<typeof StoreModule>();
  return {
    ...original,
    closeMemoryStore: (...args: Parameters<typeof StoreModule.closeMemoryStore>) => {
      original.closeMemoryStore(...args);
      const failure = hooks.closeFailure;
      hooks.closeFailure = undefined;
      if (failure) throw failure;
    },
  };
});

vi.mock('./records.js', async (importOriginal) => {
  const original = await importOriginal<typeof RecordsModule>();
  return {
    ...original,
    getRecord: (...args: Parameters<typeof RecordsModule.getRecord>) => {
      const result = original.getRecord(...args);
      const hook = hooks.afterGet;
      hooks.afterGet = undefined;
      hook?.();
      return result;
    },
    updateRecord: (...args: Parameters<typeof RecordsModule.updateRecord>) => {
      const result = original.updateRecord(...args);
      const hook = hooks.afterUpdate;
      hooks.afterUpdate = undefined;
      hook?.();
      return result;
    },
  };
});

const ID = '3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b';
const FIRST = '2026-11-30T14:02:11.482Z';
const LATER = '2026-12-01T09:30:00.000Z';

let projectDir: string;

function record(content: string, extra: { title?: string; refs?: string[] } = {}) {
  return recordMemory({ memory: ID, action: 'record', content, ...extra });
}

function get(id: number) {
  return getMemory({ memory: ID, action: 'get', id });
}

function update(id: number, fields: { title?: string; content?: string; refs?: string[] }) {
  return updateMemory({ memory: ID, action: 'update', id, ...fields });
}

function remove(id: number) {
  return removeMemory({ memory: ID, action: 'remove', id });
}

function stored(id: number): Record<string, unknown> {
  return JSON.parse(get(id).text) as Record<string, unknown>;
}

function readStore<T>(read: (database: DatabaseSync) => T): T {
  const handle = openMemoryStore(ID);
  try {
    return runInTransaction(handle, false, () => read(handle.database));
  } finally {
    closeMemoryStore(handle);
  }
}

function identifiersOfRow(id: number): unknown {
  return readStore((database) => database.prepare('SELECT identifiers FROM records WHERE id = ?').get(id)?.identifiers);
}

function rowCount(): unknown {
  return readStore((database) => database.prepare('SELECT COUNT(*) AS total FROM records').get()?.total);
}

beforeEach(() => {
  projectDir = mkdtempSync(path.join(tmpdir(), 'janus-memory-actions-'));
  initMemoryDirectory(projectDir);
});

afterEach(() => {
  hooks.afterGet = undefined;
  hooks.afterUpdate = undefined;
  hooks.closeFailure = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
  rmSync(projectDir, { recursive: true, force: true });
});

describe('recordMemory and getMemory', () => {
  it('records a title, content, and references and reads them back', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(FIRST));
    const result = record('body text', { title: 'Handler', refs: ['src/a.ts#a', 'src/b.ts#b'] });
    expect(result).toEqual({ text: '{"id":1}', isError: false });
    expect(get(1)).toEqual({
      text: JSON.stringify({
        id: 1,
        title: 'Handler',
        content: 'body text',
        refs: ['src/a.ts#a', 'src/b.ts#b'],
        created: FIRST,
        updated: FIRST,
      }),
      isError: false,
    });
  });

  it('stores an empty title and no references when the request gives none', () => {
    record('body');
    expect(stored(1)).toMatchObject({ title: '', refs: [] });
    expect(get(1).text).toContain('"refs":[]');
  });

  it('computes the identifier column from the title, content, and references', () => {
    record('registers validateQuestionArgs', { title: 'createHandler', refs: ['src/mcp/handler.ts#createHandler'] });
    const expected = splitIdentifiers('createHandler registers validateQuestionArgs src/mcp/handler.ts#createHandler');
    expect(expected).not.toBe('');
    expect(identifiersOfRow(1)).toBe(expected);
  });

  it('sets created and updated to the clock reading', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(FIRST));
    record('body');
    expect(stored(1)).toMatchObject({ created: FIRST, updated: FIRST });
  });

  it('returns the keys in a fixed order', () => {
    record('body');
    expect(Object.keys(stored(1))).toEqual(['id', 'title', 'content', 'refs', 'created', 'updated']);
  });

  it('round-trips 1 MB of mixed ASCII and multi-byte content', () => {
    const content = 'abc é漢字😀 '.repeat(Math.ceil(1_000_000 / 9)).slice(0, 1_000_000);
    record(content);
    const read = stored(1).content as string;
    expect(read.length).toBe(content.length);
    expect(read === content).toBe(true);
  });

  it('shows a record to a second call with the same store id', () => {
    record('first call');
    expect(stored(1)).toMatchObject({ content: 'first call' });
  });
});

describe('updateMemory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(FIRST));
    record('old content', { title: 'Old title', refs: ['one.ts#one'] });
  });

  it('keeps created, sets updated to the later clock, and returns the id', () => {
    vi.setSystemTime(new Date(LATER));
    expect(update(1, { title: 'New title' })).toEqual({ text: '{"id":1}', isError: false });
    expect(stored(1)).toMatchObject({ created: FIRST, updated: LATER });
  });

  it('keeps the content and references when only the title is given', () => {
    update(1, { title: 'New title' });
    expect(stored(1)).toMatchObject({ title: 'New title', content: 'old content', refs: ['one.ts#one'] });
  });

  it('replaces the reference list and clears it with an empty list', () => {
    update(1, { refs: ['two.ts#two', 'three.ts#three'] });
    expect(stored(1).refs).toEqual(['two.ts#two', 'three.ts#three']);
    update(1, { refs: [] });
    expect(stored(1).refs).toEqual([]);
  });

  it('recomputes the identifier column from the merged fields', () => {
    update(1, { title: 'renderWidget', content: 'drawsCanvas' });
    expect(identifiersOfRow(1)).toBe(splitIdentifiers('renderWidget drawsCanvas one.ts#one'));
  });

  it('leaves the second of two sequential updates in the row', () => {
    update(1, { title: 'second' });
    update(1, { title: 'third' });
    expect(stored(1).title).toBe('third');
  });

  it('holds the write lock from its read to its write', () => {
    let probeMessage = '';
    hooks.afterGet = () => {
      const probe = new DatabaseSync(memoryStorePath(ID));
      try {
        probe.exec('BEGIN IMMEDIATE');
        probe.exec('ROLLBACK');
      } catch (error) {
        probeMessage = (error as Error).message;
      } finally {
        probe.close();
      }
    };
    expect(update(1, { title: 'locked in' })).toEqual({ text: '{"id":1}', isError: false });
    expect(probeMessage).toMatch(/database is locked/);
    expect(stored(1).title).toBe('locked in');
  });

  it('rolls back and leaves no log file when the write throws', () => {
    hooks.afterUpdate = () => {
      throw new Error('write failed');
    };
    expect(() => update(1, { title: 'lost', content: 'lost too' })).toThrow('write failed');
    expect(stored(1)).toMatchObject({ title: 'Old title', content: 'old content' });
    expect(existsSync(`${memoryStorePath(ID)}-wal`)).toBe(false);
    expect(existsSync(`${memoryStorePath(ID)}-shm`)).toBe(false);
  });
});

describe('removeMemory', () => {
  it('deletes the record, returns its id, and drops its index entry', () => {
    record('zebra');
    expect(remove(1)).toEqual({ text: '{"id":1}', isError: false });
    expect(get(1)).toEqual({ text: `No memory 1 in store ${ID}.`, isError: true });
    const matches = readStore((database) => database.prepare("SELECT rowid FROM records_fts WHERE records_fts MATCH 'zebra'").all());
    expect(matches).toEqual([]);
  });
});

describe('an absent record', () => {
  it('is reported by get, update, and remove and changes nothing', () => {
    record('kept');
    const before = get(1).text;
    const notFound = { text: `No memory 7 in store ${ID}.`, isError: true };
    expect(get(7)).toEqual(notFound);
    expect(update(7, { title: 'x' })).toEqual(notFound);
    expect(remove(7)).toEqual(notFound);
    expect(rowCount()).toBe(1);
    expect(get(1).text).toBe(before);
  });
});

describe('a failure while closing the store', () => {
  const checkpointFailure = new Error('checkpoint failed');

  function captureStderr() {
    return vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  }

  it('keeps the id a record answers and stores the row', () => {
    const stderr = captureStderr();
    hooks.closeFailure = checkpointFailure;
    expect(record('kept')).toEqual({ text: '{"id":1}', isError: false });
    expect(rowCount()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`Memory store ${ID} could not be closed: checkpoint failed\n`);
  });

  it('keeps the id an update answers and stores the change', () => {
    record('old content', { title: 'Old title' });
    const stderr = captureStderr();
    hooks.closeFailure = checkpointFailure;
    expect(update(1, { title: 'New title' })).toEqual({ text: '{"id":1}', isError: false });
    expect(stored(1).title).toBe('New title');
    expect(stderr).toHaveBeenCalledWith(`Memory store ${ID} could not be closed: checkpoint failed\n`);
  });

  it('rejects with the work error when the close also fails', () => {
    record('old content', { title: 'Old title' });
    const stderr = captureStderr();
    hooks.afterUpdate = () => {
      throw new Error('write failed');
    };
    hooks.closeFailure = checkpointFailure;
    expect(() => update(1, { title: 'lost' })).toThrow('write failed');
    expect(stored(1).title).toBe('Old title');
    expect(stderr).toHaveBeenCalledWith(`Memory store ${ID} could not be closed: checkpoint failed\n`);
  });

  it('keeps the hits a search answers and reports the failure', () => {
    record('findable');
    const stderr = captureStderr();
    hooks.closeFailure = checkpointFailure;
    const result = searchMemory({ memory: ID, action: 'search', query: 'findable' });
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)).toHaveLength(1);
    expect(stderr).toHaveBeenCalledWith(`Memory store ${ID} could not be closed: checkpoint failed\n`);
  });
});

describe('runMemoryAction', () => {
  const OTHER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

  function seed(memory: string): void {
    recordMemory({ memory, action: 'record', content: 'seeded content', title: 'Seed' });
  }

  const requests: Record<MemoryRequest['action'], (memory: string) => MemoryRequest> = {
    record: (memory) => ({ memory, action: 'record', content: 'new content', title: 'New' }),
    search: (memory) => ({ memory, action: 'search', query: 'seeded' }),
    get: (memory) => ({ memory, action: 'get', id: 1 }),
    update: (memory) => ({ memory, action: 'update', id: 1, title: 'Renamed' }),
    remove: (memory) => ({ memory, action: 'remove', id: 1 }),
  };

  const direct = [
    ['record', () => recordMemory({ memory: ID, action: 'record', content: 'new content', title: 'New' })],
    ['search', () => searchMemory({ memory: ID, action: 'search', query: 'seeded' })],
    ['get', () => getMemory({ memory: ID, action: 'get', id: 1 })],
    ['update', () => updateMemory({ memory: ID, action: 'update', id: 1, title: 'Renamed' })],
    ['remove', () => removeMemory({ memory: ID, action: 'remove', id: 1 })],
  ] as const;

  it.each(direct)('routes %s to its function and returns its result unchanged', (action, callDirectly) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(FIRST));
    seed(ID);
    seed(OTHER_ID);
    const expected = callDirectly();
    expect(runMemoryAction(requests[action](OTHER_ID))).toEqual(expected);
  });

  it.each(['record', 'search', 'get', 'update', 'remove'] as const)(
    'has the request checks refuse a malformed store id for %s before any action runs, creating no memory file',
    (action) => {
      expect(validateMemoryArgs(requests[action]('ABC'))).toEqual({ error: 'Invalid memory store id "ABC".' });
      expect(existsSync(path.join(projectDir, '.janissary', 'memory'))).toBe(false);
    },
  );

  it.each([
    ['record', '{"id":1}', false],
    ['get', `No memory 1 in store ${ID}.`, true],
    ['update', `No memory 1 in store ${ID}.`, true],
    ['remove', `No memory 1 in store ${ID}.`, true],
  ] as const)('creates the store on the first %s call for a well-formed id', (action, text, isError) => {
    expect(existsSync(memoryStorePath(ID))).toBe(false);
    expect(runMemoryAction(requests[action](ID))).toEqual({ text, isError });
    expect(existsSync(memoryStorePath(ID))).toBe(true);
  });

  it('creates the store on the first search call and returns []', () => {
    expect(runMemoryAction(requests.search(ID))).toEqual({ text: '[]', isError: false });
    expect(existsSync(memoryStorePath(ID))).toBe(true);
  });
});
