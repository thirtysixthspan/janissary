import { DatabaseSync } from 'node:sqlite';
import { asNumber, asString } from './json.js';
import { discoverDescendants, placeholders, query } from './opencode-db.js';
import { withSource } from './render.js';

export type OpencodeLayout = {
  sessionTable: 'session' | 'session_v2';
  messageTable: 'message' | 'session_message';
  messageColumns: 'role' | 'data' | 'type, data';
  renderMessage: (database: DatabaseSync, row: Record<string, unknown>, id: string) => string[];
};

export class OpencodePoller {
  private database: DatabaseSync | undefined;
  private layout: OpencodeLayout | undefined;
  private readonly sessions: string[] = [];
  private position = { time: 0, id: '' };

  constructor(
    private readonly databaseFile: string,
    private readonly cwd: string,
    private readonly spawnedAt: number,
    private readonly selectLayout: (database: DatabaseSync) => OpencodeLayout,
  ) {}

  resolved(): boolean {
    return this.sessions.length > 0;
  }

  poll(): string[] {
    try {
      const database = this.database ??= new DatabaseSync(this.databaseFile, { readOnly: true });
      const layout = this.layout ??= this.selectLayout(database);
      if (!this.resolved()) this.resolve(database, layout.sessionTable);
      if (!this.resolved()) return [];
      discoverDescendants(database, layout.sessionTable, this.sessions);
      return this.readMessages(database, layout);
    } catch {
      return [];
    }
  }

  // Resolve the newest top-level session in the tab directory since launch. Child sessions may
  // share its directory and start later, so they enter the transcript only through discovery.
  private resolve(database: DatabaseSync, table: OpencodeLayout['sessionTable']): void {
    const rows = query(
      database,
      `SELECT id FROM ${table}
       WHERE directory = ? AND time_created >= ? AND (parent_id IS NULL OR parent_id = '')
       ORDER BY time_created DESC, id DESC LIMIT 1`,
      [this.cwd, this.spawnedAt],
    );
    const id = asString(rows[0]?.id);
    if (id) this.sessions.push(id);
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
    for (const row of rows) {
      const id = asString(row.id) ?? '';
      this.position = { time: asNumber(row.time_created) ?? this.position.time, id };
      const session = asString(row.session_id) ?? '';
      const label = session === this.sessions[0] ? undefined : `subagent ${session}`;
      for (const block of layout.renderMessage(database, row, id)) blocks.push(withSource(label, block));
    }
    return blocks;
  }
}
