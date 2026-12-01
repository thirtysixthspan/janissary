import type { ToolResult } from '../mcp/tools.js';
import { splitIdentifiers } from './identifiers.js';
import { getRecord, insertRecord, removeRecord, updateRecord, type StoredRecord } from './records.js';
import { closeMemoryStore, openMemoryStore, runInTransaction } from './store.js';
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

function identifiersOf(title: string, content: string, refs: string[]): string {
  return splitIdentifiers([title, content, refs.join(' ')].join(' '));
}

export function recordMemory(request: RecordRequest): ToolResult {
  const handle = openMemoryStore(request.memory);
  try {
    return runInTransaction(handle, true, () => {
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
  } finally {
    closeMemoryStore(handle);
  }
}

export function getMemory(request: IdRequest): ToolResult {
  const handle = openMemoryStore(request.memory);
  try {
    return runInTransaction(handle, false, () => {
      const record = getRecord(handle, request.id);
      return record === undefined ? notFound(request) : recordResult(request.id, record);
    });
  } finally {
    closeMemoryStore(handle);
  }
}

export function updateMemory(request: UpdateRequest): ToolResult {
  const handle = openMemoryStore(request.memory);
  try {
    return runInTransaction(handle, true, () => {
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
  } finally {
    closeMemoryStore(handle);
  }
}

export function removeMemory(request: IdRequest): ToolResult {
  const handle = openMemoryStore(request.memory);
  try {
    return runInTransaction(handle, true, () => (removeRecord(handle, request.id) ? idResult(request.id) : notFound(request)));
  } finally {
    closeMemoryStore(handle);
  }
}
