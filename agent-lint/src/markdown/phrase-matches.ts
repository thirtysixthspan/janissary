const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

export interface PhraseMatch {
  offset: number;
  text: string;
}

export interface WordSegment {
  normalized: string;
  index: number;
  end: number;
}

interface PhrasePattern {
  words: string[];
  gaps: string[];
}

function normalizeWord(word: string): string {
  return word.replaceAll("'", '’').toLowerCase();
}

export function wordSegments(text: string): WordSegment[] {
  const segments: WordSegment[] = [];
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

function phrasePunctuation(gap: string): string {
  let punctuation = '';
  for (const character of gap) {
    if (character !== ' ' && character !== '\t' && character !== '\r' && character !== '\n') {
      punctuation += character;
    }
  }
  return punctuation;
}

function phrasePattern(phrase: string): PhrasePattern | null {
  const segments = wordSegments(phrase);
  if (segments.length === 0) {
    return null;
  }
  const gaps: string[] = [];
  for (let index = 1; index < segments.length; index += 1) {
    const previous = segments[index - 1];
    const current = segments[index];
    if (previous !== undefined && current !== undefined) {
      gaps.push(phrasePunctuation(phrase.slice(previous.end, current.index)));
    }
  }
  return { words: segments.map((segment) => segment.normalized), gaps };
}

export function isWhitespaceGap(gap: string, requireWhitespace: boolean): boolean {
  let lineBreaks = 0;
  let sawWhitespace = false;
  let index = 0;
  while (index < gap.length) {
    const character = gap[index];
    if (character === ' ' || character === '\t') {
      sawWhitespace = true;
      index += 1;
    } else if (character === '\r') {
      sawWhitespace = true;
      lineBreaks += 1;
      index += gap[index + 1] === '\n' ? 2 : 1;
    } else if (character === '\n') {
      sawWhitespace = true;
      lineBreaks += 1;
      index += 1;
    } else {
      return false;
    }
  }
  return lineBreaks <= 1 && (!requireWhitespace || sawWhitespace);
}

function gapMatches(textGap: string, punctuation: string): boolean {
  if (!textGap.startsWith(punctuation)) {
    return false;
  }
  return isWhitespaceGap(textGap.slice(punctuation.length), punctuation.length > 0);
}

function matchLengthAt(
  words: WordSegment[],
  start: number,
  pattern: PhrasePattern,
  maskedText: string,
): number {
  if (start + pattern.words.length > words.length) {
    return 0;
  }
  for (let index = 0; index < pattern.words.length; index += 1) {
    if (words[start + index]?.normalized !== pattern.words[index]) {
      return 0;
    }
  }
  for (let index = 1; index < pattern.words.length; index += 1) {
    const previous = words[start + index - 1];
    const current = words[start + index];
    if (previous === undefined || current === undefined) {
      return 0;
    }
    const textGap = maskedText.slice(previous.end, current.index);
    if (!gapMatches(textGap, pattern.gaps[index - 1] ?? '')) {
      return 0;
    }
  }
  return pattern.words.length;
}

function asWrittenText(maskedText: string, start: number, end: number): string {
  const slice = maskedText.slice(start, end);
  let text = '';
  let index = 0;
  while (index < slice.length) {
    const character = slice[index];
    if (character === '\r') {
      text += ' ';
      index += slice[index + 1] === '\n' ? 2 : 1;
    } else if (character === '\n') {
      text += ' ';
      index += 1;
    } else {
      text += character;
      index += 1;
    }
  }
  return text;
}

export function phraseMatches(maskedText: string, phrases: readonly string[]): PhraseMatch[] {
  const patterns = phrases
    .map((phrase) => phrasePattern(phrase))
    .filter((pattern): pattern is PhrasePattern => pattern !== null);
  if (maskedText.length === 0 || patterns.length === 0) {
    return [];
  }
  const words = wordSegments(maskedText);
  const matches: PhraseMatch[] = [];
  let index = 0;
  while (index < words.length) {
    let bestLength = 0;
    for (const pattern of patterns) {
      const length = matchLengthAt(words, index, pattern, maskedText);
      if (length > bestLength) {
        bestLength = length;
      }
    }
    if (bestLength === 0) {
      index += 1;
      continue;
    }
    const first = words[index];
    const last = words[index + bestLength - 1];
    if (first !== undefined && last !== undefined) {
      matches.push({ offset: first.index, text: asWrittenText(maskedText, first.index, last.end) });
    }
    index += bestLength;
  }
  return matches;
}
