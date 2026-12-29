import { hasPlaceholder, isDelimiter } from '../../markdown/referenced-paths.js';

export interface RunnerName {
  name: string;
  offset: number;
  runner: string;
  runnerOffset: number;
}

const RUNNER = 'scripts/run.mjs';
const NAME = /[A-Za-z0-9][A-Za-z0-9._/-]*/y;

function isSpaceOrTab(char: string): boolean {
  return char === ' ' || char === '\t';
}

function runStart(text: string, index: number): number {
  let start = index;
  while (start > 0 && !isDelimiter(text[start - 1] ?? '')) {
    start -= 1;
  }
  return start;
}

function nameAfter(text: string, runnerEnd: number): Pick<RunnerName, 'name' | 'offset'> | null {
  let offset = runnerEnd;
  while (isSpaceOrTab(text[offset] ?? '')) {
    offset += 1;
  }
  if (offset === runnerEnd) {
    return null;
  }
  NAME.lastIndex = offset;
  const name = NAME.exec(text)?.[0];
  if (name === undefined) {
    return null;
  }
  const next = text[offset + name.length] ?? '';
  return next === '$' || hasPlaceholder(next) ? null : { name, offset };
}

export function runnerNames(text: string): RunnerName[] {
  const names: RunnerName[] = [];
  for (let at = text.indexOf(RUNNER); at !== -1; at = text.indexOf(RUNNER, at + RUNNER.length)) {
    const start = runStart(text, at);
    if (at !== start && text[at - 1] !== '/') {
      continue;
    }
    const end = at + RUNNER.length;
    const found = nameAfter(text, end);
    if (found !== null) {
      names.push({ ...found, runner: text.slice(start, end), runnerOffset: start });
    }
  }
  return names;
}
