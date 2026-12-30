import { createCommandReader, kept } from './command-position.js';
import { JOINED_SHELL_CHARS } from './joined-prefix.js';
import { createShellScanner } from './shell-parts.js';
import type { ShellPart } from './shell-parts.js';

/**
 * A shell word that holds a space before a script path. The word is joined to a shell
 * value, or it is surely one path, or it can also be a command or sentence, and then
 * either the whole of it or its last word is the likelier path.
 */
export interface SpacedPath {
  path: string;
  offset: number;
  reading: 'joined' | 'path' | 'likely path' | 'last word';
}

const QUOTED_KEY_END = /["']:$/;
const JOINED_PART = /["')]/;
const QUOTE_OR_ESCAPE = /\\(.)|["']/g;

function isQuote(char: string | undefined): boolean {
  return char === '"' || char === "'";
}

function unquoted(word: string): string {
  return word.replace(QUOTE_OR_ESCAPE, '$1');
}

/** Tells whether a quoted key and its colon end at an offset, as in `{"run":"…"}`. */
export function followsQuotedKey(text: string, offset: number): boolean {
  return QUOTED_KEY_END.test(text.slice(Math.max(0, offset - 2), offset));
}

function afterQuote(text: string, wordStart: number): number {
  return isQuote(text[wordStart]) ? wordStart + 1 : wordStart;
}

function escapedPath(word: string, offset: number): SpacedPath {
  const isJoined = JOINED_PART.test(word) && JOINED_SHELL_CHARS.test(word);
  return { path: unquoted(word), offset, reading: isJoined ? 'joined' : 'path' };
}

/**
 * Finds the whole path that a script path ends when the space before it was quoted or
 * escaped, or nothing when the path stands as a word of its own. `previous` is the offset
 * of the script path before it. Offsets can come in any order, and text order reads the
 * text once.
 */
export function createSpacedPath(text: string, isCode: boolean) {
  const line = createShellScanner(text, isCode);
  const quotes = new Map<number, ReturnType<typeof createShellScanner>>();
  const commands = new Map<number, ReturnType<typeof createCommandReader>>();

  // Quoted text is read again from its quote, so that the words and quotes in it count.
  function innermostAt(offset: number) {
    let part: ShellPart = line.partAt(offset);
    let quote: ShellPart | undefined;
    while (isQuote(part.opener)) {
      quote = part;
      part = kept(quotes, quote.start, (start) => createShellScanner(text, isCode, start)).partAt(offset);
    }
    return { part, quote };
  }

  function firstWord(start: number): string {
    const scanner = createShellScanner(text, isCode, start);
    while (scanner.part.start !== start || scanner.part.wordStart === start) {
      scanner.step();
    }
    return text.slice(start, scanner.index);
  }

  function readingOf(quote: ShellPart, outer: ShellPart, lead: string): SpacedPath['reading'] | undefined {
    if (JOINED_SHELL_CHARS.test(lead)) {
      return 'joined';
    }
    const next = isCode
      ? kept(commands, outer.commandStart, (start) => createCommandReader(text, start))(outer.wordStart).next
      : undefined;
    if (next !== undefined) {
      return next === 'script' ? 'path' : undefined;
    }
    return (lead + firstWord(quote.start)).includes('/') ? 'likely path' : 'last word';
  }

  function quotedPath(quote: ShellPart, end: number, previous: number): SpacedPath | undefined {
    const outer = quote.outer ?? quote;
    const beforeQuote = quote.start - 1;
    const wordStart = followsQuotedKey(text, beforeQuote) ? beforeQuote : outer.wordStart;
    const offset = afterQuote(text, wordStart);
    if (offset <= previous) {
      return undefined;
    }
    const lead = text.slice(wordStart, beforeQuote);
    const reading = readingOf(quote, outer, lead);
    return reading && { path: unquoted(lead) + text.slice(quote.start, end), offset, reading };
  }

  return (tokenOffset: number, end: number, previous: number): SpacedPath | undefined => {
    const before = text[tokenOffset - 1];
    if (before !== ' ' && before !== '\t') {
      return undefined;
    }
    const { part, quote } = innermostAt(tokenOffset);
    if (part.wordStart < tokenOffset) {
      const offset = afterQuote(text, part.wordStart);
      return offset > previous ? escapedPath(text.slice(part.wordStart, end), offset) : undefined;
    }
    const isWholeText = quote?.start === part.commandStart && text[end] === quote.opener;
    return isWholeText ? quotedPath(quote, end, previous) : undefined;
  };
}
