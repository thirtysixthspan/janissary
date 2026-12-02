import { type MemoryOperator, type MemoryQueryProblem, type MemoryToken, tokenizeMemoryQuery } from './query-tokens.js';

export type MemoryQueryResult = { match: string } | { error: MemoryQueryProblem };

type Cursor = { tokens: MemoryToken[]; index: number; depth: number; chain: number; tail: number };

const OPERAND_KINDS = new Set<MemoryToken['kind']>(['word', 'prefix', 'phrase', 'open']);

const MAX_GROUP_DEPTH = 100;

const MAX_EXPRESSION_DEPTH = 200;

class QueryProblem extends Error {
  readonly problem: MemoryQueryProblem;

  constructor(problem: MemoryQueryProblem) {
    super(problem);
    this.problem = problem;
  }
}

export function parseMemoryQuery(query: string | undefined): MemoryQueryResult {
  if (query === undefined || query.trim() === '') return { error: 'empty query' };
  const tokenized = tokenizeMemoryQuery(query);
  if ('error' in tokenized) return tokenized;
  if (tokenized.tokens.length === 0) return { error: 'empty query' };
  const cursor: Cursor = { tokens: tokenized.tokens, index: 0, depth: 0, chain: 0, tail: 0 };
  try {
    const match = parseOr(cursor);
    return cursor.index < cursor.tokens.length ? { error: 'unbalanced parentheses' } : { match };
  } catch (error) {
    if (error instanceof QueryProblem) return { error: error.problem };
    throw error;
  }
}

function parseOr(cursor: Cursor): string {
  const operands = [parseAnd(cursor)];
  while (isOperator(peek(cursor), 'OR')) {
    cursor.index += 1;
    operands.push(parseAnd(cursor));
  }
  return operands.join(' OR ');
}

function parseAnd(cursor: Cursor): string {
  let text = parseNot(cursor);
  while (isOperator(peek(cursor), 'AND') || startsOperand(peek(cursor))) {
    const explicit = isOperator(peek(cursor), 'AND');
    if (explicit) cursor.index += 1;
    text =
      explicit && isOperator(peek(cursor), 'NOT')
        ? parseNot(cursor, text, cursor.tail)
        : `${text} AND ${parseNot(cursor)}`;
  }
  return text;
}

function parseNot(cursor: Cursor, left?: string, carried = 0): string {
  let text = left ?? parsePrimary(cursor);
  let chained = carried;
  cursor.chain += carried;
  while (isOperator(peek(cursor), 'NOT')) {
    cursor.index += 1;
    chained += 1;
    cursor.chain += 1;
    if (cursor.depth + cursor.chain > MAX_EXPRESSION_DEPTH) throw new QueryProblem('nested too deeply');
    text += ` NOT ${parsePrimary(cursor)}`;
  }
  cursor.chain -= chained;
  cursor.tail = chained;
  return text;
}

function parsePrimary(cursor: Cursor): string {
  const token = peek(cursor);
  if (token === undefined) {
    throw new QueryProblem(cursor.depth > 0 ? 'unbalanced parentheses' : 'dangling operator');
  }
  if (token.kind === 'close') {
    throw new QueryProblem(followsOperatorOrOpen(cursor) ? 'dangling operator' : 'unbalanced parentheses');
  }
  cursor.index += 1;
  if (token.kind === 'word') return quote(token.text);
  if (token.kind === 'prefix') return `${quote(token.text)}*`;
  if (token.kind === 'phrase') return phrase(token.text, token.prefix);
  if (token.kind === 'open') return group(cursor);
  throw new QueryProblem('dangling operator');
}

function group(cursor: Cursor): string {
  if (cursor.depth >= MAX_GROUP_DEPTH) throw new QueryProblem('nested too deeply');
  cursor.depth += 1;
  const inner = parseOr(cursor);
  cursor.depth -= 1;
  if (peek(cursor)?.kind !== 'close') throw new QueryProblem('unbalanced parentheses');
  cursor.index += 1;
  return `(${inner})`;
}

function phrase(text: string, prefix: boolean): string {
  return prefix ? `${quote(text)}*` : quote(text);
}

function quote(text: string): string {
  return `"${text.replaceAll('"', '""')}"`;
}

function peek(cursor: Cursor): MemoryToken | undefined {
  return cursor.tokens[cursor.index];
}

function isOperator(token: MemoryToken | undefined, name: MemoryOperator): boolean {
  return token?.kind === 'operator' && token.name === name;
}

function startsOperand(token: MemoryToken | undefined): boolean {
  return token !== undefined && OPERAND_KINDS.has(token.kind);
}

function followsOperatorOrOpen(cursor: Cursor): boolean {
  const previous = cursor.tokens[cursor.index - 1];
  return previous !== undefined && (previous.kind === 'operator' || previous.kind === 'open');
}
