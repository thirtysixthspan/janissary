import path from 'node:path';

// CPython's `SimpleHTTPRequestHandler.translate_path`, as words below the served directory rather
// than a joined path, plus the one rule python lacks: a word starting with `.` refuses the request.

export type TranslatedPath = {
  // The path's components below the served directory, `.` and `..` already dropped.
  words: string[];
  // Whether the decoded path ended with `/`, which a file request answers `404` for.
  trailingSlash: boolean;
  // Whether a component names a dot-name, such as `.git` or `.env`.
  refused: boolean;
};

// `urllib.parse.unquote`: a malformed escape or invalid UTF-8 is kept rather than thrown on, the
// decoded bytes falling back to replacement characters.
export function unquote(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    const bytes: number[] = [];
    const raw = Buffer.from(text, 'utf8');
    for (let index = 0; index < raw.length; index += 1) {
      const hex = raw.subarray(index + 1, index + 3).toString('latin1');
      if (raw[index] === 0x25 && /^[\dA-Fa-f]{2}$/.test(hex)) {
        bytes.push(Number.parseInt(hex, 16));
        index += 2;
      } else {
        bytes.push(raw[index]);
      }
    }
    return new TextDecoder().decode(Uint8Array.from(bytes));
  }
}

// The request target with its fragment and query dropped, as python's handler reads it.
export function targetPath(target: string): string {
  return target.split('#', 1)[0].split('?', 1)[0];
}

// Python reduces a target starting with `//` to a single `/` before anything reads it, so a
// redirect's `Location` can never name another host.
export function normalizedTarget(target: string): string {
  return target.startsWith('//') ? `/${target.replace(/^\/+/, '')}` : target;
}

export function translatePath(target: string): TranslatedPath {
  const decoded = unquote(targetPath(target));
  const words = path.posix.normalize(decoded).split('/')
    .filter((word) => word !== '' && word !== '.' && word !== '..');
  return {
    words,
    trailingSlash: decoded.endsWith('/'),
    refused: words.some((word) => word.startsWith('.') || word.includes('\0')),
  };
}
