import { statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { errorFirstLine } from '../../error-text.js';
import { asNumber, asString } from './json.js';
import { discoverDescendants, placeholders, query } from './opencode-db.js';
import { withSource } from './render.js';
import type { TranscriptPollResult } from './source.js';

export type OpencodeLayout = {
  sessionTable: 'session' | 'session_v2';
  messageTable: 'message' | 'session_message';
  messageColumns: 'role' | 'data' | 'type, data';
  renderMessage: (database: DatabaseSync, row: Record<string, unknown>, id: string) => string[];
};

const SQLITE_BUSY = 5;
const SQLITE_LOCKED = 6;
const SQLITE_PRIMARY_CODE_MASK = 0xFF;

function isContended(error: unknown): boolean {
  if (!(error instanceof Error) || !('errcode' in error) || typeof error.errcode !== 'number') return false;
  const code = error.errcode & SQLITE_PRIMARY_CODE_MASK;
  return code === SQLITE_BUSY || code === SQLITE_LOCKED;
}

export class OpencodePoller {
  private database: DatabaseSync | undefined;
  private layout: OpencodeLayout | undefined;
  private readonly sessions: string[] = [];
  private position = { time: 0, id: '' };
  private readable = false;
  private failure: { error: string } | undefined;
  private disposed = false;

  constructor(
    private readonly databaseFile: string,
    private readonly cwd: string,
    private readonly spawnedAt: number,
    private readonly selectLayout: (database: DatabaseSync) => OpencodeLayout | undefined,
    private readonly sessionId?: string,
  ) {}

  resolved(): boolean {
    return this.readable;
  }

  poll(): TranscriptPollResult {
    if (this.failure) return this.failure;
    if (this.disposed) return [];
    try {
      const database = this.database ??= this.openDatabase();
      if (!database) return [];
      const layout = this.layout ??= this.selectLayout(database);
      if (!layout) return [];
      if (this.sessions.length === 0) this.resolve(database, layout.sessionTable);
      if (this.sessions.length === 0) return [];
      discoverDescendants(database, layout.sessionTable, this.sessions);
      const blocks = this.readMessages(database, layout);
      this.readable = true;
      return blocks;
    } catch (error) {
      if (isContended(error)) return [];
      this.failure = { error: errorFirstLine(error) };
      return this.failure;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.database?.close();
    this.database = undefined;
  }

  private openDatabase(): DatabaseSync | undefined {
    if (statSync(this.databaseFile, { throwIfNoEntry: false }) === undefined) return undefined;
    return new DatabaseSync(this.databaseFile, { readOnly: true });
  }

  // Resolve the newest top-level session in the tab directory since launch. Child sessions may
  // share its directory and start later, so they enter the transcript only through discovery. A
  // session created for the launch before the TUI spawned predates that floor, so a known id is
  // looked up directly and never traded for another session.
  private resolve(database: DatabaseSync, table: OpencodeLayout['sessionTable']): void {
    const rows = this.sessionId === undefined
      ? this.discover(database, table)
      : query(database, `SELECT id FROM ${table} WHERE id = ?`, [this.sessionId]);
    const id = asString(rows[0]?.id);
    if (id) this.sessions.push(id);
  }

  private discover(database: DatabaseSync, table: OpencodeLayout['sessionTable']): Record<string, unknown>[] {
    return query(
      database,
      `SELECT id FROM ${table}
       WHERE directory = ? AND time_created >= ? AND (parent_id IS NULL OR parent_id = '')
       ORDER BY time_created DESC, id DESC LIMIT 1`,
      [this.cwd, this.spawnedAt],
    );
  }

  private readMessages(database: DatabaseSync, layout: OpencodeLayout): string[] {
    const rows = query(
      database,
      `SELECT id, session_id, time_created, ${layout.messageColumns} FROM ${layout.messageTable}
       WHERE session_id IN (${placeholders(this.sessions.length)})
         AND (time_created > ? OR (time_created = ? AND id > ?))
       ORDER BY time_created, id`,
      [...this.sessions, this.position.time, this.position.time, this.position.id],
    );
    const blocks: string[] = [];
    let position = this.position;
    for (const row of rows) {
      const id = asString(row.id) ?? '';
      position = { time: asNumber(row.time_created) ?? position.time, id };
      const session = asString(row.session_id) ?? '';
      const label = session === this.sessions[0] ? undefined : `subagent ${session}`;
      for (const block of layout.renderMessage(database, row, id)) blocks.push(withSource(label, block));
    }
    this.position = position;
    return blocks;
  }
}
