import { maskCode } from '../markdown/mask-code.js';
import type { Rule } from '../rule.js';

const WORD_CHARACTER = /[\p{L}\p{N}]/u;

function dropTrailingCarriageReturn(line: string): string {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function isBlankCharacter(character: string | undefined): boolean {
  return character === ' ' || character === '\t';
}

function firstNonBlankIndex(line: string): number {
  let index = 0;
  while (index < line.length && isBlankCharacter(line[index])) {
    index += 1;
  }
  return index;
}

function isBlankLine(line: string): boolean {
  return firstNonBlankIndex(line) === line.length;
}

function isHeadingLine(line: string): boolean {
  let index = 0;
  while (line[index] === ' ') {
    index += 1;
  }
  if (index > 3) {
    return false;
  }
  let markers = 0;
  while (line[index] === '#') {
    index += 1;
    markers += 1;
  }
  if (markers === 0 || markers > 6) {
    return false;
  }
  return index === line.length || isBlankCharacter(line[index]);
}

function isTableRow(line: string): boolean {
  return line[firstNonBlankIndex(line)] === '|';
}

function endsWithColon(line: string): boolean {
  let index = line.length - 1;
  while (index >= 0 && isBlankCharacter(line[index])) {
    index -= 1;
  }
  return line[index] === ':';
}

function isDigit(character: string | undefined): boolean {
  return character !== undefined && character >= '0' && character <= '9';
}

function stripBlockquoteMarkers(line: string): number {
  let index = 0;
  while (line[index] === '>') {
    index += 1;
    if (isBlankCharacter(line[index])) {
      index += 1;
    }
  }
  return index;
}

function stripListMarker(line: string, start: number): number {
  const marker = line[start];
  if ((marker === '-' || marker === '*' || marker === '+') && line[start + 1] === ' ') {
    return start + 2;
  }
  let index = start;
  while (isDigit(line[index])) {
    index += 1;
  }
  const digits = index - start;
  if (digits >= 1 && digits <= 9 && (line[index] === '.' || line[index] === ')') && line[index + 1] === ' ') {
    return index + 2;
  }
  return start;
}

function stripCheckbox(line: string, start: number): number {
  const checkbox = line.slice(start, start + 3);
  if (checkbox === '[ ]' || checkbox === '[x]' || checkbox === '[X]') {
    return start + 3;
  }
  return start;
}

function contentStart(line: string): number {
  const afterBlockquote = stripBlockquoteMarkers(line);
  const afterListMarker = stripListMarker(line, afterBlockquote);
  return stripCheckbox(line, afterListMarker);
}

function keyWords(line: string): string[] {
  const normalized = line.slice(contentStart(line)).normalize('NFKC').toLowerCase();
  const words: string[] = [];
  let current = '';
  for (const character of normalized) {
    if (WORD_CHARACTER.test(character)) {
      current += character;
    } else if (current !== '') {
      words.push(current);
      current = '';
    }
  }
  if (current !== '') {
    words.push(current);
  }
  return words;
}

function isComparedLine(rawLine: string, maskedLine: string): boolean {
  if (isBlankLine(maskedLine)) {
    return false;
  }
  return !isHeadingLine(rawLine) && !isTableRow(rawLine) && !endsWithColon(rawLine);
}

export const duplicateInstruction: Rule = {
  id: 'duplicate-instruction',
  explanation: 'An instruction should appear only once in a file.',
  check: (file, report) => {
    const rawLines = file.text.split('\n');
    const maskedLines = maskCode(file.text).split('\n');
    const firstLineByKey = new Map<string, number>();
    for (let index = 0; index < rawLines.length; index += 1) {
      const rawLine = dropTrailingCarriageReturn(rawLines[index] ?? '');
      const maskedLine = dropTrailingCarriageReturn(maskedLines[index] ?? '');
      if (!isComparedLine(rawLine, maskedLine)) {
        continue;
      }
      const words = keyWords(rawLine);
      if (words.length < 5) {
        continue;
      }
      const key = words.join(' ');
      const firstLine = firstLineByKey.get(key);
      if (firstLine === undefined) {
        firstLineByKey.set(key, index + 1);
      } else {
        report(index + 1, firstNonBlankIndex(rawLine) + 1, `Duplicate of line ${firstLine}`);
      }
    }
  },
};
