import { isScriptDelimiter } from '../../markdown/referenced-paths.js';
import { createCommandReader, kept } from './command-position.js';
import { createShellScanner } from './shell-parts.js';
import type { ShellPart } from './shell-parts.js';
import { followsQuotedKey } from './spaced-path.js';

const WEB_ADDRESS = /[A-Za-z][A-Za-z0-9+.-]{1,31}:\/\/(?:[^\s`()[\]"',;|&]|&(?!&))*/g;
const SPACE_IN_DOUBLE_QUOTES = /[^\s"`]*[ \t]/y;
const SPACE_IN_SINGLE_QUOTES = /[^\s'`]*[ \t]/y;

function holdsSpace(text: string, quote: ShellPart): boolean {
  const pattern = quote.opener === '"' ? SPACE_IN_DOUBLE_QUOTES : SPACE_IN_SINGLE_QUOTES;
  pattern.lastIndex = quote.start;
  return pattern.test(text);
}

function isEscaped(text: string, offset: number): boolean {
  let start = offset;
  while (text[start - 1] === '\\') {
    start -= 1;
  }
  return (offset - start) % 2 === 1;
}

/**
 * Tells whether an offset lies in quoted text that is one word. Text given to `-c` or `eval`
 * is a command, and text that stands alone and holds a space can be one, so its own quotes
 * decide.
 */
function createQuotedWordCheck(text: string, isCode: boolean) {
  const line = createShellScanner(text, isCode);
  const quotes = new Map<number, ReturnType<typeof createShellScanner>>();
  const commands = new Map<number, ReturnType<typeof createCommandReader>>();
  const verdicts = new Map<number, boolean>();

  function canBeCommand(quote: ShellPart): boolean {
    const { commandStart, wordStart } = quote.outer ?? quote;
    const next = isCode
      ? kept(commands, commandStart, (start) => createCommandReader(text, start))(wordStart).next
      : undefined;
    if (next !== undefined) {
      return next === 'command';
    }
    const isJoined = wordStart < quote.start - 1 && !followsQuotedKey(text, quote.start - 1);
    return !isJoined && holdsSpace(text, quote);
  }

  return (offset: number): boolean => {
    let part = line.partAt(offset);
    while (part.opener === '"' || part.opener === "'") {
      const quote = part;
      if (!kept(verdicts, quote.start, () => canBeCommand(quote))) {
        return true;
      }
      part = kept(quotes, quote.start, (start) => createShellScanner(text, isCode, start)).partAt(offset);
    }
    return false;
  };
}

function addressAmpersands(text: string): Set<number> {
  const offsets = new Set<number>();
  for (const { 0: address, index } of text.matchAll(WEB_ADDRESS)) {
    for (let at = address.indexOf('&'); at !== -1; at = address.indexOf('&', at + 1)) {
      offsets.add(index + at);
    }
  }
  return offsets;
}

/**
 * Tells whether a character ends a script path. A single `&` doesn't when it is part of a
 * quoted word or a web address, or when a backslash escapes it in code.
 */
export function createScriptDelimiter(text: string, isCode: (offset: number) => boolean) {
  const literal = addressAmpersands(text);
  const isQuotedWord = { code: createQuotedWordCheck(text, true), prose: createQuotedWordCheck(text, false) };
  for (let at = text.indexOf('&'); at !== -1; at = text.indexOf('&', at + 1)) {
    const inCode = isCode(at);
    const isDouble = text[at - 1] === '&' || text[at + 1] === '&';
    if (inCode && isEscaped(text, at)) {
      literal.add(at);
    } else if (!isDouble && isQuotedWord[inCode ? 'code' : 'prose'](at)) {
      literal.add(at);
    }
  }
  return (char: string, offset: number): boolean => isScriptDelimiter(char) && !literal.has(offset);
}
