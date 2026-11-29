import type { DatabaseSync } from 'node:sqlite';
import { asArray, asRecord, asString } from './json.js';
import { hasColumn, jsonRecord, query } from './opencode-db.js';
import type { OpencodeLayout } from './opencode-poll.js';
import { normalizeOpencodePart } from './normalize.js';
import { contentText, speech } from './render.js';

export function opencodeV2Layout(database: DatabaseSync): OpencodeLayout {
  const hasParts = hasColumn(database, 'session_part', 'message_id');
  return {
    sessionTable: 'session_v2',
    messageTable: 'session_message',
    messageColumns: 'type, data',
    renderMessage: (database, row, id) => {
      const type = asString(row.type);
      if (type !== 'user' && type !== 'assistant') return [];
      const data = jsonRecord(row.data);
      if (type === 'assistant') return readV2Parts(database, id, data?.content, hasParts);
      const line = speech('user', asString(data?.text) ?? '');
      return line ? [line] : [];
    },
  };
}

// Separate part rows are authoritative for a turn when present. Older records keep parts inline.
function readV2Parts(database: DatabaseSync, messageId: string, inline: unknown, hasParts: boolean): string[] {
  const rows = hasParts
    ? query(database, 'SELECT data FROM session_part WHERE message_id = ? ORDER BY ordinal', [messageId])
    : [];
  const parts = rows.length > 0
    ? rows.flatMap((row) => {
      const record = jsonRecord(row.data);
      return record ? [record] : [];
    })
    : asArray(inline);
  const blocks: string[] = [];
  for (const value of parts) {
    const part = asRecord(value);
    if (!part) continue;
    const rendered = normalizeOpencodePart(toV1Part(part), 'assistant');
    if (rendered) blocks.push(rendered);
  }
  return blocks;
}

// v2 names a tool under name and stores its output in state.content as a block list. Adapt that
// shape for the shared normalizer, which reads tool and a state.output string.
function toV1Part(part: Record<string, unknown>): Record<string, unknown> {
  if (asString(part.type) !== 'tool') return part;
  const state = asRecord(part.state);
  return {
    type: 'tool',
    tool: asString(part.name) ?? 'tool',
    state: { input: state?.input, output: contentText(state?.content) },
  };
}
