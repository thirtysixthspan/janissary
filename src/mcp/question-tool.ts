import type { QuestionKind } from '../protocol.js';
import type { QuestionChoice } from '../protocol/tab.js';
import { validateChoiceRequest, validatePickRequest } from '../shared/question-choice.js';

export const QUESTION_ERROR = {
  noTab: (tab: string) => `No tab named "${tab}".`,
  invalidKind: 'kind must be "ask", "approve", "choose", or "pick".',
  emptyQuestion: 'question must not be empty.',
  missingOptions: 'approve needs at least one option.',
  invalidOptions: 'options must be a list of strings.',
  invalidChoice: 'Invalid choice question.',
  invalidPick: 'Invalid pick question.',
} as const;

export type QuestionArgs = {
  tab: string;
  kind: QuestionKind;
  question: string;
  options?: string[];
  choices?: QuestionChoice[];
  defaultOption?: string;
  defaultOptions?: string[];
  max?: number;
};

export function questionArguments(args: QuestionArgs): Record<string, unknown> {
  const { tab, kind, question, options, choices, defaultOption, defaultOptions, max } = args;
  return {
    tab,
    kind,
    question,
    ...((choices ?? options) !== undefined && { options: choices ?? options }),
    ...(defaultOption !== undefined && { defaultOption }),
    ...(defaultOptions !== undefined && { defaultOptions }),
    ...(max !== undefined && { max }),
  };
}

function isStringList(value: unknown[]): value is string[] {
  return value.every((item) => typeof item === 'string');
}

function readOptions(options: unknown): { options?: string[] } | undefined {
  if (!Array.isArray(options)) return {};
  const list: unknown[] = options;
  return isStringList(list) ? { options: list } : undefined;
}

function readChoices(
  options: unknown,
  defaultOption: unknown,
): { choices: QuestionChoice[]; defaultOption?: string } | undefined {
  if (!Array.isArray(options)) return undefined;
  if (defaultOption !== undefined && typeof defaultOption !== 'string') return undefined;
  const choices: QuestionChoice[] = [];
  for (const item of options) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return undefined;
    const { label, description } = item as Record<string, unknown>;
    if (typeof label !== 'string') return undefined;
    if (description !== undefined && typeof description !== 'string') return undefined;
    choices.push(description === undefined ? { label } : { label, description });
  }
  return defaultOption === undefined ? { choices } : { choices, defaultOption };
}

function readPick(
  tab: unknown,
  kind: unknown,
  question: unknown,
  options: unknown,
  defaultOptions: unknown,
  max: unknown,
): QuestionArgs | { error: string } {
  const refusal = { error: QUESTION_ERROR.invalidPick };
  if (kind !== 'pick') return refusal;
  if (defaultOptions !== undefined && (!Array.isArray(defaultOptions) || !isStringList(defaultOptions))) return refusal;
  if (max !== undefined && !(typeof max === 'number' && Number.isSafeInteger(max) && max >= 1)) return refusal;
  const parsed = readChoices(options, undefined);
  if (parsed === undefined || typeof question !== 'string') return refusal;
  const normalized = validatePickRequest(question, parsed.choices, defaultOptions, max);
  if (normalized === undefined) return refusal;
  return { tab: typeof tab === 'string' ? tab : '', kind: 'pick', ...normalized };
}

export function validateQuestionArgs(args: Record<string, unknown>): QuestionArgs | { error: string } {
  const { tab, kind, question, options, defaultOption, defaultOptions, max } = args;
  if (kind !== 'ask' && kind !== 'approve' && kind !== 'choose' && kind !== 'pick') {
    return { error: QUESTION_ERROR.invalidKind };
  }
  if (kind === 'pick' || defaultOptions !== undefined || max !== undefined) {
    return readPick(tab, kind, question, options, defaultOptions, max);
  }
  if (kind === 'choose') {
    const parsed = readChoices(options, defaultOption);
    const normalized = parsed && typeof question === 'string'
      ? validateChoiceRequest(question, parsed.choices, parsed.defaultOption)
      : undefined;
    if (!normalized) return { error: QUESTION_ERROR.invalidChoice };
    return { tab: typeof tab === 'string' ? tab : '', kind, ...normalized };
  }
  if (typeof question !== 'string' || question.trim() === '') return { error: QUESTION_ERROR.emptyQuestion };
  const listed = readOptions(options);
  if (!listed) return { error: QUESTION_ERROR.invalidOptions };
  if (kind === 'approve' && !listed.options?.length) {
    return { error: QUESTION_ERROR.missingOptions };
  }
  return {
    tab: typeof tab === 'string' ? tab : '',
    kind,
    question,
    ...listed,
  };
}
