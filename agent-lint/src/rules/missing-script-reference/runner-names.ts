import { hasPlaceholder } from '../../markdown/referenced-paths.js';
import { createScriptDelimiter } from './ampersands.js';
import { createCommandWordStart } from './command-position.js';
import { runsIntoValue } from './joined-suffix.js';
import { skipWordGap } from './shell-parts.js';

export interface RunnerName {
  name: string;
  offset: number;
  directory: string;
  runnerOffset: number;
}

const RUNNER_DIRECTORY = 'scripts/';
const RUNNER = `${RUNNER_DIRECTORY}run.mjs`;
const NAME = /[\p{L}\p{N}](?:\\[^\n\r`\p{L}\p{N}]|[^\s\\`()[\]"';|&<>*?{}$\P{ASCII}]|[^\p{ASCII}\p{P}\s])*/uy;
const SENTENCE_MARKS = '.,:!';
const ESCAPE = /\\(.)/gu;
const QUOTED_REST = /^["'][\p{L}\p{N}_./-]/u;

type IsDelimiter = (char: string, offset: number) => boolean;

function isQuote(char: string): boolean {
  return char === '"' || char === "'";
}

function hasOwnQuotes(text: string, start: number, pathEnd: number): boolean {
  const before = text[start - 1] ?? '';
  return isQuote(before) && text[pathEnd] === before;
}

function closesSubstitutionQuote(text: string, start: number, pathEnd: number): boolean {
  return text[start - 1] === ')' && text[pathEnd] === '"';
}

function* runnerPositions(text: string, isCode: (offset: number) => boolean, isDelimiter: IsDelimiter) {
  let start = 0;
  for (let at = 0; at < text.length; at += 1) {
    if (isDelimiter(text[at], at)) {
      start = at + 1;
      continue;
    }
    if (at !== start && text[at - 1] !== '/') {
      continue;
    }
    if (!text.startsWith(RUNNER, at)) {
      continue;
    }
    const pathEnd = at + RUNNER.length;
    const isQuoted = hasOwnQuotes(text, start, pathEnd);
    const closesQuote = closesSubstitutionQuote(text, start, pathEnd);
    const end = isQuoted || closesQuote ? pathEnd + 1 : pathEnd;
    const argumentOffset = skipWordGap(text, end, isCode(at));
    if (argumentOffset > end) {
      const runnerStart = isQuoted ? start - 1 : start;
      yield { start, at, argumentOffset, runnerStart, closesQuote };
    }
  }
}

/**
 * Finds the names passed to the script runner and the offsets where the word after a runner, or
 * a part of a name after a comma, starts.
 */
export function scanRunners(
  text: string,
  isCode: (offset: number) => boolean,
  isDelimiter: IsDelimiter = createScriptDelimiter(text, isCode),
) {
  const names: RunnerName[] = [];
  const argumentOffsets = new Set<number>();
  const commandWordStart = createCommandWordStart(text);
  for (const { start, at, argumentOffset, runnerStart, closesQuote } of runnerPositions(text, isCode, isDelimiter)) {
    const inCode = isCode(argumentOffset);
    const wordStart = inCode ? commandWordStart(runnerStart, closesQuote) : undefined;
    if (inCode && wordStart === undefined) {
      continue;
    }
    argumentOffsets.add(isQuote(text[argumentOffset] ?? '') ? argumentOffset + 1 : argumentOffset);
    const written = wordStart === runnerStart ? nameAt(text, argumentOffset) : null;
    if (written !== null) {
      const directory = text.slice(start, at + RUNNER_DIRECTORY.length);
      const name = written.replace(ESCAPE, '$1');
      names.push({ name, offset: argumentOffset, directory, runnerOffset: start });
      for (let comma = written.indexOf(','); comma !== -1; comma = written.indexOf(',', comma + 1)) {
        argumentOffsets.add(argumentOffset + comma + 1);
      }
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
  const isLiteral =
    !hasPlaceholder(text[end] ?? '') &&
    !QUOTED_REST.test(text.slice(end, end + 3)) &&
    !runsIntoValue(text, end, true);
  if (!isLiteral) {
    return null;
  }
  let length = name.length;
  while (SENTENCE_MARKS.includes(name[length - 1])) {
    length -= 1;
  }
  return name.slice(0, length);
}

export function runnerCandidates(name: string): string[] {
  return [`${name}.mjs`, `${name}.sh`, name];
}
