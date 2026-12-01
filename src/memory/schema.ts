import type { DatabaseSync } from 'node:sqlite';

const RECORDS_TABLE = `CREATE TABLE IF NOT EXISTS records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  refs TEXT NOT NULL,
  refs_text TEXT NOT NULL,
  identifiers TEXT NOT NULL,
  created TEXT NOT NULL,
  updated TEXT NOT NULL
)`;

const META_TABLE = `CREATE TABLE IF NOT EXISTS meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  created TEXT NOT NULL
)`;

const FTS_TABLE = `CREATE VIRTUAL TABLE IF NOT EXISTS records_fts USING fts5(
  title, content, refs_text, identifiers,
  content='records',
  content_rowid='id'
)`;

const INSERT_INTO_INDEX = `INSERT INTO records_fts(rowid, title, content, refs_text, identifiers)
  VALUES (new.id, new.title, new.content, new.refs_text, new.identifiers);`;

const DELETE_FROM_INDEX = `INSERT INTO records_fts(records_fts, rowid, title, content, refs_text, identifiers)
  VALUES ('delete', old.id, old.title, old.content, old.refs_text, old.identifiers);`;

const TRIGGERS = [
  `CREATE TRIGGER IF NOT EXISTS records_ai AFTER INSERT ON records BEGIN
  ${INSERT_INTO_INDEX}
END`,
  `CREATE TRIGGER IF NOT EXISTS records_au AFTER UPDATE ON records BEGIN
  ${DELETE_FROM_INDEX}
  ${INSERT_INTO_INDEX}
END`,
  `CREATE TRIGGER IF NOT EXISTS records_ad AFTER DELETE ON records BEGIN
  ${DELETE_FROM_INDEX}
END`,
];

const BM25_RANK = `INSERT INTO records_fts(records_fts, rank) VALUES ('rank', 'bm25(4.0, 1.0, 2.0, 0.5)')`;

// Creates the schema on a connection whose caller has already opened a transaction. The rank setting is
// written here and nowhere else, so a later open never changes it.
export function createMemorySchema(database: DatabaseSync): void {
  database.exec(RECORDS_TABLE);
  database.exec(META_TABLE);
  database.exec(FTS_TABLE);
  for (const trigger of TRIGGERS) database.exec(trigger);
  database.exec(BM25_RANK);
}

export function hasRecordsTable(database: DatabaseSync): boolean {
  const row = database.prepare("SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = 'records'").get();
  return row !== undefined;
}
