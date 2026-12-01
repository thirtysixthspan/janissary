import { errorText } from '../error-text.js';
import type { ToolResult } from '../mcp/tools.js';
import { splitIdentifiers } from './identifiers.js';
import { getRecord, insertRecord, removeRecord, updateRecord, type StoredRecord } from './records.js';
import { closeMemoryStore, openMemoryStore, runInTransaction, type MemoryStoreHandle } from './store.js';
import type { MemoryRequest } from './validate.js';

type RecordRequest = Extract<MemoryRequest, { action: 'record' }>;
type IdRequest = Extract<MemoryRequest, { action: 'get' | 'remove' }>;
type UpdateRequest = Extract<MemoryRequest, { action: 'update' }>;

function idResult(id: number): ToolResult {
  return { text: JSON.stringify({ id }), isError: false };
}

function recordResult(id: number, record: StoredRecord): ToolResult {
  const { title, content, refs, created, updated } = record;
  return { text: JSON.stringify({ id, title, content, refs, created, updated }), isError: false };
}

function notFound(request: { memory: string; id: number }): ToolResult {
  return { text: `No memory ${request.id} in store ${request.memory}.`, isError: true };
}

function closeReportingFailure(handle: MemoryStoreHandle, memory: string): void {
  try {
    closeMemoryStore(handle);
  } catch (error) {
    process.stderr.write(`Memory store ${memory} could not be closed: ${errorText(error)}\n`);
  }
}

function withMemoryStore<T>(memory: string, write: boolean, work: (handle: MemoryStoreHandle) => T): T {
  const handle = openMemoryStore(memory);
  try {
    return runInTransaction(handle, write, () => work(handle));
  } finally {
    closeReportingFailure(handle, memory);
  }
}

function identifiersOf(title: string, content: string, refs: string[]): string {
  return splitIdentifiers([title, content, refs.join(' ')].join(' '));
}

export function recordMemory(request: RecordRequest): ToolResult {
  return withMemoryStore(request.memory, true, (handle) => {
    const now = new Date().toISOString();
    const title = request.title ?? '';
    const refs = request.refs ?? [];
    const id = insertRecord(handle, {
      title,
      content: request.content,
      refs,
      identifiers: identifiersOf(title, request.content, refs),
      created: now,
      updated: now,
    });
    return idResult(id);
  });
}

export function getMemory(request: IdRequest): ToolResult {
  return withMemoryStore(request.memory, false, (handle) => {
    const record = getRecord(handle, request.id);
    return record === undefined ? notFound(request) : recordResult(request.id, record);
  });
}

export function updateMemory(request: UpdateRequest): ToolResult {
  return withMemoryStore(request.memory, true, (handle) => {
    const now = new Date().toISOString();
    const stored = getRecord(handle, request.id);
    if (stored === undefined) return notFound(request);
    const title = request.title ?? stored.title;
    const content = request.content ?? stored.content;
    const refs = request.refs ?? stored.refs;
    const changed = updateRecord(handle, {
      id: request.id,
      title,
      content,
      refs,
      identifiers: identifiersOf(title, content, refs),
      updated: now,
    });
    return changed ? idResult(request.id) : notFound(request);
  });
}

export function removeMemory(request: IdRequest): ToolResult {
  return withMemoryStore(request.memory, true, (handle) => (removeRecord(handle, request.id) ? idResult(request.id) : notFound(request)));
}
