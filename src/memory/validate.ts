import { isMemoryStoreId } from './directory.js';

// The checked form of a `memory` call. Each variant carries only the fields its action uses, and an
// optional field that was not given is left out of the object.
export type MemoryRequest =
  | { memory: string; action: 'record'; content: string; title?: string; refs?: string[] }
  | { memory: string; action: 'search'; query?: string; limit?: number }
  | { memory: string; action: 'export'; query?: string }
  | { memory: string; action: 'get' | 'remove'; id: number }
  | {
      memory: string;
      action: 'update';
      id: number;
      title?: string;
      content?: string;
      refs?: string[];
    };

type Args = Record<string, unknown>;
type Refusal = { error: string };

const ACTION_ERROR = 'action must be "record", "search", "get", "update", "remove", or "export".';
const CONTENT_ERROR = 'content must not be empty.';
const UPDATE_ERROR = 'update needs title, content, or refs.';
const LIMIT_ERROR = 'limit must be a whole number from 1 to 50.';
const ID_ERROR = 'id must be a whole number.';
const MIN_LIMIT = 1;
const MAX_LIMIT = 50;

const ACTIONS = ['record', 'search', 'get', 'update', 'remove', 'export'] as const;
type Action = (typeof ACTIONS)[number];

function asAction(value: unknown): Action | undefined {
  return ACTIONS.find((action) => action === value);
}

function givenString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function givenRefs(value: unknown): string[] | undefined {
  return isStringArray(value) ? value : undefined;
}

function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

function readStoreId(args: Args): string | Refusal {
  const { memory } = args;
  if (typeof memory === 'string' && isMemoryStoreId(memory)) return memory;
  return { error: `Invalid memory store id "${typeof memory === 'string' ? memory : ''}".` };
}

function checkContent(action: Action, args: Args): Refusal | undefined {
  const content = givenString(args.content);
  if (action === 'record' && isBlank(content)) return { error: CONTENT_ERROR };
  if (action === 'update' && content !== undefined && isBlank(content))
    return { error: CONTENT_ERROR };
  return undefined;
}

function checkUpdateFields(action: Action, args: Args): Refusal | undefined {
  if (action !== 'update') return undefined;
  const given = [givenString(args.title), givenString(args.content), givenRefs(args.refs)];
  return given.every((value) => value === undefined) ? { error: UPDATE_ERROR } : undefined;
}

function isWholeNumber(value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  return Number.isSafeInteger(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER;
}

function checkLimit(action: Action, args: Args): Refusal | undefined {
  if (action !== 'search' || args.limit === undefined) return undefined;
  const { limit } = args;
  const valid = isWholeNumber(limit) && limit >= MIN_LIMIT && limit <= MAX_LIMIT;
  return valid ? undefined : { error: LIMIT_ERROR };
}

function isRecordNumber(value: unknown): value is number {
  return isWholeNumber(value) && value >= 0;
}

function checkRecordNumber(action: Action, args: Args): Refusal | undefined {
  if (action !== 'get' && action !== 'update' && action !== 'remove') return undefined;
  return isRecordNumber(args.id) ? undefined : { error: ID_ERROR };
}

function buildSearch(memory: string, args: Args): MemoryRequest {
  const query = givenString(args.query);
  const limit = typeof args.limit === 'number' ? args.limit : undefined;
  return {
    memory,
    action: 'search',
    ...(query !== undefined && { query }),
    ...(limit !== undefined && { limit }),
  };
}

function buildExport(memory: string, args: Args): MemoryRequest {
  const query = givenString(args.query);
  return { memory, action: 'export', ...(query !== undefined && { query }) };
}

function buildRecord(memory: string, args: Args): MemoryRequest {
  const title = givenString(args.title);
  const refs = givenRefs(args.refs);
  const content = givenString(args.content) ?? '';
  return {
    memory,
    action: 'record',
    content,
    ...(title !== undefined && { title }),
    ...(refs !== undefined && { refs }),
  };
}

function buildUpdate(memory: string, id: number, args: Args): MemoryRequest {
  const title = givenString(args.title);
  const content = givenString(args.content);
  const refs = givenRefs(args.refs);
  return {
    memory,
    action: 'update',
    id,
    ...(title !== undefined && { title }),
    ...(content !== undefined && { content }),
    ...(refs !== undefined && { refs }),
  };
}

function buildRequest(memory: string, action: Action, args: Args): MemoryRequest {
  const id = isRecordNumber(args.id) ? args.id : 0;
  if (action === 'search') return buildSearch(memory, args);
  if (action === 'export') return buildExport(memory, args);
  if (action === 'record') return buildRecord(memory, args);
  if (action === 'update') return buildUpdate(memory, id, args);
  return { memory, action, id };
}

// Checks the raw arguments of a `memory` call, whether they came from the MCP tool or a parsed command.
// The checks run in a fixed order and the first failure decides the refusal text. Nothing here reads
// the disk or builds a path, so a well-formed store id with no store file is still a valid request.
export function validateMemoryArgs(args: Args): MemoryRequest | Refusal {
  const memory = readStoreId(args);
  if (typeof memory !== 'string') return memory;
  const action = asAction(args.action);
  if (!action) return { error: ACTION_ERROR };
  return (
    checkContent(action, args) ??
    checkUpdateFields(action, args) ??
    checkLimit(action, args) ??
    checkRecordNumber(action, args) ??
    buildRequest(memory, action, args)
  );
}
