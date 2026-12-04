import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { StatementSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initMemoryDirectory } from './directory.js';
import {
  getAllRecords,
  getMatchingRecords,
  getRecord,
  insertRecord,
  removeRecord,
  searchRecords,
  updateRecord,
  type NewRecord,
  type RecordUpdate,
  type SearchHit,
} from './records.js';
import { closeMemoryStore, openMemoryStore, runInTransaction, type MemoryStoreHandle } from './store.js';

const ID = '3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b';
const FIRST = '2026-01-02T03:04:05.000Z';
const SECOND = '2026-02-03T04:05:06.000Z';

let projectDir: string;
let handle: MemoryStoreHandle;

function newRecord(overrides: Partial<NewRecord> = {}): NewRecord {
  return { title: 'Title', content: 'Content', refs: [], identifiers: '', created: FIRST, updated: FIRST, ...overrides };
}

function updateOf(id: number, overrides: Partial<RecordUpdate> = {}): RecordUpdate {
  return { id, title: 'Title', content: 'Content', refs: [], identifiers: '', updated: SECOND, ...overrides };
}

function write<T>(work: () => T): T {
  return runInTransaction(handle, true, work);
}

function read<T>(work: () => T): T {
  return runInTransaction(handle, false, work);
}

function add(overrides: Partial<NewRecord> = {}): number {
  return write(() => insertRecord(handle, newRecord(overrides)));
}

function search(match: string, limit = 10): SearchHit[] {
  return read(() => searchRecords(handle, match, limit));
}

function rowOf(id: number): Record<string, unknown> | undefined {
  return handle.database.prepare('SELECT * FROM records WHERE id = ?').get(id);
}

beforeEach(() => {
  projectDir = mkdtempSync(path.join(tmpdir(), 'janus-memory-records-'));
  initMemoryDirectory(projectDir);
  handle = openMemoryStore(ID);
});

afterEach(() => {
  try {
    closeMemoryStore(handle);
  } catch {
    // Already closed by the test.
  }
  rmSync(projectDir, { recursive: true, force: true });
});

describe('insertRecord and getRecord', () => {
  it('round-trips title, content, and refs without an id key', () => {
    const id = add({ title: 'A title', content: 'Some content', refs: ['src/a.ts', 'src/b.ts'] });
    const record = read(() => getRecord(handle, id));
    expect(record).toEqual({
      title: 'A title',
      content: 'Some content',
      refs: ['src/a.ts', 'src/b.ts'],
      created: FIRST,
      updated: FIRST,
    });
    expect(record).not.toHaveProperty('id');
  });

  it('stores an empty title when none is given', () => {
    const id = add({ title: undefined });
    expect(read(() => getRecord(handle, id))?.title).toBe('');
  });

  it('stores refs as a JSON array and refs_text joined by single spaces', () => {
    const id = add({ refs: ['src/a.ts', 'src/b.ts'] });
    const row = rowOf(id);
    expect(row?.refs).toBe('["src/a.ts","src/b.ts"]');
    expect(row?.refs_text).toBe('src/a.ts src/b.ts');
  });

  it('sets created and updated to the timestamps passed', () => {
    const id = add();
    expect(rowOf(id)).toMatchObject({ created: FIRST, updated: FIRST });
  });

  it('returns ascending numeric ids', () => {
    const first = add();
    const second = add();
    expect(typeof first).toBe('number');
    expect(second).toBe(first + 1);
  });

  it('returns undefined for a missing id', () => {
    expect(read(() => getRecord(handle, 999))).toBeUndefined();
  });
});

