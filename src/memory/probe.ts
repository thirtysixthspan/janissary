import { DatabaseSync } from 'node:sqlite';
import { createMemorySchema } from './schema.js';

const NESTING_ERROR = /parser stack overflow|expression tree is too large/;

const PROBE_SQL = 'SELECT rowid FROM records_fts WHERE records_fts MATCH ?';

export function isEngineNestingError(error: unknown): boolean {
  return error instanceof Error && NESTING_ERROR.test(error.message);
}

// Runs the translated match once against an empty throwaway table shaped like the store's, so the engine's own
// parser decides whether the nesting is searchable. It runs before any store opens, so a refusal creates no file.
export function matchExceedsEngineDepth(match: string): boolean {
  const database = new DatabaseSync(':memory:');
  try {
    createMemorySchema(database);
    database.prepare(PROBE_SQL).all(match);
    return false;
  } catch (error) {
    if (isEngineNestingError(error)) return true;
    throw error;
  } finally {
    database.close();
  }
}
