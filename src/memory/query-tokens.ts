export type MemoryQueryProblem =
  | 'unbalanced quote'
  | 'unbalanced parentheses'
  | 'dangling operator'
  | 'empty query'
  | 'nested too deeply'
  | 'query too long';

const OPERATORS = ['AND', 'OR', 'NOT'] as const;

export type MemoryOperator = (typeof OPERATORS)[number];

export type MemoryToken =
  | { kind: 'word'; text: string }
  | { kind: 'prefix'; text: string }
  | { kind: 'phrase'; text: string; prefix: boolean }
  | { kind: 'operator'; name: MemoryOperator }
  | { kind: 'open' }
  | { kind: 'close' };

export type TokenizeResult = { tokens: MemoryToken[] } | { error: 'unbalanced quote' | 'query too long' };

const OPEN: MemoryToken = { kind: 'open' };
const CLOSE: MemoryToken = { kind: 'close' };
const NOT: MemoryToken = { kind: 'operator', name: 'NOT' };
const WORD_BREAK = /[\s"]/;
const SPACE = /\s/;
const MINUS_RUN = /^-+$/;
const LEADING_OPENS = /^\(+/;
const LEADING_MINUSES = /^-+/;
const NEGATED_GROUP_OPENER = /^-+\(/;
const TERM_CHARACTER =/[\p{L}\p{N}]/u;
const MAX_QUERY_LENGTH = 1000;

export function tokenizeMemoryQuery(query: string): TokenizeResult {
  if (query.length > MAX_QUERY_LENGTH) return { error: 'query too long' };
  const tokens: MemoryToken[] = [];
  let index = 0;
  let runStart = 0;
  while (index < query.length) {
    const char = query.charAt(index);
    if (SPACE.test(char)) {
      index += 1;
      runStart = index;
    } else if (char === '"') {
      const close = query.indexOf('"', index + 1);
      if (close === -1) return { error: 'unbalanced quote' };
      index = appendQuotedPhrase(tokens, query, runStart, index, close);
      runStart = index;
    } else {
      const end = wordEnd(query, index);
      tokens.push(...runTokens(query.slice(index, end)));
      index = end;
    }
  }
  return { tokens };
}

function appendQuotedPhrase(tokens: MemoryToken[], query: string, runStart: number, index: number, close: number): number {
  const prefix = query.charAt(close + 1) === '*';
  const phrase = phraseToken(query.slice(index + 1, close), prefix);
  if (phrase !== undefined) {
    if (opensNegation(query, runStart, index)) tokens.push(NOT);
    tokens.push(phrase);
  }
  return close + (prefix ? 2 : 1);
}

/**
 * Reports whether the run before a quote ends in a minus that opens a negation, so it reads as `NOT` as it does
 * before a word, however many minus characters it holds. The run starts at the query start, after whitespace, or
 * after a quoted phrase. `groupRun` drops the minus characters that already read as `NOT` for a negated group, and
 * `splitOpens` strips the leading `(` as `groupTokens` does for a word, so the minus after the parenthesis in
 * `-(-"beta"` opens its own negation. `readsMinusAsNot` decides the minus as `wordTokens` does, with the quoted
 * phrase as the term that follows. A run that holds any other character, a letter included, was already tokenized
 * as a word, so it does not open a negation.
 */
function opensNegation(query: string, runStart: number, quoteAt: number): boolean {
  const { rest } = splitOpens(groupRun(query.slice(runStart, quoteAt)));
  return MINUS_RUN.test(rest) && readsMinusAsNot(rest, true);
}

/**
 * Reports whether a run that starts with a minus reads it as `NOT`, which holds when a letter or number follows it,
 * as `termFollows` states. Word runs and quoted phrases both decide the question here.
 */
function readsMinusAsNot(run: string, termFollows: boolean): boolean {
  return run.startsWith('-') && termFollows;
}

function splitOpens(run: string): { opens: number; rest: string } {
  const opens = LEADING_OPENS.exec(run)?.[0].length ?? 0;
  return { opens, rest: run.slice(opens) };
}

function wordEnd(query: string, start: number): number {
  let end = start;
  while (end < query.length && !WORD_BREAK.test(query.charAt(end))) end += 1;
  return end;
}

function runTokens(run: string): MemoryToken[] {
  if (opensNegatedGroup(run)) return [NOT, ...groupTokens(groupRun(run))];
  return groupTokens(run);
}

/**
 * Drops the minus characters that read as the single `NOT` before the group a run opens, so a negated group's
 * run is handled as `groupTokens` handles any run that starts with `(`. Any other run comes back as it is.
 */
function groupRun(run: string): string {
  return opensNegatedGroup(run) ? run.replace(LEADING_MINUSES, '') : run;
}

/**
 * Reports whether a run made of one or more minus characters and then `(` opens a group its own run never closes,
 * as in `alpha -("beta")`, `alpha --("beta")`, or `alpha -(beta OR gamma)`. Its minus characters then read as one
 * `NOT` and its parenthesis as `OPEN`. A balanced `-(beta)` keeps its word form, because its parentheses close
 * inside the run.
 */
function opensNegatedGroup(run: string): boolean {
  return NEGATED_GROUP_OPENER.test(run) && countOf(run, '(') > countOf(run, ')');
}

function groupTokens(run: string): MemoryToken[] {
  const { opens, rest } = splitOpens(run);
  let end = rest.length;
  let balance = countOf(rest, ')') - countOf(rest, '(');
  while (end > 0 && rest.charAt(end - 1) === ')' && balance > 0) {
    end -= 1;
    balance -= 1;
  }
  const closes = rest.length - end;
  return [...repeat(OPEN, opens), ...wordTokens(rest.slice(0, end)), ...repeat(CLOSE, closes)];
}

/**
 * Maps one word run to its tokens. A minus before a run that holds a Unicode letter or number reads as `NOT`, so
 * `alpha -beta` excludes `beta` rather than searching for `"-beta"`, which FTS5 reads as `beta`. A lone `-` holds
 * no letter or number, so it is dropped as `wordToken` drops any such run.
 */
function wordTokens(run: string): MemoryToken[] {
  const minus = readsMinusAsNot(run, TERM_CHARACTER.test(run));
  const word = wordToken(minus ? run.slice(1) : run);
  if (word === undefined) return [];
  return minus ? [NOT, word] : [word];
}

/**
 * Maps one word run to its token. A run with no Unicode letter or number yields no token and is dropped,
 * because FTS5 indexes no term for punctuation. A phrase made of `-` or `*` would match no row and would
 * empty every AND query it joins. A query left with no tokens is refused as `empty query`. A quoted phrase
 * follows the same rule, as `phraseToken` states.
 */
function wordToken(text: string): MemoryToken | undefined {
  if (!TERM_CHARACTER.test(text)) return undefined;
  const operator = OPERATORS.find((name) => name === text);
  if (operator !== undefined) return { kind: 'operator', name: operator };
  if (text.length > 1 && text.endsWith('*') && !text.slice(0, -1).includes('*')) {
    return { kind: 'prefix', text: text.slice(0, -1) };
  }
  return { kind: 'word', text };
}

/**
 * Maps one quoted phrase to its token. The same rule as `wordToken` applies: a phrase with no Unicode letter or
 * number, `""` included, yields no token and is dropped, so `"&"` and `""` cannot empty an AND query.
 */
function phraseToken(text: string, prefix: boolean): MemoryToken | undefined {
  if (!TERM_CHARACTER.test(text)) return undefined;
  return { kind: 'phrase', text, prefix };
}

function countOf(text: string, char: string): number {
  return [...text].filter((candidate) => candidate === char).length;
}

function repeat(token: MemoryToken, count: number): MemoryToken[] {
  return Array.from({ length: count }, () => token);
}
