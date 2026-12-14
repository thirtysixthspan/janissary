import {
  contentStart,
  dropTrailingCarriageReturn,
  firstNonBlankIndex,
  isBlankLine,
  isHeadingLine,
  isListItemLine,
  isTableRow,
  keyWords,
} from '../../markdown/line-normalization.js';
import { maskCode } from '../../markdown/mask-code.js';
import { maskProtectedSpans } from './protected-spans.js';

export interface SentenceUnit {
  line: number;
  column: number;
  words: string[];
}

interface Piece {
  line: number;
  column: number;
  start: number;
}

interface UnitRange {
  start: number;
  end: number;
}

const ABBREVIATIONS = new Set(['e.g.', 'i.e.', 'etc.', 'vs.']);

function isWhitespace(char: string | undefined): boolean {
  return char !== undefined && /\s/.test(char);
}

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '9';
}

function isCapital(char: string | undefined): boolean {
  return char !== undefined && char >= 'A' && char <= 'Z';
}

function tokenEndingAt(text: string, index: number): string {
  let start = index;
  while (start > 0 && /[A-Za-z.]/.test(text[start - 1] ?? '')) {
    start -= 1;
  }
  return text.slice(start, index + 1).toLowerCase();
}

function isBreak(text: string, index: number): boolean {
  const char = text[index] ?? '';
  if ((char !== '.' && char !== '!' && char !== '?') || !isWhitespace(text[index + 1])) {
    return false;
  }
  let lookahead = index + 2;
  while (isWhitespace(text[lookahead])) {
    lookahead += 1;
  }
  const follower = text[lookahead];
  if (follower === undefined) {
    return false;
  }
  if (char === '.' && ABBREVIATIONS.has(tokenEndingAt(text, index))) {
    return false;
  }
  return isCapital(follower) || isDigit(follower) || follower === '"' || follower === "'";
}

function splitRanges(text: string): UnitRange[] {
  const ranges: UnitRange[] = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (isBreak(text, index)) {
      ranges.push({ start, end: index + 1 });
      start = index + 1;
    }
  }
  ranges.push({ start, end: text.length });
  return ranges;
}

function pieceAt(pieces: Piece[], offset: number): Piece {
  let found = pieces[0];
  for (const piece of pieces) {
    if (piece.start > offset) {
      break;
    }
    found = piece;
  }
  return found;
}

function toUnits(text: string, pieces: Piece[]): SentenceUnit[] {
  const units: SentenceUnit[] = [];
  for (const range of splitRanges(text)) {
    let start = range.start;
    while (start < range.end && isWhitespace(text[start])) {
      start += 1;
    }
    let end = range.end;
    while (end > start && isWhitespace(text[end - 1])) {
      end -= 1;
    }
    const words = start < end ? keyWords(text.slice(start, end)) : [];
    if (words.length === 0) {
      continue;
    }
    const piece = pieceAt(pieces, start);
    units.push({ line: piece.line, column: piece.column + start - piece.start, words });
  }
  return units;
}

function blockLastLine(rawLines: string[], codeMaskedLines: string[], firstLine: number): number {
  let lastLine = firstLine - 1;
  for (let index = firstLine - 1; index < rawLines.length; index += 1) {
    const rawLine = dropTrailingCarriageReturn(rawLines[index] ?? '');
    const codeMaskedLine = dropTrailingCarriageReturn(codeMaskedLines[index] ?? '');
    if (isBlankLine(codeMaskedLine) || isHeadingLine(rawLine) || isTableRow(rawLine)) {
      break;
    }
    if (index >= firstLine && isListItemLine(rawLine.slice(firstNonBlankIndex(rawLine)))) {
      break;
    }
    lastLine = index + 1;
  }
  return lastLine;
}

function joinRange(
  rawLines: string[],
  maskedLines: string[],
  firstLine: number,
  lastLine: number,
): { text: string; pieces: Piece[] } {
  const pieces: Piece[] = [];
  let text = '';
  for (let line = firstLine; line <= lastLine; line += 1) {
    const rawLine = dropTrailingCarriageReturn(rawLines[line - 1] ?? '');
    const maskedLine = dropTrailingCarriageReturn(maskedLines[line - 1] ?? '');
    const lead = firstNonBlankIndex(rawLine);
    const sliceAt = lead + contentStart(rawLine.slice(lead));
    const piece = maskedLine.slice(sliceAt);
    if (piece === '') {
      continue;
    }
    if (text !== '') {
      text += ' ';
    }
    pieces.push({ line, column: sliceAt + 1, start: text.length });
    text += piece;
  }
  return { text, pieces };
}

export interface PreparedSentenceLines {
  rawLines: string[];
  codeMaskedLines: string[];
  maskedLines: string[];
}

export function prepareSentenceLines(text: string): PreparedSentenceLines {
  return {
    rawLines: text.split('\n'),
    codeMaskedLines: maskCode(text).split('\n'),
    maskedLines: maskProtectedSpans(text).split('\n'),
  };
}

export function sentenceUnitsFromLines(prepared: PreparedSentenceLines, firstLine: number): SentenceUnit[] {
  if (firstLine < 1 || firstLine > prepared.rawLines.length) {
    return [];
  }
  const lastLine = blockLastLine(prepared.rawLines, prepared.codeMaskedLines, firstLine);
  if (lastLine < firstLine) {
    return [];
  }
  const joined = joinRange(prepared.rawLines, prepared.maskedLines, firstLine, lastLine);
  return toUnits(joined.text, joined.pieces);
}

export function sentenceUnits(text: string, firstLine: number): SentenceUnit[] {
  return sentenceUnitsFromLines(prepareSentenceLines(text), firstLine);
}
