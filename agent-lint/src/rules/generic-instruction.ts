import { maskCode } from '../markdown/mask-code.js';
import { phraseMatches } from '../markdown/phrase-matches.js';
import { positionAt } from '../markdown/position.js';
import type { Rule } from '../rule.js';

interface GenericEntry {
  phrase: string;
  qualifiers: readonly string[];
  allowInterveningWord: boolean;
  allowPunctuationQualifier: boolean;
}

function alwaysEntry(phrase: string): GenericEntry {
  return { phrase, qualifiers: [], allowInterveningWord: false, allowPunctuationQualifier: false };
}

function qualifiedEntry(
  phrase: string,
  qualifiers: readonly string[],
  allowInterveningWord = false,
  allowPunctuationQualifier = false,
): GenericEntry {
  return { phrase, qualifiers, allowInterveningWord, allowPunctuationQualifier };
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

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

interface WordSegmentInfo {
  normalized: string;
  index: number;
  end: number;
}

function normalizeWord(word: string): string {
  return word.replaceAll("'", '’').toLowerCase();
}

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

function wordSegments(text: string): WordSegmentInfo[] {
  const segments: WordSegmentInfo[] = [];
  for (const part of wordSegmenter.segment(text)) {
    if (part.isWordLike) {
      segments.push({
        normalized: normalizeWord(part.segment),
        index: part.index,
        end: part.index + part.segment.length,
      });
    }
  }
  return segments;
}

function isValidGap(gap: string): boolean {
  let lineBreaks = 0;
  let index = 0;
  while (index < gap.length) {
    const character = gap[index];
    if (character === ' ' || character === '\t') {
      index += 1;
    } else if (character === '\r') {
      lineBreaks += 1;
      index += gap[index + 1] === '\n' ? 2 : 1;
    } else if (character === '\n') {
      lineBreaks += 1;
      index += 1;
    } else {
      return false;
    }
  }
  return lineBreaks <= 1;
}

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

function isSparedByQualifier(entry: GenericEntry, masked: string, matchText: string, matchOffset: number): boolean {
  if (entry.qualifiers.length === 0 && !entry.allowPunctuationQualifier) {
    return false;
  }
  const words = wordSegments(masked);
  const matchedWordCount = wordSegments(matchText).length;
  const firstIndex = words.findIndex((segment) => segment.index === matchOffset);
  if (firstIndex < 0 || matchedWordCount === 0) {
    return false;
  }
  const lastIndex = firstIndex + matchedWordCount - 1;
  const last = words[lastIndex];
  if (last === undefined) {
    return false;
  }
  if (entry.allowPunctuationQualifier && followsPunctuationQualifier(masked, last.end)) {
    return true;
  }
  const next = words[lastIndex + 1];
  if (next === undefined || !isValidGap(masked.slice(last.end, next.index))) {
    return false;
  }
  if (entry.qualifiers.includes(next.normalized)) {
    return true;
  }
  if (!entry.allowInterveningWord) {
    return false;
  }
  const following = words[lastIndex + 2];
  if (following === undefined || !isValidGap(masked.slice(next.end, following.index))) {
    return false;
  }
  return entry.qualifiers.includes(following.normalized);
}

export const genericInstruction: Rule = {
  id: 'generic-instruction',
  explanation: 'Instruction files should not restate generic advice the agent already follows.',
  check: (file, report) => {
    const masked = maskCode(file.text);
    for (const match of phraseMatches(masked, GENERIC_PHRASES)) {
      const entry = ENTRY_BY_CANONICAL_PHRASE.get(canonicalPhrase(match.text));
      if (entry !== undefined && isSparedByQualifier(entry, masked, match.text, match.offset)) {
        continue;
      }
      const { line, column } = positionAt(masked, match.offset);
      report(line, column, `Generic instruction: ${match.text}`);
    }
  },
};
