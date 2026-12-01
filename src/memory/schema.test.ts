import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemorySchema, hasRecordsTable } from './schema.js';

let database: DatabaseSync;

function createSchema(): void {
  database.exec('BEGIN IMMEDIATE');
  createMemorySchema(database);
  database.exec('COMMIT');
}

function insertRecord(title: string, identifiers = ''): number {
  const result = database
    .prepare(
      `INSERT INTO records (title, content, refs, refs_text, identifiers, created, updated)
       VALUES (?, 'body', '[]', '', ?, '2026-11-30T14:02:11.482Z', '2026-11-30T14:02:11.482Z')`,
    )
    .run(title, identifiers);
  return Number(result.lastInsertRowid);
}

function matches(column: string, query: string): number[] {
  const rows = database
    .prepare(`SELECT rowid AS id FROM records_fts WHERE records_fts MATCH ? ORDER BY rowid`)
    .all(`${column}:${query}`) as { id: number }[];
  return rows.map((row) => row.id);
}

beforeEach(() => {
  database = new DatabaseSync(':memory:');
});

afterEach(() => {
  database.close();
});

describe('createMemorySchema', () => {
  it('reports the records table only after the schema is created', () => {
    expect(hasRecordsTable(database)).toBe(false);
    createSchema();
    expect(hasRecordsTable(database)).toBe(true);
  });

  it('writes the bm25 rank setting', () => {
    createSchema();
    const row = database.prepare(`SELECT v FROM records_fts_config WHERE k = 'rank'`).get() as { v: string };
    expect(row.v).toBe('bm25(4.0, 1.0, 2.0, 0.5)');
  });

  it('creates the three triggers by name', () => {
    createSchema();
    const rows = database.prepare(`SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name`).all() as {
      name: string;
    }[];
    expect(rows.map((row) => row.name)).toEqual(['records_ad', 'records_ai', 'records_au']);
  });

  it('finds an inserted row by a title word and by a whole identifier', () => {
    createSchema();
    const id = insertRecord('Planning notes', 'fooBarBaz foo bar baz');
    expect(matches('title', 'planning')).toEqual([id]);
    expect(matches('identifiers', 'fooBarBaz')).toEqual([id]);
  });

  it('replaces the index entry when a title changes', () => {
    createSchema();
    const id = insertRecord('Planning notes');
    database.prepare(`UPDATE records SET title = 'Release notes' WHERE id = ?`).run(id);
    expect(matches('title', 'planning')).toEqual([]);
    expect(matches('title', 'release')).toEqual([id]);
  });

  it('removes the index entry when a row is deleted', () => {
    createSchema();
    const id = insertRecord('Planning notes');
    database.prepare('DELETE FROM records WHERE id = ?').run(id);
    expect(matches('title', 'planning')).toEqual([]);
  });

  it('refuses a second meta row', () => {
    createSchema();
    database.prepare(`INSERT INTO meta (id, created) VALUES (1, 'a')`).run();
    expect(() => database.prepare(`INSERT INTO meta (id, created) VALUES (2, 'b')`).run()).toThrow();
  });
});
