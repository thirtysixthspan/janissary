import { hasPlaceholder, isDelimiter } from '../../markdown/referenced-paths.js';

export interface RunnerName {
  name: string;
  offset: number;
  runner: string;
  runnerOffset: number;
}

interface RunnerCommand {
  runner: string;
  runnerOffset: number;
  argumentOffset: number;
}

const RUNNER = 'scripts/run.mjs';
const NAME = /[A-Za-z0-9][A-Za-z0-9._/-]*/y;

function isSpaceOrTab(char: string): boolean {
  return char === ' ' || char === '\t';
}

function isQuote(char: string): boolean {
  return char === '"' || char === "'";
}

function runStart(text: string, index: number): number {
  let start = index;
  while (start > 0 && !isDelimiter(text[start - 1] ?? '')) {
    start -= 1;
  }
  return start;
}

function runnerCommands(text: string): RunnerCommand[] {
  const commands: RunnerCommand[] = [];
  for (let at = text.indexOf(RUNNER); at !== -1; at = text.indexOf(RUNNER, at + RUNNER.length)) {
    const start = runStart(text, at);
    if (at !== start && text[at - 1] !== '/') {
      continue;
    }
    const end = at + RUNNER.length;
    let argumentOffset = end;
    while (isSpaceOrTab(text[argumentOffset] ?? '')) {
      argumentOffset += 1;
    }
    if (argumentOffset > end) {
      commands.push({ runner: text.slice(start, end), runnerOffset: start, argumentOffset });
    }
  }
  return commands;
}

function nameAt(text: string, offset: number): string | null {
  NAME.lastIndex = offset;
  const name = NAME.exec(text)?.[0];
  if (name === undefined) {
    return null;
  }
  const next = text[offset + name.length] ?? '';
  return next === '$' || hasPlaceholder(next) ? null : name.replace(/\.+$/, '');
}

export function runnerNames(text: string): RunnerName[] {
  const names: RunnerName[] = [];
  for (const { runner, runnerOffset, argumentOffset } of runnerCommands(text)) {
    const name = nameAt(text, argumentOffset);
    if (name !== null) {
      names.push({ name, offset: argumentOffset, runner, runnerOffset });
    }
  }
  return names;
}

export function runnerArgumentOffsets(text: string): Set<number> {
  return new Set(
    runnerCommands(text).map(({ argumentOffset }) =>
      isQuote(text[argumentOffset] ?? '') ? argumentOffset + 1 : argumentOffset,
    ),
  );
}
