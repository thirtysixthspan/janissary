import { createShellScanner } from './shell-parts.js';
import type { ShellPart } from './shell-parts.js';

export interface CommandWords {
  first?: string;
  last?: string;
  hasComment: boolean;
  leadIn: boolean;
  // What the words so far say the next one is: a script to run or a command string.
  next?: 'script' | 'command';
}

const NO_WORDS: CommandWords = { hasComment: false, leadIn: true };
const WORD_BREAK = /^(?:\s|\\\r?\n)$/;
const ASSIGNMENT = /^[A-Za-z_]\w*=/;
const LIST_NUMBER = /^\d+[.)]$/;
const SENTENCE_START = /^[A-Z][a-z]*$/;
const LEADING_WORDS = new Set([
  '$',
  '!',
  '{',
  'if',
  'then',
  'else',
  'while',
  'until',
  'do',
  'env',
  'exec',
  'time',
  'xargs',
  'node',
]);
const INTERPRETERS = new Set(['node', 'bash', 'sh', 'zsh', 'source', '.', 'python', 'python3']);
const COMMAND_STRING_FLAG = /^-[A-Za-z]*c$/;

function leadsIntoCommand(word: string): boolean {
  return (
    LEADING_WORDS.has(word) ||
    word.startsWith('-') ||
    word.endsWith(':') ||
    ASSIGNMENT.test(word) ||
    LIST_NUMBER.test(word)
  );
}

function nextWord(word: string, next: CommandWords['next']): CommandWords['next'] {
  if (INTERPRETERS.has(word)) {
    return 'script';
  }
  if (word === 'eval' || COMMAND_STRING_FLAG.test(word)) {
    return 'command';
  }
  return word.startsWith('-') ? next : undefined;
}

function addWord(words: CommandWords, word: string): CommandWords {
  if (word === '') {
    return words;
  }
  const isComment = word === '#';
  return {
    first: words.first ?? word,
    last: word,
    hasComment: words.hasComment || isComment,
    leadIn: isComment || (words.leadIn && leadsIntoCommand(word)),
    next: nextWord(word, words.next),
  };
}

function startsCommand({ first = '', last = '', hasComment, leadIn }: CommandWords): boolean {
  const isSentence = hasComment || SENTENCE_START.test(first);
  return leadIn || (isSentence && last.toLowerCase() === 'run');
}

/**
 * Reads the words of the command at `start` up to an offset. Offsets can come in any order,
 * and text order reads the text once.
 */
export function createCommandReader(text: string, start: number) {
  const scanner = createShellScanner(text, true, start);
  let words = NO_WORDS;
  let word = '';

  function readNext(): void {
    const { index, part } = scanner;
    scanner.step();
    if (scanner.part.start !== start) {
      return;
    }
    const read = text.slice(index, scanner.index);
    if (part.start !== start) {
      word += '_';
    } else if (WORD_BREAK.test(read)) {
      words = addWord(words, word);
      word = '';
    } else {
      word += read;
    }
  }

  return (offset: number): CommandWords => {
    if (scanner.hasPassed(offset)) {
      scanner.restart();
      words = NO_WORDS;
      word = '';
    }
    while (scanner.index < offset) {
      readNext();
    }
    return addWord(words, word);
  };
}

export function kept<T>(readers: Map<number, T>, start: number, create: (start: number) => T): T {
  const reader = readers.get(start) ?? create(start);
  readers.set(start, reader);
  return reader;
}

/**
 * Finds the start of the shell word at an offset, or nothing when that word isn't the
 * command being run. `closesQuote` says that the word ends at a `"` opened before the
 * offset. Offsets can come in any order. Each reader is kept and continues where its last
 * call ended, so text order reads the text once.
 */
export function createCommandWordStart(text: string) {
  const line = createShellScanner(text, true);
  const quotes = new Map<number, ReturnType<typeof createShellScanner>>();
  const commands = new Map<number, ReturnType<typeof createCommandReader>>();

  // The text inside an open `"` is a command of its own, as in `bash -c "…"`, so it
  // is read again from the quote, where the quotes it holds count.
  function partInQuote(quote: ShellPart, offset: number): ShellPart {
    return kept(quotes, quote.start, (start) => createShellScanner(text, true, start)).partAt(offset);
  }

  function innermostPart(offset: number): ShellPart {
    let part: ShellPart = line.partAt(offset);
    while (part.opener === '"') {
      part = partInQuote(part, offset);
    }
    return part;
  }

  function partAroundQuotedWord(offset: number): ShellPart | undefined {
    const quote = line.partAt(offset);
    const isOneWord = quote.opener === '"' && partInQuote(quote, offset).wordStart === quote.start;
    return isOneWord ? quote.outer : undefined;
  }

  return (offset: number, closesQuote: boolean): number | undefined => {
    const part = closesQuote ? partAroundQuotedWord(offset) : innermostPart(offset);
    if (part === undefined) {
      return undefined;
    }
    const { commandStart } = part;
    const wordStart = Math.max(commandStart, part.wordStart);
    const wordsBefore = kept(commands, commandStart, (start) => createCommandReader(text, start));
    return startsCommand(wordsBefore(wordStart)) ? wordStart : undefined;
  };
}