describe('updateRecord', () => {
  it('writes every column, keeps created, and moves the index to the new words', () => {
    const id = add({ title: 'oldtitle', content: 'oldcontent', refs: ['oldref'], identifiers: 'oldident' });
    const changed = write(() =>
      updateRecord(handle, updateOf(id, { title: 'newtitle', content: 'newcontent', refs: ['newref'], identifiers: 'newident' })),
    );
    expect(changed).toBe(true);
    expect(rowOf(id)).toMatchObject({
      title: 'newtitle',
      content: 'newcontent',
      refs: '["newref"]',
      refs_text: 'newref',
      identifiers: 'newident',
      created: FIRST,
      updated: SECOND,
    });
    for (const old of ['oldtitle', 'oldcontent', 'oldref', 'oldident']) expect(search(old)).toEqual([]);
    for (const fresh of ['newtitle', 'newcontent', 'newref', 'newident']) {
      expect(search(fresh).map((hit) => hit.id)).toEqual([id]);
    }
  });

  it('returns false for a missing id', () => {
    expect(write(() => updateRecord(handle, updateOf(999)))).toBe(false);
  });

  it('clears refs with an empty array', () => {
    const id = add({ refs: ['oldref'] });
    write(() => updateRecord(handle, updateOf(id, { refs: [] })));
    expect(rowOf(id)).toMatchObject({ refs: '[]', refs_text: '' });
    expect(search('oldref')).toEqual([]);
  });

  it('leaves the second value after two sequential updates', () => {
    const id = add();
    write(() => updateRecord(handle, updateOf(id, { content: 'firstvalue' })));
    write(() => updateRecord(handle, updateOf(id, { content: 'secondvalue' })));
    expect(read(() => getRecord(handle, id))?.content).toBe('secondvalue');
    expect(search('firstvalue')).toEqual([]);
    expect(search('secondvalue')).toHaveLength(1);
  });
});

describe('removeRecord', () => {
  it('deletes the row and its index entry', () => {
    const id = add({ content: 'uniqueword' });
    expect(write(() => removeRecord(handle, id))).toBe(true);
    expect(rowOf(id)).toBeUndefined();
    expect(search('uniqueword')).toEqual([]);
  });

  it('returns false for a missing id', () => {
    expect(write(() => removeRecord(handle, 999))).toBe(false);
  });

  it('never gives a removed record id to a later record', () => {
    add();
    const second = add();
    write(() => removeRecord(handle, second));
    const third = add();
    expect(third).toBeGreaterThan(second);
    expect(read(() => getRecord(handle, second))).toBeUndefined();
  });
});

describe('searchRecords', () => {
  it('finds a term that is only in identifiers', () => {
    const id = add({ title: 'Other', content: 'Other', identifiers: 'validatequestionargs validate question args' });
    expect(search('question').map((hit) => hit.id)).toEqual([id]);
  });

  it('finds a quoted path that is only in refs_text', () => {
    const id = add({ title: 'Other', content: 'Other', refs: ['src/mcp/handler.ts#createHandler'] });
    expect(search('"src/mcp/handler.ts"').map((hit) => hit.id)).toEqual([id]);
  });

  it('ranks a title match above a refs match above a content match', () => {
    const contentId = add({ title: 'tt', content: 'zebra bb cc', refs: ['rr'] });
    const refsId = add({ title: 'tt', content: 'aa bb cc', refs: ['zebra'] });
    const titleId = add({ title: 'zebra', content: 'aa bb cc', refs: ['rr'] });
    expect(search('zebra').map((hit) => hit.id)).toEqual([titleId, refsId, contentId]);
  });

  it('applies the limit it receives in rank order', () => {
    for (let index = 0; index < 5; index += 1) add({ title: 'tt', content: 'zebra bb cc' });
    const titleId = add({ title: 'zebra', content: 'aa bb cc' });
    const hits = search('zebra', 2);
    expect(hits).toHaveLength(2);
    expect(hits[0]?.id).toBe(titleId);
  });

  it('returns hits with exactly the five keys and no content', () => {
    add({ title: 'Heading', content: 'zebra here', refs: ['src/a.ts'] });
    const [hit] = search('zebra');
    expect(new Set(Object.keys(hit ?? {}))).toEqual(new Set(['id', 'title', 'refs', 'updated', 'snippet']));
    expect(hit?.refs).toEqual(['src/a.ts']);
    expect(hit).not.toHaveProperty('content');
  });

  it('cuts the snippet to at most 32 words of the content with an ellipsis', () => {
    const words = Array.from({ length: 200 }, (_, index) => `w${index + 1}`);
    words[100] = 'needle';
    add({ title: 'tt', content: words.join(' ') });
    const [hit] = search('needle');
    const snippet = hit?.snippet ?? '';
    expect(snippet).toContain('…');
    const pieces = snippet.replaceAll('…', ' ').split(/\s+/).filter((piece) => piece !== '');
    expect(pieces.length).toBeLessThanOrEqual(32);
    expect(pieces).toContain('needle');
    for (const piece of pieces) expect(words).toContain(piece);
  });

  it('returns an empty array when nothing matches, on a populated and an empty store', () => {
    expect(search('zebra')).toEqual([]);
    add({ content: 'something else' });
    expect(search('zebra')).toEqual([]);
  });
});

