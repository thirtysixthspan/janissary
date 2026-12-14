export interface NpmInvocation {
  name: string;
  offset: number;
  prefix: string | undefined;
}

interface Attempt {
  invocation: NpmInvocation | null;
  resume: number;
}

interface Token {
  start: number;
  end: number;
  text: string;
}

interface PrefixConsumption {
  value: string;
  cursor: number;
}

const SHORTHANDS: readonly string[] = ['test', 'start', 'stop', 'restart'];

function isSpaceOrTab(char: string): boolean {
  return char === ' ' || char === '\t';
}

function isLineBreak(char: string): boolean {
  return char === '\r' || char === '\n';
}

function isTokenEnd(char: string): boolean {
  return isSpaceOrTab(char) || isLineBreak(char);
}

function isNameChar(char: string): boolean {
  return (
    (char >= 'a' && char <= 'z') ||
    (char >= 'A' && char <= 'Z') ||
    (char >= '0' && char <= '9') ||
    char === '_' ||
    char === ':' ||
    char === '-'
  );
}

function isForbiddenBeforeNpm(char: string): boolean {
  return (
    (char >= 'a' && char <= 'z') ||
    (char >= 'A' && char <= 'Z') ||
    (char >= '0' && char <= '9') ||
    char === '_' ||
    char === '-' ||
    char === '.' ||
    char === '/'
  );
}

function skipSpacesAndTabs(text: string, start: number): number {
  let index = start;
  while (index < text.length && isSpaceOrTab(text[index] ?? '')) {
    index += 1;
  }
  return index;
}

function tokenEnd(text: string, start: number): number {
  let index = start;
  while (index < text.length && !isTokenEnd(text[index] ?? '')) {
    index += 1;
  }
  return index;
}

function tokenAt(text: string, cursor: number): Token | null {
  const start = skipSpacesAndTabs(text, cursor);
  if (start >= text.length || isLineBreak(text[start] ?? '')) {
    return null;
  }
  const end = tokenEnd(text, start);
  return { start, end, text: text.slice(start, end) };
}

function consumePrefix(text: string, token: Token): PrefixConsumption | null {
  if (token.text.startsWith('--prefix=')) {
    const value = token.text.slice('--prefix='.length);
    return value === '' ? null : { value, cursor: token.end };
  }
  const valueToken = tokenAt(text, token.end);
  return valueToken === null ? null : { value: valueToken.text, cursor: valueToken.end };
}

function strippedNameRun(text: string, start: number): string {
  let end = start;
  while (end < text.length && isNameChar(text[end] ?? '')) {
    end += 1;
  }
  const raw = text.slice(start, end);
  return raw.endsWith(':') ? raw.slice(0, -1) : raw;
}

function invocationFromNameToken(
  text: string,
  start: number,
  prefix: string | undefined,
): NpmInvocation | null {
  const first = text[start] ?? '';
  if (first === '-' || !isNameChar(first)) {
    return null;
  }
  const name = strippedNameRun(text, start);
  if (name === '') {
    return null;
  }
  return { name, offset: start, prefix };
}

function shorthandName(text: string, start: number): string | null {
  const name = strippedNameRun(text, start);
  return SHORTHANDS.includes(name) ? name : null;
}

function attemptAfterRun(text: string, command: Token, prefix: string | undefined): Attempt {
  const nameToken = tokenAt(text, command.end);
  if (nameToken === null) {
    return { invocation: null, resume: command.end };
  }
  const invocation = invocationFromNameToken(text, nameToken.start, prefix);
  return {
    invocation: invocation?.name === 'env' ? null : invocation,
    resume: nameToken.end,
  };
}

function attemptFromCommandToken(text: string, token: Token, prefix: string | undefined): Attempt {
  if (token.text.startsWith('-')) {
    return { invocation: null, resume: token.end };
  }
  if (token.text === 'run' || token.text === 'run-script') {
    return attemptAfterRun(text, token, prefix);
  }
  const shorthand = shorthandName(text, token.start);
  if (shorthand !== null) {
    return { invocation: { name: shorthand, offset: token.start, prefix }, resume: token.end };
  }
  return { invocation: null, resume: token.end };
}

function attemptAt(text: string, npmIndex: number): Attempt {
  const resumeAfterNpm = npmIndex + 3;
  if (npmIndex > 0 && isForbiddenBeforeNpm(text[npmIndex - 1] ?? '')) {
    return { invocation: null, resume: resumeAfterNpm };
  }
  if (!isSpaceOrTab(text[npmIndex + 3] ?? '')) {
    return { invocation: null, resume: resumeAfterNpm };
  }
  let prefix: string | undefined = undefined;
  let cursor = resumeAfterNpm;
  for (;;) {
    const token = tokenAt(text, cursor);
    if (token === null) {
      return { invocation: null, resume: cursor };
    }
    if (token.text === '--silent' || token.text === '-s') {
      cursor = token.end;
      continue;
    }
    if (token.text === '--prefix' || token.text.startsWith('--prefix=')) {
      const consumed = consumePrefix(text, token);
      if (consumed === null) {
        return { invocation: null, resume: token.end };
      }
      prefix = consumed.value;
      cursor = consumed.cursor;
      continue;
    }
    return attemptFromCommandToken(text, token, prefix);
  }
}

export function npmInvocations(text: string): NpmInvocation[] {
  const invocations: NpmInvocation[] = [];
  let index = 0;
  while (index < text.length) {
    const at = text.indexOf('npm', index);
    if (at === -1) {
      break;
    }
    const attempt = attemptAt(text, at);
    if (attempt.invocation !== null) {
      invocations.push(attempt.invocation);
    }
    index = attempt.resume;
  }
  return invocations;
}
