import { describe, expect, it } from 'vitest';
import { maskFences } from './mask-code.js';
import { referencedPaths } from './referenced-paths.js';

function tokens(text: string): string[] {
  return referencedPaths(text).map((path) => path.token);
}

describe('referencedPaths', () => {
  it('bounds a run at each delimiter', () => {
    const delimiters = [' ', '\t', '\n', '\r', '`', '(', ')', '[', ']', '"', "'", ',', ';', '|'];
    for (const delimiter of delimiters) {
      const text = `a/one.md${delimiter}b/two.md`;
      expect(tokens(text), JSON.stringify(delimiter)).toEqual(['a/one.md', 'b/two.md']);
    }
  });

  it('keeps an ampersand inside a default Markdown path', () => {
    expect(tokens('guides/a&b.md')).toEqual(['guides/a&b.md']);
  });

  it('ends the token before a line suffix, a fragment, and sentence punctuation', () => {
    expect(tokens('see `a/b.md:12` now')).toEqual(['a/b.md']);
    expect(tokens('see a/b.md#section now')).toEqual(['a/b.md']);
    expect(tokens('See a/b.md.')).toEqual(['a/b.md']);
    expect(tokens('See a/b.md!')).toEqual(['a/b.md']);
  });

  it('does not match a .mdx ending and continues past a non-qualifying .md to a later qualifying one', () => {
    expect(tokens('a/b.mdx')).toEqual([]);
    expect(tokens('a/b.mdx/c.md')).toEqual(['a/b.mdx/c.md']);
    expect(tokens('a/b.md-x.md')).toEqual(['a/b.md-x.md']);
    expect(tokens('a/b.md_')).toEqual([]);
  });

  it('keeps ./, ../, /, and $janissary/ prefixed forms and skips a bare filename', () => {
    expect(tokens('`./sibling.md`')).toEqual(['./sibling.md']);
    expect(tokens('`../up.md`')).toEqual(['../up.md']);
    expect(tokens('`/rooted.md`')).toEqual(['/rooted.md']);
    expect(tokens('`$janissary/ai/tasks/x.md`')).toEqual(['$janissary/ai/tasks/x.md']);
    expect(tokens('see file.md here')).toEqual([]);
  });

  it('yields only the path from a code span carrying trailing arguments', () => {
    expect(tokens('`execute ai/tasks/fix-a-bug.md "<bug text>"`')).toEqual([
      'ai/tasks/fix-a-bug.md',
    ]);
  });

  it('carries start offsets in text order starting at each run start', () => {
    const text = 'see `a/b.md` and c/d.md end';
    expect(referencedPaths(text)).toEqual([
      { token: 'a/b.md', offset: 5 },
      { token: 'c/d.md', offset: 17 },
    ]);
    const prefixed = 'run `x ./sibling.md`';
    expect(referencedPaths(prefixed)).toEqual([{ token: './sibling.md', offset: 7 }]);
  });

  it('yields at most one token per run through the first qualifying .md', () => {
    expect(tokens('a/b.md.md')).toEqual(['a/b.md']);
    expect(tokens('a/b.md:x/y.md')).toEqual(['a/b.md']);
    expect(tokens('a/b.md/c.md')).toEqual(['a/b.md/c.md']);
  });

  it('ends an explicit .md list at the first match, as the default does', () => {
    expect(referencedPaths('a/b.md.md', { extensions: ['.md'] })).toEqual([
      { token: 'a/b.md', offset: 0 },
    ]);
  });

  it('still ends at the first match when another extension is listed', () => {
    for (const extensions of [['.md', '.sh'], ['.sh', '.md']]) {
      expect(referencedPaths('a/b.md.sh', { extensions })).toEqual([
        { token: 'a/b.md', offset: 0 },
      ]);
    }
  });

  it('runs on through a repeated .md when asked for adjoining extensions', () => {
    expect(referencedPaths('a/b.md.md', { extensions: ['.md'], ending: 'adjoining' })).toEqual([
      { token: 'a/b.md.md', offset: 0 },
    ]);
  });

  it('skips an inline link destination immediately and across one line break', () => {
    expect(tokens('[link](a/b.md)')).toEqual([]);
    expect(tokens('[link](   a/b.md)')).toEqual([]);
    expect(tokens('[link](\n  a/b.md)')).toEqual([]);
    expect(tokens('[link]( \n\ta/b.md)')).toEqual([]);
  });

  it('skips a reference-definition destination immediately and across one line break', () => {
    expect(tokens('[ref]: a/b.md')).toEqual([]);
    expect(tokens('[ref]:\n\ta/b.md')).toEqual([]);
  });

  it('yields the token when two line breaks separate it from the destination opener', () => {
    expect(tokens('[link](\n\na/b.md)')).toEqual(['a/b.md']);
    expect(tokens('[ref]:\n\na/b.md')).toEqual(['a/b.md']);
    expect(tokens('[link]( \n \n a/b.md)')).toEqual(['a/b.md']);
  });

  it('yields a backticked path in link text while skipping that link destination', () => {
    expect(tokens('[`a/b.md`](c/d.md)')).toEqual(['a/b.md']);
  });

  it('skips a token containing each placeholder character', () => {
    for (const char of ['<', '>', '*', '?', '{', '}']) {
      expect(tokens(`a${char}b/c.md`), char).toEqual([]);
    }
    expect(tokens('[x](<a/b.md>)')).toEqual([]);
  });

  it('does not skip for a placeholder character after the token .md', () => {
    expect(tokens('a/b.md?')).toEqual(['a/b.md']);
    expect(tokens('a/b.md>')).toEqual(['a/b.md']);
  });

  it('skips a scheme URL and a // path at the run start', () => {
    expect(tokens('https://example.com/a/b.md')).toEqual([]);
    expect(tokens('mailto:team/a/b.md')).toEqual([]);
    expect(tokens('//example.com/a/b.md')).toEqual([]);
    expect(tokens('see https://example.com/a/b.md and c/d.md')).toEqual(['c/d.md']);
  });

  it('ends the token at the earliest qualifying extension of several, whatever their order', () => {
    const several = (text: string, extensions: string[]): string[] =>
      referencedPaths(text, { extensions, ending: 'adjoining' }).map((path) => path.token);
    for (const extensions of [['.mjs', '.sh'], ['.sh', '.mjs']]) {
      expect(several('a/one.mjs b/two.sh c/three.md', extensions)).toEqual(['a/one.mjs', 'b/two.sh']);
      expect(several('a/one.sh:b/two.mjs', extensions)).toEqual(['a/one.sh']);
      expect(several('a/one.sh-x.mjs', extensions)).toEqual(['a/one.sh-x.mjs']);
    }
  });

  it('ends the token at the longer of two extensions that begin together, whatever their order', () => {
    for (const extensions of [['.sh', '.sh.template'], ['.sh.template', '.sh']]) {
      expect(referencedPaths('a/one.sh.template b/two.sh', { extensions, ending: 'adjoining' })).toEqual([
        { token: 'a/one.sh.template', offset: 0 },
        { token: 'b/two.sh', offset: 18 },
      ]);
    }
  });

  it('runs the token on through an extension that directly follows another', () => {
    for (const extensions of [['.sh', '.mjs'], ['.mjs', '.sh']]) {
      expect(referencedPaths('a/one.sh.mjs', { extensions, ending: 'adjoining' })).toEqual([
        { token: 'a/one.sh.mjs', offset: 0 },
      ]);
    }
  });

  it('follows repeated overlapping endings in either order and stops at a gap', () => {
    for (const extensions of [['.ts', '.d.ts'], ['.d.ts', '.ts']]) {
      expect(referencedPaths('types/x.d.ts.d.ts.map.ts', { extensions, ending: 'adjoining' })).toEqual([
        { token: 'types/x.d.ts.d.ts', offset: 0 },
      ]);
    }
  });

  it('finds nothing in fenced text combined with maskFences while yielding an inline span path', () => {
    const text = '```md\nmissing/nope.md\n```\n`inline/ok.md`\n';
    const masked = maskFences(text);
    expect(referencedPaths(masked)).toEqual([
      { token: 'inline/ok.md', offset: text.indexOf('inline/ok.md') },
    ]);
    expect(tokens(maskFences('~~~\n`x/y.md`\n~~~\n'))).toEqual([]);
  });
});
