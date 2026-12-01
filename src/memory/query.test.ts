import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { parseMemoryQuery } from './query.js';

function translate(query: string): string {
  const result = parseMemoryQuery(query);
  if (!('match' in result)) throw new Error(result.error);
  return result.match;
}

describe('parseMemoryQuery translations', () => {
  it.each([
    ['hello', '"hello"'],
    ['"exact phrase"', '"exact phrase"'],
    ['foo*', '"foo"*'],
    ['"exact phrase"*', '"exact phrase"*'],
    ['"a"*b', '"a"* AND "b"'],
    ['alpha "&"', '"alpha"'],
    ['alpha ""', '"alpha"'],
    ['a - b', '"a" AND "b"'],
    ['alpha - beta', '"alpha" AND "beta"'],
    ['alpha -beta', '"alpha" NOT "beta"'],
    ['alpha -"beta"', '"alpha" NOT "beta"'],
    ['alpha --"beta"', '"alpha" NOT "beta"'],
    ['alpha ---"beta"', '"alpha" NOT "beta"'],
    ['alpha -x"beta"', '"alpha" NOT "x" AND "beta"'],
    ['alpha -"&"', '"alpha"'],
    ['"x"-"beta"', '"x" NOT "beta"'],
    ['alpha -("beta")', '"alpha" NOT ("beta")'],
    ['alpha -("beta" OR "gamma")', '"alpha" NOT ("beta" OR "gamma")'],
    ['alpha -(beta OR gamma)', '"alpha" NOT ("beta" OR "gamma")'],
    ['alpha --("beta")', '"alpha" NOT ("beta")'],
    ['alpha ---(beta OR gamma)', '"alpha" NOT ("beta" OR "gamma")'],
    ['alpha --(beta)', '"alpha" NOT "-(beta)"'],
    ['alpha -(beta)', '"alpha" NOT "(beta)"'],
    ['alpha-"beta"', '"alpha-" AND "beta"'],
    ['foo**', '"foo**"'],
    ['a AND (b OR c)', '"a" AND ("b" OR "c")'],
    ['a OR b AND c', '"a" OR "b" AND "c"'],
    ['a b', '"a" AND "b"'],
    ['and or not', '"and" AND "or" AND "not"'],
    ['a OR b AND NOT c', '"a" OR "b" NOT "c"'],
    ['a AND NOT b', '"a" NOT "b"'],
    ['a NOT b', '"a" NOT "b"'],
    ['"exact phrase" OR prefix* AND NOT term', '"exact phrase" OR "prefix"* NOT "term"'],
    ['src/mcp/handler.ts', '"src/mcp/handler.ts"'],
    ['foo()', '"foo()"'],
    ['(foo())', '("foo()")'],
    ['(a OR b)', '("a" OR "b")'],
    ['(a b)', '("a" AND "b")'],
  ])('translates %j', (query, expected) => {
    expect(translate(query)).toBe(expected);
  });

  it('never emits a match for a refused query', () => {
    for (const query of ['"unbalanced', 'AND "unclosed', '(a OR b', 'b)', '()', 'NOT term']) {
      expect(parseMemoryQuery(query)).not.toHaveProperty('match');
    }
  });
});

