import { describe, expect, it } from 'vitest';
import { maskCode, maskFences, unclosedFenceOffset } from './mask-code.js';

describe('maskCode', () => {
  it('masks a backtick fence with an info string whole', () => {
    const input = 'before\n```ts\n[link](x.md)\n```\nafter\n';
    expect(maskCode(input)).toBe(
      `before\n${' '.repeat(5)}\n${' '.repeat(12)}\n${' '.repeat(3)}\nafter\n`,
    );
  });

  it('does not open a backtick fence when the rest of the line contains a backtick', () => {
    const input = '```ts `x`\n[link](x.md)\n';
    expect(maskCode(input)).toBe(`\`\`\`ts${' '.repeat(4)}\n[link](x.md)\n`);
  });

  it('masks a one-line triple-backtick example as a code span and leaves the next line visible', () => {
    const input = '```[link](x.md)```\n[next](y.md)\n';
    expect(maskCode(input)).toBe(`${' '.repeat(18)}\n[next](y.md)\n`);
  });

  it('masks a tilde fence', () => {
    const input = '~~~\n[a](b)\n~~~\n[x](y)\n';
    expect(maskCode(input)).toBe(`${' '.repeat(3)}\n${' '.repeat(6)}\n${' '.repeat(3)}\n[x](y)\n`);
  });

  it('does not close a 4-backtick fence on a 3-backtick line', () => {
    const input = '````\n```\n[a](b)\n````\n[c](d)\n';
    expect(maskCode(input)).toBe(
      `${' '.repeat(4)}\n${' '.repeat(3)}\n${' '.repeat(6)}\n${' '.repeat(4)}\n[c](d)\n`,
    );
  });

  it('closes on a closing fence followed only by trailing spaces', () => {
    const input = '```\n[a](b)\n```   \n[c](d)\n';
    expect(maskCode(input)).toBe(`${' '.repeat(3)}\n${' '.repeat(6)}\n${' '.repeat(6)}\n[c](d)\n`);
  });

  it('closes on a closing fence followed by a tab', () => {
    const input = '```\n[a](b)\n```\t\n[c](d)\n';
    expect(maskCode(input)).toBe(`${' '.repeat(3)}\n${' '.repeat(6)}\n${' '.repeat(4)}\n[c](d)\n`);
  });

  it('does not close on a closing line with extra text', () => {
    const input = '```\n[a](b)\n``` nope\n[c](d)\n```\n[e](f)\n';
    expect(maskCode(input)).toBe(
      `${' '.repeat(3)}\n${' '.repeat(6)}\n${' '.repeat(8)}\n${' '.repeat(6)}\n${' '.repeat(3)}\n[e](f)\n`,
    );
  });

  it('masks to end of file for an unclosed fence', () => {
    const input = '```\n[a](b)\n[c](d)';
    expect(maskCode(input)).toBe(`${' '.repeat(3)}\n${' '.repeat(6)}\n${' '.repeat(6)}`);
  });

  it('does not treat a fence-like line indented 4 spaces as a fence', () => {
    const input = '    ```\n[a](b)\n';
    expect(maskCode(input)).toBe(input);
  });

  it('opens a fence indented 3 spaces', () => {
    const input = '   ```\n[a](b)\n   ```\n[c](d)\n';
    expect(maskCode(input)).toBe(
      `${' '.repeat(6)}\n${' '.repeat(6)}\n${' '.repeat(6)}\n[c](d)\n`,
    );
  });

  it('masks a length-2 code span containing a single backtick', () => {
    const input = '``a ` b``\n[x](y)\n';
    expect(maskCode(input)).toBe(`${' '.repeat(9)}\n[x](y)\n`);
  });

  it('leaves an unmatched run unmasked and masks a later matched pair', () => {
    const input = '`a [x](y) ``b`` [z](w)\n';
    expect(maskCode(input)).toBe(`\`a [x](y) ${' '.repeat(5)} [z](w)\n`);
  });

  it('masks a code span crossing a newline and keeps the newline', () => {
    const input = '`a\nb` [x](y)\n';
    expect(maskCode(input)).toBe('  \n   [x](y)\n');
  });

  it('keeps a link whose text is a code span checkable', () => {
    expect(maskCode('[`x`](../y.md)\n')).toBe('[   ](../y.md)\n');
  });

  it('preserves length and line positions and turns a tab inside code into one space', () => {
    const input = '\t`a\tb`\nnext\n';
    const masked = maskCode(input);
    expect(masked).toBe(`\t${' '.repeat(5)}\nnext\n`);
    expect(masked.length).toBe(input.length);
    expect(masked.split('\n').map((line) => line.length)).toEqual(input.split('\n').map((line) => line.length));
  });
});

describe('maskFences', () => {
  it('blanks fenced blocks and leaves inline code spans intact', () => {
    const input = 'before `a/b.md` after\n```md\n`x/y.md`\n```\nafter `c/d.md`\n';
    const masked = maskFences(input);
    expect(masked).toBe(
      `before \`a/b.md\` after\n${' '.repeat(5)}\n${' '.repeat(8)}\n${' '.repeat(3)}\nafter \`c/d.md\`\n`,
    );
    expect(masked.length).toBe(input.length);
    expect(masked.split('\n').map((line) => line.length)).toEqual(
      input.split('\n').map((line) => line.length),
    );
  });

  it('masks a tilde fence to the end of an unclosed fence but stops at a closing fence', () => {
    expect(maskFences('~~~\n[a](b)\n~~~\n`x/y.md`\n')).toBe(
      `${' '.repeat(3)}\n${' '.repeat(6)}\n${' '.repeat(3)}\n\`x/y.md\`\n`,
    );
    expect(maskFences('```\n`x/y.md`')).toBe(`${' '.repeat(3)}\n${' '.repeat(8)}`);
  });

  it('preserves length and line positions and turns a tab inside a fence into one space', () => {
    const input = '   ```\na\tb\n   ```\n`a/b.md`\n';
    const masked = maskFences(input);
    expect(masked).toBe(
      `${' '.repeat(6)}\n${' '.repeat(3)}\n${' '.repeat(6)}\n\`a/b.md\`\n`,
    );
    expect(masked.length).toBe(input.length);
    expect(masked.split('\n').map((line) => line.length)).toEqual(
      input.split('\n').map((line) => line.length),
    );
  });
});

describe('unclosedFenceOffset', () => {
  it('returns the offset of the first backtick of an unclosed backtick fence', () => {
    expect(unclosedFenceOffset('before\n```\ncode\n')).toBe(7);
  });

  it('returns the offset of the first tilde of an unclosed tilde fence indented three spaces', () => {
    expect(unclosedFenceOffset('ab\n   ~~~\ncode\n')).toBe(6);
  });

  it('returns the offset of the opening fence of a 4-backtick fence followed only by a 3-backtick line', () => {
    expect(unclosedFenceOffset('````\n```\ncode\n')).toBe(0);
  });

  it('returns null for a closed fence', () => {
    expect(unclosedFenceOffset('```\ncode\n```\nafter\n')).toBeNull();
  });
});
