import type { MemoryStoreHandle } from './store.js';

export type NewRecord = {
  title?: string;
  content: string;
  refs: string[];
  identifiers: string;
  created: string;
  updated: string;
};

export type RecordUpdate = {
  id: number;
  title: string;
  content: string;
  refs: string[];
  identifiers: string;
  updated: string;
};

export type StoredRecord = {
  title: string;
  content: string;
  refs: string[];
  created: string;
  updated: string;
};

export type ExportedRecord = StoredRecord & { id: number };

export type SearchHit = {
  id: number;
  title: string;
  refs: string[];
  updated: string;
  snippet: string;
};

const SNIPPET_CONTENT_COLUMN = 1;
const SNIPPET_ELLIPSIS = '…';
const SNIPPET_TOKENS = 32;

const SEARCH_SQL = `SELECT records.id AS id, records.title AS title, records.refs AS refs, records.updated AS updated,
  snippet(records_fts, ${SNIPPET_CONTENT_COLUMN}, '', '', '${SNIPPET_ELLIPSIS}', ${SNIPPET_TOKENS}) AS snippet
FROM records_fts JOIN records ON records.id = records_fts.rowid
WHERE records_fts MATCH ?
ORDER BY records_fts.rank
LIMIT ?`;

const ALL_RECORDS_SQL = 'SELECT id, title, content, refs, created, updated FROM records ORDER BY id ASC';
const FILTERED_RECORDS_SQL = `SELECT records.id AS id, records.title AS title, records.content AS content, records.refs AS refs,
  records.created AS created, records.updated AS updated
FROM records_fts JOIN records ON records.id = records_fts.rowid
WHERE records_fts MATCH ?
ORDER BY records_fts.rank, records.id ASC`;

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function parseRefs(value: unknown): string[] {
  const parsed = parseJson(value);
  if (!Array.isArray(parsed) || !parsed.every(isString)) throw new Error('A stored record has malformed references.');
  return parsed;
}

function requireString(value: unknown, column: string): string {
  if (typeof value !== 'string') throw new Error(`A stored record has a malformed ${column}.`);
  return value;
}

function requireNumber(value: unknown, column: string): number {
  if (typeof value !== 'number') throw new Error(`A stored record has a malformed ${column}.`);
  return value;
}

export function insertRecord(handle: MemoryStoreHandle, record: NewRecord): number {
  const result = handle.database
    .prepare(
      `INSERT INTO records (title, content, refs, refs_text, identifiers, created, updated)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      record.title ?? '',
      record.content,
      JSON.stringify(record.refs),
      record.refs.join(' '),
      record.identifiers,
      record.created,
      record.updated,
    );
  return Number(result.lastInsertRowid);
}

function decodeRecord(row: Record<string, unknown>): StoredRecord {
  return {
    title: requireString(row.title, 'title'),
    content: requireString(row.content, 'content'),
    refs: parseRefs(row.refs),
    created: requireString(row.created, 'created'),
    updated: requireString(row.updated, 'updated'),
  };
}

export function getRecord(handle: MemoryStoreHandle, id: number): StoredRecord | undefined {
  const row = handle.database.prepare('SELECT title, content, refs, created, updated FROM records WHERE id = ?').get(id);
  if (row === undefined) return undefined;
  return decodeRecord(row);
}

function toExportedRecord(row: Record<string, unknown>): ExportedRecord {
  return { id: requireNumber(row.id, 'id'), ...decodeRecord(row) };
}

export function getAllRecords(handle: MemoryStoreHandle): ExportedRecord[] {
  return handle.database.prepare(ALL_RECORDS_SQL).all().map((row) => toExportedRecord(row));
}

export function getMatchingRecords(handle: MemoryStoreHandle, match: string): ExportedRecord[] {
  return handle.database.prepare(FILTERED_RECORDS_SQL).all(match).map((row) => toExportedRecord(row));
}

export function updateRecord(handle: MemoryStoreHandle, record: RecordUpdate): boolean {
  const result = handle.database
    .prepare(
      `UPDATE records SET title = ?, content = ?, refs = ?, refs_text = ?, identifiers = ?, updated = ?
       WHERE id = ?`,
    )
    .run(
      record.title,
      record.content,
      JSON.stringify(record.refs),
      record.refs.join(' '),
      record.identifiers,
      record.updated,
      record.id,
    );
  return Number(result.changes) > 0;
}

export function removeRecord(handle: MemoryStoreHandle, id: number): boolean {
  const result = handle.database.prepare('DELETE FROM records WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}

export function searchRecords(handle: MemoryStoreHandle, match: string, limit: number): SearchHit[] {
  return handle.database
    .prepare(SEARCH_SQL)
    .all(match, limit)
    .map((row) => ({
      id: requireNumber(row.id, 'id'),
      title: requireString(row.title, 'title'),
      refs: parseRefs(row.refs),
      updated: requireString(row.updated, 'updated'),
      snippet: requireString(row.snippet, 'snippet'),
    }));
}
