import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recordMemory } from './actions.js';
import { initMemoryDirectory, memoryStorePath } from './directory.js';
import { searchMemory } from './search.js';

const ID = '3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b';
const REFUSAL_EXAMPLE = 'Example: "exact phrase" OR prefix* AND NOT term';

let projectDir: string;

function record(content: string, extra: { title?: string; refs?: string[] } = {}): void {
  recordMemory({ memory: ID, action: 'record', content, ...extra });
}

function search(query: string | undefined, limit?: number, memory = ID) {
  return searchMemory({ memory, action: 'search', ...(query !== undefined && { query }), ...(limit !== undefined && { limit }) });
}

function hitsOf(query: string, limit?: number): { id: number; title: string; snippet: string }[] {
  const result = search(query, limit);
  expect(result.isError).toBe(false);
  return JSON.parse(result.text) as { id: number; title: string; snippet: string }[];
}

function idsOf(query: string): number[] {
  return hitsOf(query)
    .map((hit) => hit.id)
    .toSorted((a, b) => a - b);
}

beforeEach(() => {
  projectDir = mkdtempSync(path.join(tmpdir(), 'janus-memory-search-'));
  initMemoryDirectory(projectDir);
});

afterEach(() => {
  rmSync(projectDir, { recursive: true, force: true });
});

describe('searchMemory results', () => {
  it('returns [] when nothing matches, on a store with rows and on a new store', () => {
    expect(search('anything')).toEqual({ text: '[]', isError: false });
    record('alpha');
    expect(search('zebra')).toEqual({ text: '[]', isError: false });
  });

  it('returns at most ten hits with no limit and at most the limit otherwise', () => {
    for (let n = 0; n < 12; n += 1) record(`shared word ${n}`);
    expect(hitsOf('shared')).toHaveLength(10);
    expect(hitsOf('shared', 3)).toHaveLength(3);
    expect(hitsOf('shared', 50)).toHaveLength(12);
  });

  it('puts the best match first, and a word in a title outranks the same word in content', () => {
    record('the word appears only in content');
    record('something else', { title: 'word' });
    expect(hitsOf('word').map((hit) => hit.id)).toEqual([2, 1]);
    expect(hitsOf('word', 1).map((hit) => hit.id)).toEqual([2]);
  });

  it('gives each hit the five keys in order and no content key', () => {
    record('body of the record', { title: 'Handler', refs: ['src/a.ts#a'] });
    const [hit] = hitsOf('body');
    expect(Object.keys(hit ?? {})).toEqual(['id', 'title', 'refs', 'updated', 'snippet']);
    expect(hit).not.toHaveProperty('content');
  });

  it('shortens a long snippet to 32 tokens with no highlight markers', () => {
    const words = Array.from({ length: 80 }, (_, n) => `w${n}`);
    record(`${words.slice(0, 40).join(' ')} needle ${words.slice(40).join(' ')}`);
    const [hit] = hitsOf('needle');
    const snippet = hit?.snippet ?? '';
    expect(snippet).toContain('needle');
    expect(snippet).toContain('…');
    expect(snippet).not.toMatch(/[<>[\]]/);
    expect(snippet.split(/\s+/).filter((token) => token !== '…').length).toBeLessThanOrEqual(32);
  });
});

describe('searchMemory queries', () => {
  beforeEach(() => {
    record('alpha beta gamma');
    record('exact phrase here');
    record('phrase exact here');
    record('foobar and foo', { title: 'prefix' });
    record('alpha delta');
  });

  it('finds a keyword', () => {
    expect(search('gamma')).toMatchObject({ isError: false });
    expect(idsOf('gamma')).toEqual([1]);
  });

  it('finds a quoted phrase in order', () => {
    expect(idsOf('"exact phrase"')).toEqual([2]);
  });

  it('finds a prefix', () => {
    expect(idsOf('foo*')).toEqual([4]);
    expect(idsOf('alp*')).toEqual([1, 5]);
  });

  it('finds a Boolean query with parentheses', () => {
    expect(idsOf('(beta OR delta) AND alpha')).toEqual([1, 5]);
    expect(idsOf('alpha NOT beta')).toEqual([5]);
    expect(idsOf('(beta OR delta) AND NOT alpha')).toEqual([]);
  });

  it('returns compact JSON', () => {
    const { text } = search('gamma');
    expect(text).toBe(JSON.stringify(JSON.parse(text)));
  });

  it('finds identifier parts through the identifier text', () => {
    record('createHandler registers validateQuestionArgs');
    expect(idsOf('question args')).toEqual([6]);
  });
});

describe('searchMemory refusals', () => {
  it('refuses an unbalanced quote and creates no store file', () => {
    expect(search('"unbalanced')).toEqual({
      text: `Invalid memory search: unbalanced quote. ${REFUSAL_EXAMPLE}`,
      isError: true,
    });
    expect(existsSync(memoryStorePath(ID))).toBe(false);
  });

  it.each([undefined, '', '   \t'])('refuses the query %j as an empty query and creates no store file', (query) => {
    expect(search(query)).toEqual({ text: `Invalid memory search: empty query. ${REFUSAL_EXAMPLE}`, isError: true });
    expect(existsSync(memoryStorePath(ID))).toBe(false);
  });

  it.each([
    ['99 opening parentheses around one word', `${'('.repeat(99)}a${')'.repeat(99)}`],
    ['100 opening parentheses around one word', `${'('.repeat(100)}a${')'.repeat(100)}`],
    ['30 mixed OR and AND groups', `${'(a OR b AND '.repeat(30)}c${')'.repeat(30)}`],
    ['40 nested negated groups', `${'a NOT ('.repeat(40)}c${')'.repeat(40)}`],
  ])('refuses %s that the engine cannot parse and creates no store file', (_name, query) => {
    expect(search(query)).toEqual({ text: `Invalid memory search: nested too deeply. ${REFUSAL_EXAMPLE}`, isError: true });
    expect(existsSync(memoryStorePath(ID))).toBe(false);
  });

  it('still searches 97 nested parentheses and a chain of 200 negations', () => {
    record('alpha beta');
    expect(idsOf(`${'('.repeat(97)}alpha${')'.repeat(97)}`)).toEqual([1]);
    expect(idsOf(`alpha${' -b'.repeat(200)}`)).toEqual([1]);
  });

  it('creates the store and returns [] for a well-formed id with no store file', () => {
    expect(existsSync(memoryStorePath(ID))).toBe(false);
    expect(search('anything')).toEqual({ text: '[]', isError: false });
    expect(existsSync(memoryStorePath(ID))).toBe(true);
  });
});
