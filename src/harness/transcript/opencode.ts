import { homedir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { normalizeOpencodePart } from './normalize.js';
import { asString } from './json.js';
import { hasColumn, jsonRecord, partRecord, query } from './opencode-db.js';
import { OpencodePoller, type OpencodeLayout } from './opencode-poll.js';
import { opencodeV2Layout } from './opencode-v2.js';
import type { TranscriptPollResult, TranscriptSource } from './source.js';

// OpenCode stores sessions in SQLite. Content moved from flat columns into a JSON document before
// 2.0 replaced the tables. The layout is selected only when the database can be opened.
export class OpencodeTranscriptSource implements TranscriptSource {
  private readonly poller: OpencodePoller;

  constructor(
    cwd: string,
    spawnedAt: number,
    home: string = homedir(),
    dataHome: string = path.join(home, '.local', 'share'),
    sessionId?: string,
  ) {
    this.poller = new OpencodePoller(path.join(dataHome, 'opencode', 'opencode.db'), cwd, spawnedAt, selectLayout, sessionId);
  }

  resolved(): boolean {
    return this.poller.resolved();
  }

  poll(): TranscriptPollResult {
    return this.poller.poll();
  }

  dispose(): void {
    this.poller.dispose();
  }
}

function selectLayout(database: DatabaseSync): OpencodeLayout | undefined {
  if (hasColumn(database, 'session_v2', 'id')) return opencodeV2Layout(database);
  const tables = query(database, "SELECT name FROM sqlite_schema WHERE type = 'table' LIMIT 1", []);
  if (tables.length === 0) return undefined;
  const messageData = hasColumn(database, 'message', 'data');
  const partData = hasColumn(database, 'part', 'data');
  return {
    sessionTable: 'session',
    messageTable: 'message',
    messageColumns: messageData ? 'data' : 'role',
    renderMessage: (database, row, id) => {
      const role = asString(messageData ? jsonRecord(row.data)?.role : row.role) ?? 'assistant';
      return readV1Parts(database, id, role, partData);
    },
  };
}

function readV1Parts(database: DatabaseSync, messageId: string, role: string, partData: boolean): string[] {
  const parts = partData
    ? query(database, 'SELECT data FROM part WHERE message_id = ? ORDER BY id', [messageId])
      .flatMap((row) => {
        const record = jsonRecord(row.data);
        return record ? [record] : [];
      })
    : query(database, 'SELECT type, text, tool, state FROM part WHERE message_id = ? ORDER BY id', [messageId]);
  const blocks: string[] = [];
  for (const row of parts) {
    const rendered = normalizeOpencodePart(partData ? row : partRecord(row), role);
    if (rendered) blocks.push(rendered);
  }
  return blocks;
}
