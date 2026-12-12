export interface LinkDestination {
  line: number;
  column: number;
  destination: string;
}

interface ParsedDestination {
  destination: string;
  end: number;
}

function isWhitespace(char: string): boolean {
  return char.charCodeAt(0) <= 32;
}

function isSpaceOrTab(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\r';
}

function skipWhile(text: string, from: number, accept: (char: string) => boolean): number {
  let index = from;
  while (index < text.length && accept(text[index] ?? '')) {
    index += 1;
  }
  return index;
}

function skipLimitedWhitespace(text: string, from: number): number {
  const afterFirstRun = skipWhile(text, from, isSpaceOrTab);
  const afterLineEnding = text[afterFirstRun] === '\n' ? afterFirstRun + 1 : afterFirstRun;
  const index = skipWhile(text, afterLineEnding, isSpaceOrTab);
  return text[index] === '\n' ? -1 : index;
}

function findMatchingBracket(text: string, open: number): number {
  let depth = 1;
  let index = open + 1;
  while (index < text.length && depth > 0) {
    const char = text[index] ?? '';
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '[') {
      depth += 1;
    } else if (char === ']') {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
    index += 1;
  }
  return -1;
}

function parseAngleDestination(text: string, start: number): ParsedDestination | null {
  let index = start + 1;
  while (index < text.length) {
    const char = text[index] ?? '';
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '>') {
      return { destination: text.slice(start + 1, index), end: index + 1 };
    }
    if (char === '<') {
      return null;
    }
    index += 1;
  }
  return null;
}

function parseBareDestination(text: string, start: number, inline: boolean): ParsedDestination | null {
  let depth = 0;
  let index = start;
  while (index < text.length) {
    const char = text[index] ?? '';
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (isWhitespace(char)) {
      break;
    }
    if (char === '(') {
      depth += 1;
    } else if (char === ')' && depth > 0) {
      depth -= 1;
    } else if (char === ')' && inline) {
      break;
    }
    index += 1;
  }
  if (depth !== 0) {
    return null;
  }
  return { destination: text.slice(start, index), end: index };
}

function parseDestinationAt(text: string, start: number, inline: boolean): ParsedDestination | null {
  return text[start] === '<' ? parseAngleDestination(text, start) : parseBareDestination(text, start, inline);
}

function parseTitle(text: string, start: number): number {
  const opener = text[start] ?? '';
  const closer = opener === '(' ? ')' : opener;
  let index = start + 1;
  while (index < text.length) {
    const char = text[index] ?? '';
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === closer) {
      return index + 1;
    }
    if (opener === '(' && char === '(') {
      return -1;
    }
    index += 1;
  }
  return -1;
}

function isTitleStart(char: string): boolean {
  return char === '"' || char === "'" || char === '(';
}

function parseInlineDestination(text: string, close: number): string | null {
  const start = skipLimitedWhitespace(text, close + 2);
  const parsed = start === -1 ? null : parseDestinationAt(text, start, true);
  if (parsed === null) {
    return null;
  }
  let index = skipLimitedWhitespace(text, parsed.end);
  if (text[index] === ')') {
    return parsed.destination;
  }
  if (!isTitleStart(text[index] ?? '')) {
    return null;
  }
  const titleEnd = parseTitle(text, index);
  index = skipLimitedWhitespace(text, titleEnd);
  return titleEnd !== -1 && index !== -1 && text[index] === ')' ? parsed.destination : null;
}

function endsReferenceDefinition(text: string, afterDestination: number): boolean {
  const index = skipWhile(text, afterDestination, isSpaceOrTab);
  if (index >= text.length || text[index] === '\n') {
    return true;
  }
  if (!isTitleStart(text[index] ?? '')) {
    return false;
  }
  const titleEnd = parseTitle(text, index);
  const end = skipWhile(text, titleEnd, isSpaceOrTab);
  return titleEnd !== -1 && (end >= text.length || text[end] === '\n');
}

function parseReferenceDestination(text: string, open: number, close: number): string | null {
  if (close === open + 1) {
    return null;
  }
  const start = skipLimitedWhitespace(text, close + 2);
  const parsed = start === -1 ? null : parseDestinationAt(text, start, false);
  if (parsed === null || (parsed.destination === '' && text[start] !== '<')) {
    return null;
  }
  return endsReferenceDefinition(text, parsed.end) ? parsed.destination : null;
}

function destinationAt(text: string, open: number): string | null {
  const close = findMatchingBracket(text, open);
  if (close === -1) {
    return null;
  }
  if (text[close + 1] === '(') {
    return parseInlineDestination(text, close);
  }
  if (text[close + 1] === ':') {
    return parseReferenceDestination(text, open, close);
  }
  return null;
}

function isEscaped(text: string, index: number): boolean {
  const run = /\\+$/.exec(text.slice(0, index))?.[0] ?? '';
  return run.length % 2 === 1;
}

function positionAt(text: string, index: number): { line: number; column: number } {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  return { line: text.slice(0, lineStart).split('\n').length, column: index - lineStart + 1 };
}

export function linkDestinations(maskedText: string): LinkDestination[] {
  const destinations: LinkDestination[] = [];
  for (let index = 0; index < maskedText.length; index += 1) {
    if (maskedText[index] !== '[' || isEscaped(maskedText, index)) {
      continue;
    }
    const destination = destinationAt(maskedText, index);
    if (destination !== null) {
      destinations.push({ ...positionAt(maskedText, index), destination });
    }
  }
  return destinations;
}
