import { hasPlaceholder, isScriptDelimiter } from '../../markdown/referenced-paths.js';
import { skipSpacesAndTabs } from '../../markdown/spaces.js';
import { isCommandStart } from './command-position.js';
import { runsIntoValue } from './joined-suffix.js';

export interface RunnerName {
  name: string;
  offset: number;
  directory: string;
  runnerOffset: number;
}

const RUNNER_DIRECTORY = 'scripts/';
const RUNNER = `${RUNNER_DIRECTORY}run.mjs`;
const NAME = /[A-Za-z0-9][A-Za-z0-9._/-]*/y;

function isQuote(char: string): boolean {
  return char === '"' || char === "'";
}

function runStart(text: string, index: number): number {
  let start = index;
  while (start > 0 && !isScriptDelimiter(text[start - 1] ?? '')) {
    start -= 1;
  }
  return start;
}

function runnerEnd(text: string, start: number, pathEnd: number): number {
  const before = text[start - 1] ?? '';
  return isQuote(before) && text[pathEnd] === before ? pathEnd + 1 : pathEnd;
}

function* runnerPositions(text: string) {
  for (let at = text.indexOf(RUNNER); at !== -1; at = text.indexOf(RUNNER, at + RUNNER.length)) {
    const start = runStart(text, at);
    if (at !== start && text[at - 1] !== '/') {
      continue;
    }
    const pathEnd = at + RUNNER.length;
    const end = runnerEnd(text, start, pathEnd);
    const argumentOffset = skipSpacesAndTabs(text, end);
    if (argumentOffset > end) {
      const commandOffset = end === pathEnd ? start : start - 1;
      yield { start, at, argumentOffset, commandOffset };
    }
  }
}

export function scanRunners(text: string, isCode: (offset: number) => boolean) {
  const names: RunnerName[] = [];
  const argumentOffsets = new Set<number>();
  for (const { start, at, argumentOffset, commandOffset } of runnerPositions(text)) {
    const inCode = isCode(argumentOffset);
    if (inCode && !isCommandStart(text, commandOffset)) {
      continue;
    }
    argumentOffsets.add(isQuote(text[argumentOffset] ?? '') ? argumentOffset + 1 : argumentOffset);
    const name = inCode ? nameAt(text, argumentOffset) : null;
    if (name !== null) {
      const directory = text.slice(start, at + RUNNER_DIRECTORY.length);
      names.push({ name, offset: argumentOffset, directory, runnerOffset: start });
    }
  }
  return { names, argumentOffsets };
}

function nameAt(text: string, offset: number): string | null {
  NAME.lastIndex = offset;
  const name = NAME.exec(text)?.[0];
  if (name === undefined) {
    return null;
  }
  const end = offset + name.length;
  const isLiteral = !hasPlaceholder(text[end] ?? '') && !runsIntoValue(text, end, true);
  if (!isLiteral) {
    return null;
  }
  let length = name.length;
  while (name[length - 1] === '.') {
    length -= 1;
  }
  return name.slice(0, length);
}

export function runnerCandidates(name: string): string[] {
  return [`${name}.mjs`, `${name}.sh`, name];
}

export function runnerNames(text: string): RunnerName[] {
  return scanRunners(text, () => true).names;
}
