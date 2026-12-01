export type MemoryQueryProblem = 'unbalanced quote' | 'unbalanced parentheses' | 'dangling operator' | 'empty query';

const OPERATORS = ['AND', 'OR', 'NOT'] as const;

export type MemoryOperator = (typeof OPERATORS)[number];

export type MemoryToken =
  | { kind: 'word'; text: string }
  | { kind: 'prefix'; text: string }
  | { kind: 'phrase'; text: string }
  | { kind: 'operator'; name: MemoryOperator }
  | { kind: 'open' }
  | { kind: 'close' };

export type TokenizeResult = { tokens: MemoryToken[] } | { error: 'unbalanced quote' };

const OPEN: MemoryToken = { kind: 'open' };
const CLOSE: MemoryToken = { kind: 'close' };
const WORD_BREAK = /[\s"]/;
const SPACE = /\s/;

export function tokenizeMemoryQuery(query: string): TokenizeResult {
  const tokens: MemoryToken[] = [];
  let index = 0;
  while (index < query.length) {
    const char = query.charAt(index);
    if (SPACE.test(char)) {
      index += 1;
    } else if (char === '"') {
      const close = query.indexOf('"', index + 1);
      if (close === -1) return { error: 'unbalanced quote' };
      tokens.push({ kind: 'phrase', text: query.slice(index + 1, close) });
      index = close + 1;
    } else {
      const end = wordEnd(query, index);
      tokens.push(...runTokens(query.slice(index, end)));
      index = end;
    }
  }
  return { tokens };
}

function wordEnd(query: string, start: number): number {
  let end = start;
  while (end < query.length && !WORD_BREAK.test(query.charAt(end))) end += 1;
  return end;
}

function runTokens(run: string): MemoryToken[] {
  let rest = run;
  let opens = 0;
  while (rest.startsWith('(')) {
    opens += 1;
    rest = rest.slice(1);
  }
  let closes = 0;
  while (rest.endsWith(')') && countOf(rest, ')') > countOf(rest, '(')) {
    closes += 1;
    rest = rest.slice(0, -1);
  }
  const word = rest === '' ? [] : [wordToken(rest)];
  return [...repeat(OPEN, opens), ...word, ...repeat(CLOSE, closes)];
}

function wordToken(text: string): MemoryToken {
  const operator = OPERATORS.find((name) => name === text);
  if (operator !== undefined) return { kind: 'operator', name: operator };
  if (text.length > 1 && text.endsWith('*') && !text.slice(0, -1).includes('*')) {
    return { kind: 'prefix', text: text.slice(0, -1) };
  }
  return { kind: 'word', text };
}

function countOf(text: string, char: string): number {
  return [...text].filter((candidate) => candidate === char).length;
}

function repeat(token: MemoryToken, count: number): MemoryToken[] {
  return Array.from({ length: count }, () => token);
}
