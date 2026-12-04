export type MemoryRunArgs =
  | { memory: string; action: 'record'; content: string; title?: string; refs?: string[] }
  | { memory: string; action: 'search'; query: string; limit?: number }
  | { memory: string; action: 'export'; query?: string }
  | { memory: string; action: 'get' | 'remove'; id: number }
  | { memory: string; action: 'update'; id: number; title?: string; content?: string; refs?: string[] };

type MemoryFormAction = MemoryRunArgs['action'] | 'open';

type Grammar = { allowed: readonly string[]; literalTail: boolean };

type Read = { positionals: string[]; values: Map<string, string>; refs: string[]; noRefs: boolean };

const OPTIONS: Record<MemoryFormAction, readonly string[]> = {
  record: ['--title', '--ref'],
  search: ['--limit'],
  export: [],
  get: [],
  update: ['--title', '--content', '--ref', '--no-refs'],
  remove: [],
  open: [],
};

const POSITIONALS: Record<MemoryFormAction, number> = {
  record: 1,
  search: 1,
  export: 1,
  get: 1,
  update: 1,
  remove: 1,
  open: 0,
};

const LITERAL_TAIL: ReadonlySet<MemoryFormAction> = new Set(['record', 'search', 'export']);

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

type Step = { pending?: string; stop?: boolean } | undefined;

function readToken(read: Read, grammar: Grammar, pending: string | undefined, token: string, tail: string[]): Step {
  if (pending !== undefined) return storeValue(read, pending, token) ? {} : undefined;
  if (token === TERMINATOR && grammar.literalTail) return readLiteralTail(read, tail) ? { stop: true } : undefined;
  if (token.startsWith('--')) return startOption(read, token.toLowerCase(), grammar.allowed);
  read.positionals.push(token);
  return {};
}

function readOptions(tokens: string[], grammar: Grammar): Read | undefined {
  const read: Read = { positionals: [], values: new Map(), refs: [], noRefs: false };
  let pending: string | undefined;
  for (const [index, token] of tokens.entries()) {
    const step = readToken(read, grammar, pending, token, tokens.slice(index + 1));
    if (!step) return undefined;
    if (step.stop) break;
    pending = step.pending;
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

function buildExport(memory: string, query: string | undefined): MemoryRunArgs {
  return query === undefined ? { memory, action: 'export' } : { memory, action: 'export', query };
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
  if (action === 'export') return buildExport(memory, read.positionals[0]);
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
  const read = readOptions(rest, { allowed: OPTIONS[action], literalTail: LITERAL_TAIL.has(action) });
  const count = read?.positionals.length;
  if (!read || (count !== POSITIONALS[action] && !(action === 'export' && count === 0))) return undefined;
  return { memory, read };
}

export function readRunArgs(action: MemoryRunArgs['action'], tokens: string[]): MemoryRunArgs | undefined {
  const form = readForm(action, tokens);
  return form ? buildRun(action, form.memory, form.read) : undefined;
}

export function readOpenId(tokens: string[]): string | undefined {
  return readForm('open', tokens)?.memory;
}
