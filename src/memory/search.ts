import type { ToolResult } from '../mcp/tools.js';
import { matchExceedsEngineDepth } from './probe.js';
import { parseMemoryQuery } from './query.js';
import { searchRecords, type SearchHit } from './records.js';
import type { MemoryRequest } from './validate.js';
import { withMemoryStore } from './with-store.js';

type SearchRequest = Extract<MemoryRequest, { action: 'search' }>;

const DEFAULT_SEARCH_LIMIT = 10;

function refusal(problem: string): ToolResult {
  return { text: `Invalid memory search: ${problem}. Example: "exact phrase" OR prefix* AND NOT term`, isError: true };
}

function toHit(row: SearchHit): SearchHit {
  return { id: row.id, title: row.title, refs: row.refs, updated: row.updated, snippet: row.snippet };
}

export function searchMemory(request: SearchRequest): ToolResult {
  const parsed = parseMemoryQuery(request.query);
  if ('error' in parsed) return refusal(parsed.error);
  if (matchExceedsEngineDepth(parsed.match)) return refusal('nested too deeply');
  const limit = request.limit ?? DEFAULT_SEARCH_LIMIT;
  const hits = withMemoryStore(request.memory, false, (handle) => searchRecords(handle, parsed.match, limit).map((row) => toHit(row)));
  return { text: JSON.stringify(hits), isError: false };
}
