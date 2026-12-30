import { lastBefore } from './last-before.js';
import { createShellScanner } from './shell-parts.js';

export const JOINED_SHELL_CHARS = /[$=]/;
const EACH_JOINED_SHELL_CHAR = new RegExp(JOINED_SHELL_CHARS, 'g');
const JOINING_CHARS = '"\')';
const BRACKET_LIMIT = /[\s`[\]]/;

/**
 * The text of a shell word before an offset. `start` is where the word starts, and
 * `outerStart` is where it starts when a single-quoted part counts as one word.
 */
export interface JoinedPrefix {
  start: number;
  outerStart: number;
}

/**
 * Finds the text that a quote or `)` joins to the front of an offset. It is empty when neither
 * stands directly before the offset. Offsets can come in any order, and text order reads the
 * text once.
 */
export function createJoinedPrefix(text: string, isCode: boolean) {
  const scanner = createShellScanner(text, isCode);

  return (offset: number): JoinedPrefix => {
    if (offset === 0 || !JOINING_CHARS.includes(text[offset - 1] ?? '')) {
      return { start: offset, outerStart: offset };
    }
    const part = scanner.partAt(offset);
    return { start: part.wordStart, outerStart: (part.afterSingleQuote ?? part).wordStart };
  };
}

/** Tells whether the text from `start` to `end` holds a character that joins a shell value. */
export function createShellValueCheck(text: string) {
  const found = Array.from(text.matchAll(EACH_JOINED_SHELL_CHAR), ({ index }) => ({ offset: index }));
  return (start: number, end: number): boolean => (lastBefore(found, end)?.offset ?? -1) >= start;
}

/** Tells whether a closed bracket expression such as `[ab]` ends directly before an offset. */
export function followsBracketGlob(text: string, offset: number): boolean {
  const close = offset - 1;
  if (text[close] !== ']') {
    return false;
  }
  let at = close - 1;
  while (at >= 0 && !BRACKET_LIMIT.test(text[at])) {
    at -= 1;
  }
  return text[at] === '[' && at < close - 1;
}
