import {
  contentStart,
  dropTrailingCarriageReturn,
  firstNonBlankIndex,
  isBlankLine,
  isHeadingLine,
  isListItemLine,
  isTableRow,
  keyWords,
} from './line-normalization.js';
import { maskCode } from './mask-code.js';

export interface SegmentedBlock {
  firstLine: number;
  firstNonBlankColumn: number;
  words: string[];
  text: string;
}

export interface SegmentOptions {
  closeAtIndentedListItems?: boolean;
}

interface OpenBlock {
  firstLine: number;
  firstNonBlankColumn: number;
  words: string[];
  pieces: string[];
}

const MINIMUM_WORDS = 50;

function collapsedText(pieces: string[]): string {
  return pieces.join(' ').replaceAll(/\s+/g, ' ').trim();
}

export function segmentBlocks(
  text: string,
  minimumWords: number = MINIMUM_WORDS,
  options: SegmentOptions = {},
): SegmentedBlock[] {
  const closeAtIndentedListItems = options.closeAtIndentedListItems ?? false;
  const rawLines = text.split('\n');
  const maskedLines = maskCode(text).split('\n');
  const blocks: SegmentedBlock[] = [];
  let open: OpenBlock | null = null;

  const closeBlock = (): void => {
    if (open !== null && open.words.length >= minimumWords) {
      blocks.push({
        firstLine: open.firstLine,
        firstNonBlankColumn: open.firstNonBlankColumn,
        words: open.words,
        text: collapsedText(open.pieces),
      });
    }
    open = null;
  };

  for (let index = 0; index < rawLines.length; index += 1) {
    const rawLine = dropTrailingCarriageReturn(rawLines[index] ?? '');
    const maskedLine = dropTrailingCarriageReturn(maskedLines[index] ?? '');
    if (isBlankLine(maskedLine) || isHeadingLine(rawLine) || isTableRow(rawLine)) {
      closeBlock();
      continue;
    }
    const markerLine = closeAtIndentedListItems ? rawLine.slice(firstNonBlankIndex(rawLine)) : rawLine;
    const isListItem = isListItemLine(markerLine);
    if (isListItem) {
      closeBlock();
    }
    open ??= {
      firstLine: index + 1,
      firstNonBlankColumn: firstNonBlankIndex(rawLine) + 1,
      words: [],
      pieces: [],
    };
    const countedLine = closeAtIndentedListItems && isListItem ? markerLine : rawLine;
    open.words.push(...keyWords(countedLine));
    open.pieces.push(countedLine.slice(contentStart(countedLine)));
  }
  closeBlock();
  return blocks;
}