describe('parseMemoryQuery refusals', () => {
  it('reports an unclosed quote', () => {
    expect(parseMemoryQuery('"unbalanced')).toEqual({ error: 'unbalanced quote' });
    expect(parseMemoryQuery('AND "unclosed')).toEqual({ error: 'unbalanced quote' });
  });

  it('reports unbalanced parentheses', () => {
    expect(parseMemoryQuery('(a OR b')).toEqual({ error: 'unbalanced parentheses' });
    expect(parseMemoryQuery('b)')).toEqual({ error: 'unbalanced parentheses' });
    expect(parseMemoryQuery(')')).toEqual({ error: 'unbalanced parentheses' });
    expect(parseMemoryQuery('alpha -(beta')).toEqual({ error: 'unbalanced parentheses' });
    expect(parseMemoryQuery('alpha --(beta')).toEqual({ error: 'unbalanced parentheses' });
  });

  it('reports a dangling operator or an empty group', () => {
    expect(parseMemoryQuery('()')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('(NOT a)')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('AND b')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('a OR')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('NOT term')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('-beta')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('-"beta"')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('-("beta")')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('--"beta"')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('alpha (-"beta")')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('alpha (--"beta")')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('alpha -(-"beta")')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('alpha --(--"beta")')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('--("beta")')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('a OR NOT b')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('a AND NOT')).toEqual({ error: 'dangling operator' });
  });

  it('reports an empty query for a missing, blank, or empty phrase', () => {
    expect(parseMemoryQuery(undefined)).toEqual({ error: 'empty query' });
    expect(parseMemoryQuery('')).toEqual({ error: 'empty query' });
    expect(parseMemoryQuery(' '.repeat(3))).toEqual({ error: 'empty query' });
    expect(parseMemoryQuery('""')).toEqual({ error: 'empty query' });
  });

  it('refuses a query whose words hold no letter or digit', () => {
    for (const query of ['*', '-', '- * _', '"&"']) {
      expect(parseMemoryQuery(query)).toEqual({ error: 'empty query' });
    }
    expect(parseMemoryQuery('(-)')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('("&")')).toEqual({ error: 'dangling operator' });
    expect(parseMemoryQuery('("")')).toEqual({ error: 'dangling operator' });
  });

  it('refuses a query nested past the depth limit instead of overflowing the stack', () => {
    expect(parseMemoryQuery('('.repeat(500) + 'a')).toEqual({ error: 'nested too deeply' });
  });

  it('still translates modest nesting within the depth limit', () => {
    expect(translate('((a OR b))')).toBe('(("a" OR "b"))');
  });

  it('refuses a query longer than the length limit before tokenizing it', () => {
    expect(parseMemoryQuery('a'.repeat(1001))).toEqual({ error: 'query too long' });
    expect(parseMemoryQuery(')'.repeat(50_000))).toEqual({ error: 'query too long' });
  });

  it('still translates a query of exactly the length limit', () => {
    expect(translate('a'.repeat(1000))).toBe(`"${'a'.repeat(1000)}"`);
  });

  it('strips a long run of unmatched closing parentheses in one pass', () => {
    expect(parseMemoryQuery(`a${')'.repeat(999)}`)).toEqual({ error: 'unbalanced parentheses' });
  });
});

describe('parseMemoryQuery against FTS5', () => {
  it('matches the rows FTS5 returns for translated boolean operators', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE VIRTUAL TABLE docs USING fts5(body)');
    db.exec(
      "INSERT INTO docs(body) VALUES ('alpha beta'), ('src/mcp/handler.ts foo()'), ('prefix term'), ('plain - dash'), ('exact phrase here'), ('alpha'), ('beta'), ('alpha gamma'), ('beta gamma')",
    );
    const statement = db.prepare('SELECT rowid FROM docs WHERE docs MATCH ? ORDER BY rowid');
    const rowids = (match: string) => statement.all(match).map((row) => row.rowid);
    for (const query of ['src/mcp/handler.ts', 'foo*', 'a OR b AND NOT c', '"exact phrase" OR prefix* AND NOT term', 'foo()']) {
      expect(() => statement.all(translate(query))).not.toThrow();
    }
    expect(rowids(translate('alpha - beta'))).toEqual([1]);
    expect(rowids(translate('"exact phrase"*'))).toEqual([5]);
    expect(rowids(translate('alpha OR beta AND gamma'))).toEqual([1, 6, 8, 9]);
    expect(rowids(translate('alpha OR beta NOT gamma'))).toEqual([1, 6, 7, 8]);
    expect(rowids(translate('alpha AND NOT beta'))).toEqual([6, 8]);
    expect(rowids(translate('alpha -beta'))).toEqual([6, 8]);
    expect(rowids(translate('alpha -"beta"'))).toEqual(rowids(translate('alpha AND NOT beta')));
    expect(rowids(translate('alpha --"beta"'))).toEqual(rowids(translate('alpha AND NOT beta')));
    expect(rowids(translate('alpha - "beta"'))).toEqual([1]);
    expect(rowids(translate('alpha beta'))).toEqual([1]);
    expect(parseMemoryQuery('"-"')).toEqual({ error: 'empty query' });
    expect(rowids(translate('alpha "-"'))).toEqual(rowids(translate('alpha')));
    expect(rowids(translate('alpha -("beta")'))).toEqual(rowids(translate('alpha AND NOT beta')));
    expect(rowids(translate('alpha -("beta" OR "gamma")'))).toEqual([6]);
    expect(rowids(translate('alpha --("beta")'))).toEqual(rowids(translate('alpha AND NOT beta')));
    db.close();
  });
});
