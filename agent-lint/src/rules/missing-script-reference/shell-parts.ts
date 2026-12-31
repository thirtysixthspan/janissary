import { isScriptDelimiter } from '../../markdown/referenced-paths.js';
import { skipSpacesAndTabs } from '../../markdown/spaces.js';

/** One open level of shell text: a line, a quoted part, or a parenthesized command. */
export interface ShellPart {
  start: number;
  commandStart: number;
  wordStart: number;
  opener: '' | '"' | "'" | '(';
  outer?: ShellPart;
  // The part to return to at the next `'`, whatever is open inside the quotes.
  afterSingleQuote?: ShellPart;
}

const TO_QUOTE_OR_LINE_END = /[^'`\n]*/y;
const CONTINUATION = /\\\r?\n/y;
const WORD_CHARACTER = /[\p{L}\p{N}_]/u;
const COMMAND_OPERATORS = '|&;(';

function lineStart(start: number): ShellPart {
  return { start, commandStart: start, wordStart: start, opener: '' };
}

function openPart(outer: ShellPart, opener: '"' | "'" | '(', start: number): ShellPart {
  return {
    start,
    commandStart: start,
    wordStart: opener === '(' ? start : outer.wordStart,
    opener,
    outer,
    afterSingleQuote: opener === "'" ? outer : outer.afterSingleQuote,
  };
}

function opensSingleQuote(text: string, index: number, isCode: boolean): boolean {
  const followsWord = WORD_CHARACTER.test(text[index - 1] ?? '');
  if (followsWord && !isCode) {
    return false;
  }
  TO_QUOTE_OR_LINE_END.lastIndex = index + 1;
  TO_QUOTE_OR_LINE_END.test(text);
  const end = TO_QUOTE_OR_LINE_END.lastIndex;
  if (text[end] !== "'") {
    return isCode && !followsWord;
  }
  return !WORD_CHARACTER.test(text[end + 1] ?? '');
}

function continuationEnd(text: string, index: number): number | undefined {
  CONTINUATION.lastIndex = index;
  return CONTINUATION.test(text) ? CONTINUATION.lastIndex : undefined;
}

/** Skips the spaces and tabs at an offset and, in code, the line continuations among them. */
export function skipWordGap(text: string, start: number, isCode: boolean): number {
  let index = skipSpacesAndTabs(text, start);
  let nextLine = isCode ? continuationEnd(text, index) : undefined;
  while (nextLine !== undefined) {
    index = skipSpacesAndTabs(text, nextLine);
    nextLine = continuationEnd(text, index);
  }
  return index;
}

function escapeEnd(text: string, index: number, part: ShellPart): number {
  const next = text[index + 1];
  const isLiteral = next === '`' || next === '\n' || (next === "'" && part.afterSingleQuote !== undefined);
  return isLiteral ? index + 1 : index + 2;
}

function partAfterSingleQuote(text: string, index: number, part: ShellPart, isCode: boolean): ShellPart {
  if (part.afterSingleQuote !== undefined) {
    return part.afterSingleQuote;
  }
  const opens = part.opener !== '"' && opensSingleQuote(text, index, isCode);
  return opens ? openPart(part, "'", index + 1) : part;
}

function closePart(part: ShellPart): ShellPart {
  return part.outer ?? part;
}

function partAfter(text: string, index: number, part: ShellPart, isCode: boolean): ShellPart {
  const char = text[index];
  if (char === "'") {
    return partAfterSingleQuote(text, index, part, isCode);
  }
  if (char === '"') {
    return part.opener === '"' ? closePart(part) : openPart(part, char, index + 1);
  }
  if (part.opener === '"') {
    return part;
  }
  if (char === ')') {
    return part.opener === '(' ? closePart(part) : part;
  }
  if (!isScriptDelimiter(char)) {
    return part;
  }
  const wordStart = index + 1;
  const commandStart = COMMAND_OPERATORS.includes(char) ? wordStart : part.commandStart;
  const next = { ...part, commandStart, wordStart };
  return char === '(' && part.opener === '(' ? openPart(next, char, wordStart) : next;
}

/**
 * Reads shell text forward from `start`, one character, escape, or `$(` at a time.
 * `index` is the next character to read and `part` the innermost part open there.
 */
export function createShellScanner(text: string, isCode: boolean, start = 0) {
  let index = start;
  let lastStep = -1;
  let part = lineStart(start);

  function hasPassed(offset: number): boolean {
    return offset <= lastStep;
  }

  function restart(): void {
    index = start;
    lastStep = -1;
    part = lineStart(start);
  }

  function step(): void {
    const char = text[index];
    lastStep = index;
    if (char === '\n' || char === '`') {
      index += 1;
      part = lineStart(index);
      return;
    }
    if (char === '\\') {
      const nextLine = isCode ? continuationEnd(text, index) : undefined;
      index = nextLine ?? escapeEnd(text, index, part);
      if (nextLine !== undefined && part.opener !== '"') {
        part = { ...part, wordStart: index };
      }
      return;
    }
    if (char === '$' && text[index + 1] === '(') {
      index += 2;
      part = openPart(part, '(', index);
      return;
    }
    part = partAfter(text, index, part, isCode);
    index += 1;
  }

  return {
    step,
    hasPassed,
    restart,
    get index() {
      return index;
    },
    get part() {
      return part;
    },
    /**
     * The innermost part open at an offset. Offsets can come in any order, but one behind
     * the last step reads again from `start`, so ask in text order to read the text once.
     */
    partAt(offset: number): ShellPart {
      if (hasPassed(offset)) {
        restart();
      }
      while (index < offset) {
        step();
      }
      return part;
    },
  };
}
