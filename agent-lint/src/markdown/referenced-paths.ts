import { isSpaceTabOrReturn } from './spaces.js';

export interface ReferencedPath {
  token: string;
  offset: number;
}

/**
 * How to read paths from text. A token ends at the first listed extension that no path
 * character follows. With the `adjoining` ending it then runs on through each listed
 * extension that overlaps or directly follows, so `a/x.sh.mjs` is one token.
 */
export interface ReferencedPathOptions {
  extensions?: readonly string[];
  delimiter?: (char: string, offset: number) => boolean;
  ending?: 'first' | 'adjoining';
}

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]{1,31}:/;
const PLACEHOLDER_CHARS = '<>*?{}';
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

function tokenEnd(
  run: string,
  { extensions, ending }: Required<ReferencedPathOptions>,
): number {
  let last = -1;
  for (let at = run.indexOf('.'); at !== -1; at = run.indexOf('.', at + 1)) {
    if (last !== -1 && (at > last || ending === 'first')) {
      break;
    }
    for (const extension of extensions) {
      const end = at + extension.length;
      if (run.startsWith(extension, at) && !isPathChar(run[end] ?? '')) {
        last = Math.max(last, end);
      }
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
  options: Required<ReferencedPathOptions>,
): ReferencedPath | null {
  const run = text.slice(start, end);
  const runTokenEnd = tokenEnd(run, options);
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
  { extensions = ['.md'], delimiter = isDelimiter, ending = 'first' }: ReferencedPathOptions = {},
): ReferencedPath[] {
  const paths: ReferencedPath[] = [];
  let index = 0;
  while (index < text.length) {
    if (delimiter(text[index] ?? '', index)) {
      index += 1;
      continue;
    }
    const start = index;
    while (index < text.length && !delimiter(text[index] ?? '', index)) {
      index += 1;
    }
    const token = tokenFromRun(text, start, index, { extensions, delimiter, ending });
    if (token !== null) {
      paths.push(token);
    }
  }
  return paths;
}
