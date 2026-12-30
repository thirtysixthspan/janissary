import { skipSpacesAndTabs } from '../../markdown/spaces.js';
import { lastBefore } from './last-before.js';

const IMPORT_CALL = /(?<![\w$-])(?:import|require)\($/;
const IMPORT_START = /(?:^|[\n`;])[ \t]*(?:import|export)\b/;
const IMPORT_NAMES = /[\w$*{},\s]/;
const EVALUATION_WORDS =
  /[\n`]|[\r\u2028\u2029]|\bnode\b|([^\S\n\r\u2028\u2029](?:-[ep]+(?=\s)|--(?:eval|print)(?:=|(?=\s))))/g;

interface EvaluationFlag {
  start: number;
  end: number;
}

// Each entry holds from its offset to the next one: the last flag that made Node evaluate code
// on that line and in that span, or nothing.
function evaluationFlags(text: string) {
  const entries: { offset: number; flag?: EvaluationFlag }[] = [];
  let sawNode = false;
  for (const { 0: word, 1: flag, index } of text.matchAll(EVALUATION_WORDS)) {
    const end = index + word.length;
    if (flag === undefined) {
      sawNode = word === 'node';
      if (word === '\n' || word === '`') {
        entries.push({ offset: index });
      }
    } else if (sawNode) {
      entries.push({ offset: end - 1, flag: { start: index + 1, end } });
    }
  }
  return entries;
}

function isImportStatement(text: string, end: number): boolean {
  if (text.endsWith('import', end)) {
    let start = end - 'import'.length;
    while (text[start - 1] === ' ' || text[start - 1] === '\t') {
      start -= 1;
    }
    return start === 0 || '\n`;'.includes(text[start - 1]);
  }
  if (!text.endsWith('from', end) || /\w/.test(text[end - 5] ?? '')) {
    return false;
  }
  let start = end - 'from'.length;
  while (start > 0 && IMPORT_NAMES.test(text[start - 1])) {
    start -= 1;
  }
  return IMPORT_START.test(text.slice(Math.max(0, start - 1), end));
}

function isModuleImport(text: string, end: number): boolean {
  while (end > 0 && /\s/.test(text[end - 1])) {
    end -= 1;
  }
  const call = text.slice(Math.max(0, end - 'require('.length - 1), end);
  return IMPORT_CALL.test(call) || isImportStatement(text, end);
}

/** Tells whether the path at an offset is the quoted path of a module import. */
export function isImportPath(text: string, offset: number): boolean {
  const quote = text[offset - 1];
  return (quote === '"' || quote === "'") && isModuleImport(text, offset - 1);
}

/**
 * Tells whether Node evaluates the import whose path is at an offset, given the start of the
 * shell word that holds it. A word that holds a shell value is evaluated only when it is the
 * argument directly after the flag.
 */
export function createEvaluationCheck(text: string, holdsShellValue: (start: number, end: number) => boolean) {
  let entries: ReturnType<typeof evaluationFlags> | undefined;
  const expansions = new Map<number, number>();

  // The shell fills in a `$` in double quotes before Node reads the code.
  function isFilledIn(argument: number, offset: number): boolean {
    if (text[argument] !== '"') {
      return false;
    }
    const first = expansions.get(argument) ?? text.indexOf('$', argument);
    expansions.set(argument, first);
    return first !== -1 && first < offset;
  }

  return (offset: number, wordStart: number): boolean => {
    entries ??= evaluationFlags(text);
    const flag = lastBefore(entries, offset - 1)?.flag;
    if (flag === undefined || !holdsShellValue(wordStart, offset)) {
      return flag !== undefined;
    }
    const argument = skipSpacesAndTabs(text, flag.end);
    const isArgument = wordStart === argument || wordStart === flag.start;
    return isArgument && /["']/.test(text[argument] ?? '') && !isFilledIn(argument, offset);
  };
}
