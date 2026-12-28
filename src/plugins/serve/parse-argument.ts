import { readToken, skipSpaces } from '../api/index.js';

export const SERVE_USAGE = 'Usage: serve web [<path>] [--port <number>]';

// What `serve web [<path>] [--port <number>]` asked for. `path` is the path as typed, `.` when none
// was; `port` is the digits as typed, absent when the server is to choose an unused one.
export type ServeArgument = { path: string; port?: string };

function words(argument: string): string[] | undefined {
  const tokens: string[] = [];
  let index = skipSpaces(argument, 0);
  while (index < argument.length) {
    const token = readToken(argument, index);
    if (!token) return undefined;
    tokens.push(token.value);
    index = skipSpaces(argument, token.end);
  }
  return tokens;
}

// Pure: reads everything after the `serve` token. Quotes keep spaces in the path and a backslash is
// an ordinary character; any line that is not exactly one `web`, at most one path, and at most one
// `--port` with an all-digits value, in any order after `web`, answers the usage line.
export function parseServeArgument(argument: string): ServeArgument | { error: string } {
  const tokens = words(argument);
  if (tokens?.[0]?.toLowerCase() !== 'web') return { error: SERVE_USAGE };
  let path: string | undefined;
  let port: string | undefined;
  for (let index = 1; index < tokens.length; index++) {
    const token = tokens[index] ?? '';
    if (token === '--port') {
      const value = tokens[index + 1];
      if (port !== undefined || value === undefined || !/^\d+$/.test(value)) return { error: SERVE_USAGE };
      port = value;
      index++;
    } else if (token.startsWith('-') || path !== undefined) {
      return { error: SERVE_USAGE };
    } else {
      path = token;
    }
  }
  return { path: path === undefined || path === '' ? '.' : path, ...(port !== undefined && { port }) };
}
