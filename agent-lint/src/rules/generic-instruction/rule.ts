import { maskCode } from '../../markdown/mask-code.js';
import { isWhitespaceGap, phraseMatches, wordSegments, type WordSegment } from '../../markdown/phrase-matches.js';
import { positionAt } from '../../markdown/position.js';
import type { Rule } from '../../rule.js';

interface GenericEntry {
  phrase: string;
  qualifiers: readonly string[];
  allowInterveningWord: boolean;
  allowPunctuationQualifier: boolean;
  wordCount: number;
}

function alwaysEntry(phrase: string): GenericEntry {
  return {
    phrase,
    qualifiers: [],
    allowInterveningWord: false,
    allowPunctuationQualifier: false,
    wordCount: wordSegments(phrase).length,
  };
}

function qualifiedEntry(
  phrase: string,
  qualifiers: readonly string[],
  allowInterveningWord = false,
  allowPunctuationQualifier = false,
): GenericEntry {
  return {
    phrase,
    qualifiers,
    allowInterveningWord,
    allowPunctuationQualifier,
    wordCount: wordSegments(phrase).length,
  };
}

const GENERIC_ENTRIES: readonly GenericEntry[] = [
  alwaysEntry('write clean code'),
  alwaysEntry('write clean and maintainable code'),
  alwaysEntry('write clean, maintainable code'),
  alwaysEntry('follow best practices'),
  alwaysEntry('keep it simple'),
  alwaysEntry('be consistent'),
  alwaysEntry('use proper indentation'),
  alwaysEntry('document your code'),
  alwaysEntry('be helpful'),
  alwaysEntry('be accurate'),
  alwaysEntry('be thorough'),
  alwaysEntry('do your best'),
  alwaysEntry('use proper syntax'),
  alwaysEntry('write valid code'),
  alwaysEntry('read this carefully'),
  alwaysEntry('read these instructions carefully'),
  alwaysEntry('follow these instructions'),
  alwaysEntry('follow the instructions'),
  qualifiedEntry('handle errors', ['with', 'using', 'via', 'by'], true),
  qualifiedEntry('write tests', ['for', 'that', 'using', 'with', 'in']),
  qualifiedEntry('follow the style guide', ['at', 'in', 'from'], false, true),
  alwaysEntry('use descriptive names'),
  alwaysEntry('use descriptive naming'),
  alwaysEntry('use descriptive variable names'),
];

const GENERIC_PHRASES: readonly string[] = GENERIC_ENTRIES.map((entry) => entry.phrase);

function canonicalPhrase(text: string): string {
  let result = '';
  let inWhitespace = false;
  for (const character of text.replaceAll('’', "'").toLowerCase()) {
    if (character === ' ' || character === '\t' || character === '\r' || character === '\n') {
      if (!inWhitespace && result !== '') {
        result += ' ';
      }
      inWhitespace = true;
    } else {
      result += character;
      inWhitespace = false;
    }
  }
  return result.trim();
}

const ENTRY_BY_CANONICAL_PHRASE = new Map<string, GenericEntry>(
  GENERIC_ENTRIES.map((entry) => [canonicalPhrase(entry.phrase), entry]),
);

function followsPunctuationQualifier(masked: string, start: number): boolean {
  let lineBreaks = 0;
  let index = start;
  while (index < masked.length) {
    const character = masked[index];
    if (character === ' ' || character === '\t') {
      index += 1;
    } else if (character === '\r') {
      lineBreaks += 1;
      index += masked[index + 1] === '\n' ? 2 : 1;
    } else if (character === '\n') {
      lineBreaks += 1;
      index += 1;
    } else {
      break;
    }
  }
  if (lineBreaks > 1) {
    return false;
  }
  const character = masked[index];
  return character === ':' || character === '(' || character === '[';
}

function isSparedByQualifier(
  entry: GenericEntry,
  masked: string,
  words: readonly WordSegment[],
  matchOffset: number,
): boolean {
  if (entry.qualifiers.length === 0 && !entry.allowPunctuationQualifier) {
    return false;
  }
  const firstIndex = words.findIndex((segment) => segment.index === matchOffset);
  if (firstIndex < 0 || entry.wordCount === 0) {
    return false;
  }
  const lastIndex = firstIndex + entry.wordCount - 1;
  const last = words[lastIndex];
  if (last === undefined) {
    return false;
  }
  if (entry.allowPunctuationQualifier && followsPunctuationQualifier(masked, last.end)) {
    return true;
  }
  const next = words[lastIndex + 1];
  if (next === undefined || !isWhitespaceGap(masked.slice(last.end, next.index), false)) {
    return false;
  }
  if (entry.qualifiers.includes(next.normalized)) {
    return true;
  }
  if (!entry.allowInterveningWord) {
    return false;
  }
  const following = words[lastIndex + 2];
  if (following === undefined || !isWhitespaceGap(masked.slice(next.end, following.index), false)) {
    return false;
  }
  return entry.qualifiers.includes(following.normalized);
}

export const genericInstruction: Rule = {
  id: 'generic-instruction',
  explanation: 'Instruction files should not restate generic advice the agent already follows.',
  check: (file, report) => {
    const masked = maskCode(file.text);
    const words = wordSegments(masked);
    for (const match of phraseMatches(masked, GENERIC_PHRASES)) {
      const entry = ENTRY_BY_CANONICAL_PHRASE.get(canonicalPhrase(match.text));
      if (entry !== undefined && isSparedByQualifier(entry, masked, words, match.offset)) {
        continue;
      }
      const { line, column } = positionAt(masked, match.offset);
      report(line, column, `Generic instruction: ${match.text}`);
    }
  },
};
