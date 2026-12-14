import { isWhitespaceGap, wordSegments } from '../../markdown/phrase-matches.js';

export interface CompoundWord {
  text: string;
  index: number;
  end: number;
}

export function compoundWords(fenceText: string): CompoundWord[] {
  const words: CompoundWord[] = [];
  let previousEnd: number | null = null;
  for (const segment of wordSegments(fenceText)) {
    const last = words[words.length - 1];
    if (last !== undefined && previousEnd !== null && fenceText.slice(previousEnd, segment.index) === '-') {
      last.text += `-${segment.normalized}`;
      last.end = segment.end;
    } else {
      words.push({ text: segment.normalized, index: segment.index, end: segment.end });
    }
    previousEnd = segment.end;
  }
  return words;
}

export function wordAt(words: readonly CompoundWord[], index: number): string | undefined {
  return words[index]?.text;
}

export function spanGapsOk(words: readonly CompoundWord[], start: number, end: number, codeText: string): boolean {
  for (let index = start + 1; index <= end; index += 1) {
    const previous = words[index - 1];
    const current = words[index];
    if (previous === undefined || current === undefined) {
      return false;
    }
    if (!isWhitespaceGap(codeText.slice(previous.end, current.index), true)) {
      return false;
    }
  }
  return true;
}
