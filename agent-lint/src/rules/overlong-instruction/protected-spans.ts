import { linkDestinations } from '../../markdown/link-destinations.js';
import { maskCode } from '../../markdown/mask-code.js';

const URL_TRAILERS = '.!?';
const BARE_URL = /(?<![A-Za-z0-9+.-])[A-Za-z][A-Za-z0-9+.-]{0,31}:\/\/[^\s]+/g;
const DECIMAL_CANDIDATE = /\d[\d.]*\d/g;

function blankRange(chars: string[], start: number, end: number): void {
  for (let index = start; index < end; index += 1) {
    if (chars[index] !== '\n') {
      chars[index] = ' ';
    }
  }
}

function matchingBracket(text: string, open: number, opener: string, closer: string): number {
  let depth = 1;
  let index = open + 1;
  while (index < text.length && depth > 0) {
    const char = text[index] ?? '';
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === opener) {
      depth += 1;
    } else if (char === closer) {
      depth -= 1;
    }
    index += 1;
  }
  return depth === 0 ? index - 1 : -1;
}

function lineStartOffsets(text: string): number[] {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') {
      starts.push(index + 1);
    }
  }
  return starts;
}

function endOfLine(text: string, from: number): number {
  const newline = text.indexOf('\n', from);
  return newline === -1 ? text.length : newline;
}

function maskLinkDestinations(text: string, chars: string[]): void {
  const starts = lineStartOffsets(text);
  for (const { line, column } of linkDestinations(text)) {
    const open = (starts[line - 1] ?? 0) + column - 1;
    const close = matchingBracket(text, open, '[', ']');
    if (close === -1) {
      continue;
    }
    const after = close + 1;
    if (text[after] === '(') {
      const parenClose = matchingBracket(text, after, '(', ')');
      const lineEnd = endOfLine(text, after);
      blankRange(chars, after, parenClose === -1 || parenClose > lineEnd ? lineEnd : parenClose + 1);
    } else if (text[after] === ':') {
      blankRange(chars, after, endOfLine(text, after));
    }
  }
}

function maskBareUrls(chars: string[]): void {
  const text = chars.join('');
  for (const match of text.matchAll(BARE_URL)) {
    const start = match.index ?? 0;
    let end = start + match[0].length;
    while (end > start && URL_TRAILERS.includes(text[end - 1] ?? '')) {
      end -= 1;
    }
    blankRange(chars, start, end);
  }
}

function maskDecimals(chars: string[]): void {
  const text = chars.join('');
  for (const match of text.matchAll(DECIMAL_CANDIDATE)) {
    const candidate = match[0];
    const start = match.index ?? 0;
    if (!candidate.includes('.') || candidate.includes('..')) {
      continue;
    }
    blankRange(chars, start, start + candidate.length);
  }
}

export function maskProtectedSpans(text: string): string {
  const masked = maskCode(text);
  const chars = masked.split('');
  maskLinkDestinations(masked, chars);
  maskBareUrls(chars);
  maskDecimals(chars);
  return chars.join('');
}
