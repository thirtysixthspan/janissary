import { describe, expect, it } from 'vitest';
import { createJoinedPrefix, createShellValueCheck } from './joined-prefix.js';

describe('createJoinedPrefix', () => {
  it.each([
    ['code', true],
    ['prose', false],
  ])('finds the same prefixes in %s when the offsets go backward', (_, isCode) => {
    const text = '$dir"a/x.sh" "b/x.sh" --out="c/x.sh"';
    const joinedPrefix = createJoinedPrefix(text, isCode);
    const prefixAt = (offset: number) => text.slice(joinedPrefix(offset).start, offset);
    expect(prefixAt(text.indexOf('c/x.sh'))).toBe('--out="');
    expect(prefixAt(text.indexOf('b/x.sh'))).toBe('"');
    expect(prefixAt(text.indexOf('a/x.sh'))).toBe('$dir"');
    expect(prefixAt(text.indexOf('c/x.sh'))).toBe('--out="');
  });
});

describe('createShellValueCheck', () => {
  it.each(['$', '='])('finds %s only from the start of the word up to the offset', (char) => {
    const holdsShellValue = createShellValueCheck(`ab${char}cd`);
    expect(holdsShellValue(0, 2)).toBe(false);
    expect(holdsShellValue(0, 3)).toBe(true);
    expect(holdsShellValue(2, 5)).toBe(true);
    expect(holdsShellValue(3, 5)).toBe(false);
  });

  it('judges 100,000 paths in one open quote from the start of their word', () => {
    const text = '"' + "'a/x.sh' ".repeat(100_000) + '$';
    const joinedPrefix = createJoinedPrefix(text, false);
    const holdsShellValue = createShellValueCheck(text);
    const joined = Array.from({ length: 100_000 }, (_, index) => index * 9 + 2).filter((offset) => {
      const { start } = joinedPrefix(offset);
      return start !== 0 || holdsShellValue(start, offset);
    });
    expect(joined).toEqual([]);
  });
});
