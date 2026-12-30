import { isSpaceTabOrReturn } from './spaces.js';

export interface ReferencedPath {
  token: string;
  offset: number;
}

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]{1,31}:/;
const PLACEHOLDER_CHARS = '<>*?{}';
const DEFAULT_EXTENSIONS = ['.md'];
const RUN_DELIMITERS = '`()`[]"\',;|';

function isWhitespace(char: string): boolean {
  return (
    char === ' ' ||
    char === '\t' ||
    char === '\n' ||
    char === '\r' ||
    char === '\f' ||
    char === '\v'
  );
}

function isDelimiter(char: string): boolean {
  return isWhitespace(char) || RUN_DELIMITERS.includes(char);
}

export function isScriptDelimiter(char: string): boolean {
  return char === '&' || isDelimiter(char);
}

function isPathChar(char: string): boolean {
  return (
    (char >= 'a' && char <= 'z') ||
    (char >= 'A' && char <= 'Z') ||
    (char >= '0' && char <= '9') ||
    char === '_' ||
    char === '-' ||
    char === '/'
  );
}

function extensionEnd(run: string, extension: string): number {
  let from = 0;
  for (;;) {
    const at = run.indexOf(extension, from);
    if (at === -1) {
      return -1;
    }
    const end = at + extension.length;
    const after = run[end] ?? '';
    if (after === '' || !isPathChar(after)) {
      return end;
    }
    from = at + 1;
  }
}

function tokenEnd(run: string, extensions: readonly string[]): number {
  const matches = extensions
    .map((extension) => ({ end: extensionEnd(run, extension), length: extension.length }))
    .filter(({ end }) => end !== -1)
    .sort((a, b) => a.end - b.end);
  let last = matches[0]?.end ?? -1;
  for (const { end, length } of matches) {
    if (end - length <= last) {
      last = end;
    }
  }
  return last;
}

export function hasPlaceholder(token: string): boolean {
  for (const char of token) {
    if (PLACEHOLDER_CHARS.includes(char)) {
      return true;
    }
  }
  return false;
}

function isLinkDestination(text: string, start: number): boolean {
  let index = start;
  while (index > 0 && isSpaceTabOrReturn(text[index - 1] ?? '')) {
    index -= 1;
  }
  if (index > 0 && text[index - 1] === '\n') {
    index -= 1;
    while (index > 0 && isSpaceTabOrReturn(text[index - 1] ?? '')) {
      index -= 1;
    }
  }
  return (
    index >= 2 &&
    text[index - 2] === ']' &&
    (text[index - 1] === '(' || text[index - 1] === ':')
  );
}

function tokenFromRun(
  text: string,
  start: number,
  end: number,
  extensions: readonly string[],
): ReferencedPath | null {
  const run = text.slice(start, end);
  const runTokenEnd = tokenEnd(run, extensions);
  if (runTokenEnd === -1) {
    return null;
  }
  const token = run.slice(0, runTokenEnd);
  if (!token.includes('/')) {
    return null;
  }
  if (hasPlaceholder(token)) {
    return null;
  }
  if (SCHEME.test(run) || run.startsWith('//')) {
    return null;
  }
  if (isLinkDestination(text, start)) {
    return null;
  }
  return { token, offset: start };
}

export function referencedPaths(
  text: string,
  extensions: readonly string[] = DEFAULT_EXTENSIONS,
  delimiter = isDelimiter,
): ReferencedPath[] {
  const paths: ReferencedPath[] = [];
  let index = 0;
  while (index < text.length) {
    if (delimiter(text[index] ?? '')) {
      index += 1;
      continue;
    }
    const start = index;
    while (index < text.length && !delimiter(text[index] ?? '')) {
      index += 1;
    }
    const token = tokenFromRun(text, start, index, extensions);
    if (token !== null) {
      paths.push(token);
    }
  }
  return paths;
}
