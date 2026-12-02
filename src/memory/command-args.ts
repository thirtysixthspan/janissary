export type MemoryRunArgs =
  | { memory: string; action: 'record'; content: string; title?: string; refs?: string[] }
  | { memory: string; action: 'search'; query: string; limit?: number }
  | { memory: string; action: 'get' | 'remove'; id: number }
  | { memory: string; action: 'update'; id: number; title?: string; content?: string; refs?: string[] };

type MemoryFormAction = MemoryRunArgs['action'] | 'open';

type Read = { positionals: string[]; values: Map<string, string>; refs: string[]; noRefs: boolean };

const OPTIONS: Record<MemoryFormAction, readonly string[]> = {
  record: ['--title', '--ref', '--'],
  search: ['--limit', '--'],
  get: [],
  update: ['--title', '--content', '--ref', '--no-refs'],
  remove: [],
  open: [],
};

const POSITIONALS: Record<MemoryFormAction, number> = {
  record: 1,
  search: 1,
  get: 1,
  update: 1,
  remove: 1,
  open: 0,
};

const TERMINATOR = '--';
const NO_REFS = '--no-refs';
const REF = '--ref';

function storeValue(read: Read, name: string, value: string): boolean {
  if (name === REF) {
    read.refs.push(value);
    return true;
  }
  if (read.values.has(name)) return false;
  read.values.set(name, value);
  return true;
}

function startOption(read: Read, name: string, allowed: readonly string[]): { pending?: string } | undefined {
  if (!allowed.includes(name)) return undefined;
  if (name !== NO_REFS) return { pending: name };
  if (read.noRefs) return undefined;
  read.noRefs = true;
  return {};
}

function readLiteralTail(read: Read, tail: string[]): boolean {
  read.positionals.push(...tail);
  return tail.length > 0;
}

function readOptions(tokens: string[], allowed: readonly string[]): Read | undefined {
  const read: Read = { positionals: [], values: new Map(), refs: [], noRefs: false };
  let pending: string | undefined;
  for (const [index, token] of tokens.entries()) {
    if (pending !== undefined) {
      if (!storeValue(read, pending, token)) return undefined;
      pending = undefined;
    } else if (token === TERMINATOR && allowed.includes(TERMINATOR)) {
      if (!readLiteralTail(read, tokens.slice(index + 1))) return undefined;
      break;
    } else if (token.startsWith('--')) {
      const started = startOption(read, token.toLowerCase(), allowed);
      if (!started) return undefined;
      pending = started.pending;
    } else {
      read.positionals.push(token);
    }
  }
  if (pending !== undefined || (read.noRefs && read.refs.length > 0)) return undefined;
  return read;
}

function readRecordNumber(text: string | undefined): number | undefined {
  return text !== undefined && /^\d+$/.test(text) ? Number(text) : undefined;
}

function givenRefs(read: Read): Record<string, never> | { refs: string[] } {
  return read.noRefs || read.refs.length > 0 ? { refs: read.refs } : {};
}

function givenValue(read: Read, name: string, key: string): Record<string, string> {
  const value = read.values.get(name);
  return value === undefined ? {} : { [key]: value };
}

function buildRecord(memory: string, read: Read, content: string): MemoryRunArgs {
  return {
    memory,
    action: 'record',
    content,
    ...givenValue(read, '--title', 'title'),
    ...givenRefs(read),
  };
}

function buildSearch(memory: string, read: Read, query: string): MemoryRunArgs {
  const limit = read.values.get('--limit');
  const given = limit === undefined ? {} : { limit: readRecordNumber(limit) ?? NaN };
  return { memory, action: 'search', query, ...given };
}

function buildUpdate(memory: string, read: Read, id: number): MemoryRunArgs {
  return {
    memory,
    action: 'update',
    id,
    ...givenValue(read, '--title', 'title'),
    ...givenValue(read, '--content', 'content'),
    ...givenRefs(read),
  };
}

function buildRun(action: MemoryFormAction, memory: string, read: Read): MemoryRunArgs | undefined {
  const [first] = read.positionals;
  if (first === undefined) return undefined;
  if (action === 'record') return buildRecord(memory, read, first);
  if (action === 'search') return buildSearch(memory, read, first);
  const id = readRecordNumber(first);
  if (id === undefined) return undefined;
  if (action === 'update') return buildUpdate(memory, read, id);
  return { memory, action: action === 'remove' ? 'remove' : 'get', id };
}

function readForm(action: MemoryFormAction, tokens: string[]): { memory: string; read: Read } | undefined {
  const [memory, ...rest] = tokens;
  if (memory === undefined) return undefined;
  const read = readOptions(rest, OPTIONS[action]);
  if (!read || read.positionals.length !== POSITIONALS[action]) return undefined;
  return { memory, read };
}

export function readRunArgs(action: MemoryRunArgs['action'], tokens: string[]): MemoryRunArgs | undefined {
  const form = readForm(action, tokens);
  return form ? buildRun(action, form.memory, form.read) : undefined;
}

export function readOpenId(tokens: string[]): string | undefined {
  return readForm('open', tokens)?.memory;
}
