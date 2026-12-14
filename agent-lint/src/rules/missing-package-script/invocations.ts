export interface NpmInvocation {
  name: string;
  offset: number;
}

interface Attempt {
  invocation: NpmInvocation | null;
  resume: number;
}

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

function invocationFromNameToken(text: string, start: number): NpmInvocation | null {
  const first = text[start] ?? '';
  if (first === '-' || !isNameChar(first)) {
    return null;
  }
  let end = start;
  while (end < text.length && isNameChar(text[end] ?? '')) {
    end += 1;
  }
  const raw = text.slice(start, end);
  const name = raw.endsWith(':') ? raw.slice(0, -1) : raw;
  if (name === '') {
    return null;
  }
  return { name, offset: start };
}

function attemptAt(text: string, npmIndex: number): Attempt {
  const resumeAfterNpm = npmIndex + 3;
  if (npmIndex > 0 && isForbiddenBeforeNpm(text[npmIndex - 1] ?? '')) {
    return { invocation: null, resume: resumeAfterNpm };
  }
  if (!isSpaceOrTab(text[npmIndex + 3] ?? '')) {
    return { invocation: null, resume: resumeAfterNpm };
  }
  const commandStart = skipSpacesAndTabs(text, resumeAfterNpm);
  if (commandStart >= text.length || isLineBreak(text[commandStart] ?? '')) {
    return { invocation: null, resume: resumeAfterNpm };
  }
  const commandEnd = tokenEnd(text, commandStart);
  const command = text.slice(commandStart, commandEnd);
  if (command !== 'run' && command !== 'run-script') {
    return { invocation: null, resume: commandEnd };
  }
  const nameStart = skipSpacesAndTabs(text, commandEnd);
  if (nameStart >= text.length || isLineBreak(text[nameStart] ?? '')) {
    return { invocation: null, resume: commandEnd };
  }
  return {
    invocation: invocationFromNameToken(text, nameStart),
    resume: tokenEnd(text, nameStart),
  };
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
