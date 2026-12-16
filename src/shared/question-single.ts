import type { QuestionKind } from '../protocol.js';
import type { QuestionChoice } from '../protocol/tab.js';
import { validateChoiceRequest, validatePickRequest } from './question-choice.js';

export const QUESTION_USAGE = [
  'Usage: question ask "<question>"',
  '       question approve "<question>" <option> [<option> …]',
  '       question choose "<question>" [--default <label>] <option> [--description <text>] ...',
  '       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...',
  '       question batch --id <id> <kind> "<question>" ... [--id <id> ...]',
].join('\n');

const NO_VALUE_FLAGS: ReadonlySet<string> = new Set<string>();

const VALUE_FLAGS_BY_KIND: Readonly<Record<QuestionKind, ReadonlySet<string>>> = {
  approve: NO_VALUE_FLAGS,
  ask: new Set(['--default']),
  choose: new Set(['--default', '--description', '--option']),
  pick: new Set(['--default', '--description', '--max', '--option']),
};

export const QUESTION_VALUE_FLAGS: ReadonlySet<string> = new Set(
  Object.values(VALUE_FLAGS_BY_KIND).flatMap((flags) => [...flags]),
);

function isQuestionKind(kind: string): kind is QuestionKind {
  return Object.hasOwn(VALUE_FLAGS_BY_KIND, kind);
}

export function valueFlagsForKind(kind: string | undefined): ReadonlySet<string> {
  return kind !== undefined && isQuestionKind(kind) ? VALUE_FLAGS_BY_KIND[kind] : NO_VALUE_FLAGS;
}

function questionFlag(token: string | undefined): string | undefined {
  if (token === undefined) return undefined;
  const flag = token.toLowerCase();
  return QUESTION_VALUE_FLAGS.has(flag) ? flag : undefined;
}

type ParsedQuestion = {
  kind: QuestionKind;
  question: string;
  options?: string[];
};

type ParsedChooseQuestion = {
  kind: 'choose';
  question: string;
  choices: QuestionChoice[];
  defaultOption?: string;
};

type ParsedPickQuestion = {
  kind: 'pick';
  question: string;
  choices: QuestionChoice[];
  defaultOptions?: string[];
  max?: number;
};

export type ParsedSingleQuestion = ParsedQuestion | ParsedChooseQuestion | ParsedPickQuestion;

function parseOptionTail(tokens: string[], start: number): QuestionChoice[] | undefined {
  const choices: QuestionChoice[] = [];
  for (let index = start; index < tokens.length; index++) {
    const token = tokens[index];
    const flag = questionFlag(token);
    if (flag === '--option') {
      const label = tokens[++index];
      if (label === undefined) return undefined;
      choices.push({ label });
      continue;
    }
    if (flag === '--description') {
      const description = tokens[++index];
      const last = choices.at(-1);
      if (description === undefined || last === undefined || last.description !== undefined) {
        return undefined;
      }
      last.description = description;
      continue;
    }
    if (token.startsWith('--')) return undefined;
    choices.push({ label: token });
  }
  return choices;
}

function parseChooseCommand(tokens: string[]): ParsedChooseQuestion | { error: string } {
  const question = tokens[2];
  if (question === undefined) return { error: QUESTION_USAGE };
  let defaultOption: string | undefined;
  let index = 3;
  if (questionFlag(tokens[index]) === '--default') {
    defaultOption = tokens[index + 1];
    if (defaultOption === undefined) return { error: QUESTION_USAGE };
    index += 2;
  }
  const choices = parseOptionTail(tokens, index);
  if (choices === undefined) return { error: QUESTION_USAGE };
  const result = validateChoiceRequest(question, choices, defaultOption);
  if (!result) return { error: QUESTION_USAGE };
  return { kind: 'choose', ...result };
}

function parsePickCommand(tokens: string[]): ParsedPickQuestion | { error: string } {
  const question = tokens[2];
  if (question === undefined) return { error: QUESTION_USAGE };
  const defaultOptions: string[] = [];
  let max: number | undefined;
  let index = 3;
  for (; index < tokens.length; index++) {
    const flag = questionFlag(tokens[index]);
    if (flag === '--max') {
      if (max !== undefined) return { error: QUESTION_USAGE };
      const value = tokens[++index];
      if (value === undefined) return { error: QUESTION_USAGE };
      max = Number(value);
      continue;
    }
    if (flag === '--default') {
      const label = tokens[++index];
      if (label === undefined) return { error: QUESTION_USAGE };
      defaultOptions.push(label);
      continue;
    }
    break;
  }
  return parsePickTail(tokens, index, question, defaultOptions, max);
}

function parsePickTail(
  tokens: string[], index: number, question: string, defaultOptions: string[], max: number | undefined,
): ParsedPickQuestion | { error: string } {
  const choices = parseOptionTail(tokens, index);
  if (choices === undefined) return { error: QUESTION_USAGE };
  const result = validatePickRequest(question, choices, defaultOptions, max);
  if (!result) return { error: QUESTION_USAGE };
  return { kind: 'pick', ...result };
}

export function dispatchQuestionTokens(tokens: string[]): ParsedSingleQuestion | { error: string } {
  const kind = tokens[1]?.toLowerCase();
  if (kind === 'choose') return parseChooseCommand(tokens);
  if (kind === 'pick') return parsePickCommand(tokens);
  const question = tokens[2];
  if (kind === 'ask' && tokens.length === 3 && question) return { kind, question };
  if (kind === 'approve' && tokens.length >= 4 && question && tokens.slice(3).every(Boolean)) {
    return { kind, question, options: tokens.slice(3) };
  }
  return { error: QUESTION_USAGE };
}
