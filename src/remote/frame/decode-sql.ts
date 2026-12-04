import type { DatabaseGridQuery, DatabaseResultView, DatabaseStatementReport } from '../../protocol.js';
import { withholdRemotePaths } from '../../protocol/database.js';
import type {
  RemoteSqlArtifactAckFrame,
  RemoteSqlArtifactChunkFrame,
  RemoteSqlArtifactKind,
  RemoteSqlArtifactRequestFrame,
  RemoteSqlOperation,
  RemoteSqlRequestFrame,
  RemoteStoreReadyFrame,
} from '../sql-frames.js';
import { SQL_ARTIFACT_CHUNK_BYTES, SQL_ARTIFACT_MAX_BYTES } from '../sql-frames.js';
import { malformed, nonEmptyString, nonNegativeInteger, type DecodeResult } from './decode-shared.js';

type WireRecord = Record<string, unknown>;

const ARTIFACT_KINDS = new Set(['csv', 'json', 'result']);

function isObject(value: unknown): value is WireRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCell(value: unknown): boolean {
  return isObject(value) && nonEmptyString(value.column) && (value.value === null || typeof value.value === 'string');
}

function decodedBytes(value: string): Buffer | undefined {
  const decoded = Buffer.from(value, 'base64');
  return decoded.toString('base64') === value ? decoded : undefined;
}

function isStatementReport(value: unknown): value is DatabaseStatementReport {
  return isObject(value) && typeof value.text === 'string'
    && (value.file === undefined || typeof value.file === 'string');
}

function isGridQuery(value: unknown): value is DatabaseGridQuery {
  if (!isObject(value) || !nonEmptyString(value.object) || typeof value.global !== 'string'
    || !Array.isArray(value.filters) || !Array.isArray(value.order)
    || typeof value.limit !== 'number' || typeof value.offset !== 'number') return false;
  const filters = value.filters.every((filter) => isObject(filter) && nonEmptyString(filter.column)
    && nonEmptyString(filter.op) && (filter.value === undefined || typeof filter.value === 'string'));
  const order = value.order.every((entry) => isObject(entry) && nonEmptyString(entry.column) && typeof entry.desc === 'boolean');
  return filters && order;
}

function isOperation(value: unknown): value is RemoteSqlOperation {
  if (!isObject(value)) return false;
  switch (value.action) {
  case 'create': { return true; }
  case 'schema': { return true; }
  case 'query': { return isGridQuery(value.query); }
  case 'run': { return typeof value.sql === 'string' && typeof value.returnsRows === 'boolean'; }
  case 'updateCell': {
    return nonEmptyString(value.row) && nonEmptyString(value.column) && (value.value === null || typeof value.value === 'string');
  }
  case 'insertRow': { return nonEmptyString(value.object) && Array.isArray(value.cells) && value.cells.every((cell) => isCell(cell)); }
  case 'deleteRow': { return nonEmptyString(value.row); }
  case 'export': { return isGridQuery(value.query) && (value.format === 'csv' || value.format === 'json'); }
  default: { return false; }
  }
}

function isResult(value: unknown): value is DatabaseResultView {
  if (!isObject(value) || !nonEmptyString(value.requestId) || typeof value.database !== 'string') return false;
  if (value.error !== undefined && typeof value.error !== 'string') return false;
  switch (value.kind) {
  case 'schema': { return Array.isArray(value.objects); }
  case 'query': {
    return isObject(value.grid) && Array.isArray(value.grid.columns) && Array.isArray(value.grid.rows)
      && typeof value.grid.total === 'number' && typeof value.grid.unfilteredTotal === 'number'
      && (value.report === undefined || isStatementReport(value.report));
  }
  case 'write': { return typeof value.sql === 'string' && Array.isArray(value.parameters) && typeof value.changed === 'number'; }
  case 'export': {
    return typeof value.path === 'string' && typeof value.name === 'string'
      && typeof value.size === 'string' && typeof value.rows === 'number';
  }
  default: { return false; }
  }
}

export function decodeSqlRequest(record: WireRecord): DecodeResult {
  const { session, id, request, database, operation } = record;
  if (!nonEmptyString(session) || !nonEmptyString(id) || !nonEmptyString(request)
    || !nonEmptyString(database) || !isOperation(operation)) return malformed('sql-request');
  const frame: RemoteSqlRequestFrame = { type: 'sql-request', session, id, request, database, operation };
  return frame;
}

export function decodeSqlReply(record: WireRecord): DecodeResult {
  const { id, request, result, error } = record;
  if (!nonEmptyString(id) || !nonEmptyString(request) || (result !== undefined && error !== undefined)) {
    return malformed('sql-reply');
  }
  if (result !== undefined && !isResult(result)) return malformed('sql-reply');
  if (error !== undefined && typeof error !== 'string') return malformed('sql-reply');
  if (result !== undefined) return { type: 'sql-reply', id, request, result: withholdRemotePaths(result) };
  if (error !== undefined) return { type: 'sql-reply', id, request, error };
  return { type: 'sql-reply', id, request };
}

export function decodeStoreReady(record: WireRecord): DecodeResult {
  const { id, store } = record;
  if (!nonEmptyString(id) || !nonEmptyString(store)) return malformed('store-ready');
  const frame: RemoteStoreReadyFrame = { type: 'store-ready', id, store };
  return frame;
}

export function decodeArtifactRequest(record: WireRecord): DecodeResult {
  const { session, id, request, kind, name } = record;
  const known = typeof kind === 'string' && ARTIFACT_KINDS.has(kind);
  if (!nonEmptyString(session) || !nonEmptyString(id) || !nonEmptyString(request) || !known || !nonEmptyString(name)) {
    return malformed('sql-artifact-request');
  }
  const frame: RemoteSqlArtifactRequestFrame = {
    type: 'sql-artifact-request', session, id, request, kind: kind as RemoteSqlArtifactKind, name,
  };
  return frame;
}

export function decodeArtifactChunk(record: WireRecord): DecodeResult {
  const { id, request, index, total, length, bytes, final } = record;
  const decoded = typeof bytes === 'string' ? decodedBytes(bytes) : undefined;
  if (!nonEmptyString(id) || !nonEmptyString(request) || !nonNegativeInteger(index) || !nonNegativeInteger(total)
    || index >= total || total > Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES)
    || !nonNegativeInteger(length) || typeof bytes !== 'string' || decoded === undefined
    || typeof final !== 'boolean'
    || length > SQL_ARTIFACT_CHUNK_BYTES || decoded.length !== length) {
    return malformed('sql-artifact-chunk');
  }
  const frame: RemoteSqlArtifactChunkFrame = { type: 'sql-artifact-chunk', id, request, index, total, length, bytes, final };
  return frame;
}

export function decodeArtifactAck(record: WireRecord): DecodeResult {
  const { session, id, request, index } = record;
  if (!nonEmptyString(session) || !nonEmptyString(id) || !nonEmptyString(request) || !nonNegativeInteger(index)) {
    return malformed('sql-artifact-ack');
  }
  const frame: RemoteSqlArtifactAckFrame = { type: 'sql-artifact-ack', session, id, request, index };
  return frame;
}