describe('full-row export reads', () => {
  it('returns the six fields in get order with the same values as getRecord', () => {
    const id = add({ title: 'Alpha', content: 'zebra body', refs: ['src/a.ts'] });
    const [exported] = read(() => getAllRecords(handle));
    expect(Object.keys(exported ?? {})).toEqual(['id', 'title', 'content', 'refs', 'created', 'updated']);
    expect(exported).toEqual({ id, title: 'Alpha', content: 'zebra body', refs: ['src/a.ts'], created: FIRST, updated: FIRST });
    expect(read(() => getRecord(handle, id))).toEqual({
      title: 'Alpha',
      content: 'zebra body',
      refs: ['src/a.ts'],
      created: FIRST,
      updated: FIRST,
    });
  });

  it('returns every record in ascending id order', () => {
    for (const content of ['first', 'second', 'third']) add({ content });
    expect(read(() => getAllRecords(handle)).map((record) => record.id)).toEqual([1, 2, 3]);
  });

  it('returns [] from both reads when there are no rows', () => {
    expect(read(() => getAllRecords(handle))).toEqual([]);
    expect(read(() => getMatchingRecords(handle, 'zebra'))).toEqual([]);
    add({ content: 'something else' });
    expect(read(() => getMatchingRecords(handle, 'zebra'))).toEqual([]);
  });

  it('ranks a title match above a content match', () => {
    const contentId = add({ title: 'tt', content: 'zebra bb cc' });
    const titleId = add({ title: 'zebra', content: 'aa bb cc' });
    expect(read(() => getMatchingRecords(handle, 'zebra')).map((record) => record.id)).toEqual([titleId, contentId]);
  });

  it('breaks equal search ranks by ascending id', () => {
    const ids = Array.from({ length: 6 }, () => add({ title: 'sameword', content: 'sameword' }));
    expect(read(() => getMatchingRecords(handle, 'sameword')).map((record) => record.id)).toEqual(ids);
  });

  it('prepares one filtered statement in the FTS join and binds the match once', () => {
    add({ title: 'zebra', content: 'zebra body' });
    add({ content: 'other content' });
    const prepare = vi.spyOn(handle.database, 'prepare');
    const all = vi.spyOn(StatementSync.prototype, 'all');
    expect(read(() => getMatchingRecords(handle, 'zebra'))).toHaveLength(1);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(prepare).toHaveBeenCalledWith(expect.stringContaining('records_fts JOIN records ON records.id = records_fts.rowid'));
    expect(all).toHaveBeenCalledTimes(1);
    expect(all).toHaveBeenCalledWith('zebra');
  });

  it('raises the malformed-references error for a corrupt filtered row', () => {
    const id = add({ content: 'zebra', refs: ['src/a.ts'] });
    handle.database.prepare('UPDATE records SET refs = ? WHERE id = ?').run('not json', id);
    expect(() => read(() => getMatchingRecords(handle, 'zebra'))).toThrow('A stored record has malformed references.');
  });
});

describe('malformed stored rows', () => {
  const BLOB = new Uint8Array([1, 2, 3]);
  const MALFORMED_REFS = 'A stored record has malformed references.';

  function corrupt(column: string, value: string | Uint8Array): number {
    const id = add({ content: 'zebra', refs: ['src/a.ts'] });
    handle.database.prepare(`UPDATE records SET ${column} = ? WHERE id = ?`).run(value, id);
    return id;
  }

  describe.each([
    ['text that is not JSON', 'not json'],
    ['JSON that is not an array', '{}'],
    ['an array holding a non-string', '[1]'],
    ['a value that is not text', BLOB],
  ])('references column holding %s', (_label, value) => {
    it('makes getRecord throw the malformed-references error', () => {
      const id = corrupt('refs', value);
      expect(() => read(() => getRecord(handle, id))).toThrow(MALFORMED_REFS);
    });

    it('makes searchRecords throw the malformed-references error', () => {
      corrupt('refs', value);
      expect(() => search('zebra')).toThrow(MALFORMED_REFS);
    });
  });

  it.each(['title', 'content', 'created', 'updated'])('makes getRecord throw when the %s column is not text', (column) => {
    const id = corrupt(column, BLOB);
    expect(() => read(() => getRecord(handle, id))).toThrow(`A stored record has a malformed ${column}.`);
  });

  it.each(['title', 'updated'])('makes searchRecords throw when the %s column is not text', (column) => {
    corrupt(column, BLOB);
    expect(() => search('zebra')).toThrow(`A stored record has a malformed ${column}.`);
  });
});
