import { describe, expect, it } from 'vitest';
import { createJoinedPrefix } from './joined-prefix.js';

describe('createJoinedPrefix', () => {
  it.each([
    ['code', true],
    ['prose', false],
  ])('finds the same prefixes in %s when the offsets go backward', (_, isCode) => {
    const text = '$dir"a/x.sh" "b/x.sh" --out="c/x.sh"';
    const prefixAt = createJoinedPrefix(text, isCode);
    expect(prefixAt(text.indexOf('c/x.sh'))).toBe('--out="');
    expect(prefixAt(text.indexOf('b/x.sh'))).toBe('"');
    expect(prefixAt(text.indexOf('a/x.sh'))).toBe('$dir"');
    expect(prefixAt(text.indexOf('c/x.sh'))).toBe('--out="');
  });
});
