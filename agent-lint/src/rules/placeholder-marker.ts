import { maskCode } from '../markdown/mask-code.js';
import { positionAt } from '../markdown/position.js';
import type { Rule } from '../rule.js';

const UPPERCASE_WORDS = ['PLACEHOLDER', 'FIXME', 'TODO', 'TBD', 'XXX'];
const COLON_WORDS = ['FIXME', 'TODO', 'TBD', 'XXX'];

function isTokenCharacter(character: string | undefined): boolean {
  if (character === undefined) {
    return false;
  }
  return (
    (character >= 'A' && character <= 'Z') ||
    (character >= 'a' && character <= 'z') ||
    (character >= '0' && character <= '9') ||
    character === '_'
  );
}

function hasBoundaryBefore(text: string, start: number): boolean {
  return !isTokenCharacter(text[start - 1]);
}

function hasBoundaryAfter(text: string, end: number): boolean {
  return !isTokenCharacter(text[end]);
}

function bracketedEnd(text: string, start: number): number | null {
  const opener = text[start];
  if (opener !== '[' && opener !== '<') {
    return null;
  }
  if (!text.startsWith('INSERT', start + 1)) {
    return null;
  }
  const afterInsert = start + 7;
  if (isTokenCharacter(text[afterInsert])) {
    return null;
  }
  const closer = opener === '[' ? ']' : '>';
  let index = afterInsert;
  while (index < text.length && text[index] !== '\n') {
    if (text[index] === closer) {
      return index + 1;
    }
    index += 1;
  }
  return null;
}

function templateEnd(text: string, start: number): number | null {
  if (!text.startsWith('{{', start)) {
    return null;
  }
  let index = start + 2;
  while (index < text.length && text[index] !== '\n') {
    if (text.startsWith('}}', index)) {
      return index === start + 2 ? null : index + 2;
    }
    index += 1;
  }
  return null;
}

function outerEnd(text: string, start: number): number | null {
  return bracketedEnd(text, start) ?? templateEnd(text, start);
}

function colonWordLengthAt(text: string, start: number): number | null {
  if (!hasBoundaryBefore(text, start)) {
    return null;
  }
  for (const word of COLON_WORDS) {
    const end = start + word.length;
    if (text.slice(start, end).toUpperCase() === word && text[end] === ':') {
      return word.length;
    }
  }
  return null;
}

function uppercaseWordLengthAt(text: string, start: number): number | null {
  if (!hasBoundaryBefore(text, start)) {
    return null;
  }
  for (const word of UPPERCASE_WORDS) {
    const end = start + word.length;
    if (text.startsWith(word, start) && hasBoundaryAfter(text, end)) {
      return word.length;
    }
  }
  return null;
}

export const placeholderMarker: Rule = {
  id: 'placeholder-marker',
  explanation: 'Instruction files must not contain unresolved placeholder markers.',
  check: (file, report) => {
    const text = maskCode(file.text);
    const emit = (start: number, marker: string): void => {
      const { line, column } = positionAt(text, start);
      report(line, column, `Unresolved placeholder: ${marker}`);
    };
    let index = 0;
    while (index < text.length) {
      const outer = outerEnd(text, index);
      if (outer !== null) {
        emit(index, text.slice(index, outer));
        index = outer;
        continue;
      }
      const colonLength = colonWordLengthAt(text, index);
      if (colonLength !== null) {
        emit(index, text.slice(index, index + colonLength));
        index += colonLength + 1;
        continue;
      }
      const uppercaseLength = uppercaseWordLengthAt(text, index);
      if (uppercaseLength !== null) {
        emit(index, text.slice(index, index + uppercaseLength));
        index += uppercaseLength;
        continue;
      }
      index += 1;
    }
  },
};
