import type { QuestionKind } from '../protocol.js';
import type { QuestionChoice } from '../protocol/tab.js';
import type { BatchQuestionRequest } from '../questions.js';
import type { BatchQuestion } from '../shared/question-batch.js';
import { validateBatchShape } from '../shared/question-batch.js';
import { validateChoiceRequest, validatePickRequest } from '../shared/question-choice.js';

export const QUESTION_ERROR = {
  noTab: (tab: string) => `No tab named "${tab}".`,
  invalidKind: 'kind must be "ask", "approve", "choose", or "pick".',
  emptyQuestion: 'question must not be empty.',
  missingOptions: 'approve needs at least one option.',
  invalidOptions: 'options must be a list of strings.',
  invalidChoice: 'Invalid choice question.',
  invalidPick: 'Invalid pick question.',
  invalidBatch: 'Invalid question batch.',
  invalidAudience: 'audience must be "caller" when present.',
  noCaller: 'audience caller needs a delegated child session.',
} as const;

export type QuestionAudience = 'caller';

type AudienceArgs = { audience?: QuestionAudience };

type SingleQuestionArgs = {
  tab: string;
  kind: QuestionKind;
  question: string;
  options?: string[];
  choices?: QuestionChoice[];
  defaultOption?: string;
  defaultOptions?: string[];
  max?: number;
};

export type QuestionArgs = (SingleQuestionArgs | BatchQuestionRequest) & AudienceArgs;

const OPTIONAL_QUESTION_FIELDS = ['options', 'choices', 'defaultOption', 'defaultOptions', 'max'] as const;

type OptionalQuestionFields = Pick<BatchQuestion, (typeof OPTIONAL_QUESTION_FIELDS)[number]>;

function optionalFieldsOf(source: OptionalQuestionFields): OptionalQuestionFields {
  const copy: OptionalQuestionFields = {};
  for (const key of OPTIONAL_QUESTION_FIELDS) {
    if (source[key] !== undefined) Object.assign(copy, { [key]: source[key] });
  }
  return copy;
}

function optionalQuestionFields(fields: OptionalQuestionFields): Record<string, unknown> {
  const { options, choices, ...rest } = optionalFieldsOf(fields);
  const listed = choices ?? options;
  return {
    ...(listed !== undefined && { options: listed }),
    ...rest,
  };
}

function batchArguments(item: BatchQuestion): Record<string, unknown> {
  const { id, kind, question } = item;
  return { id, kind, question, ...optionalQuestionFields(item) };
}

export function questionArguments(args: QuestionArgs): Record<string, unknown> {
  const audience = args.audience === undefined ? {} : { audience: args.audience };
  if (args.kind === 'batch') {
    return { tab: args.tab, questions: args.questions.map((item) => batchArguments(item)), ...audience };
  }
  const { tab, kind, question } = args;
  return { tab, kind, question, ...optionalQuestionFields(args), ...audience };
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

function readBatchItem(value: unknown, tab: unknown): BatchQuestion | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const { id, kind, question, options, defaultOption, defaultOptions, max } = value as Record<string, unknown>;
  if (typeof id !== 'string') return undefined;
  const single = validateQuestionArgs({ tab, kind, question, options, defaultOption, defaultOptions, max });
  if ('error' in single || single.kind === 'batch') return undefined;
  if (defaultOption !== undefined && (single.kind === 'approve' || single.kind === 'pick')) return undefined;
  const item: BatchQuestion = {
    id,
    kind: single.kind,
    question: single.question,
    ...optionalFieldsOf(single),
  };
  if (single.kind === 'ask' && defaultOption !== undefined) {
    if (typeof defaultOption !== 'string') return undefined;
    item.defaultOption = defaultOption;
  }
  return item;
}

const BATCH_REFUSED_TOP_LEVEL_FIELDS = ['kind', 'question', 'options', 'defaultOption', 'defaultOptions', 'max'] as const;

function readBatch(args: Record<string, unknown>): QuestionArgs | { error: string } {
  const refusal = { error: QUESTION_ERROR.invalidBatch };
  if (BATCH_REFUSED_TOP_LEVEL_FIELDS.some((key) => args[key] !== undefined)) return refusal;
  if (!Array.isArray(args.questions)) return refusal;
  const items: BatchQuestion[] = [];
  for (const value of args.questions) {
    const item = readBatchItem(value, args.tab);
    if (item === undefined) return refusal;
    items.push(item);
  }
  if (validateBatchShape(items) === undefined) return refusal;
  return { tab: typeof args.tab === 'string' ? args.tab : '', kind: 'batch', questions: items };
}

function readChoose(
  tab: unknown,
  kind: 'choose',
  question: unknown,
  options: unknown,
  defaultOption: unknown,
): QuestionArgs | { error: string } {
  const parsed = readChoices(options, defaultOption);
  const normalized = parsed && typeof question === 'string'
    ? validateChoiceRequest(question, parsed.choices, parsed.defaultOption)
    : undefined;
  if (!normalized) return { error: QUESTION_ERROR.invalidChoice };
  return { tab: typeof tab === 'string' ? tab : '', kind, ...normalized };
}

function readAskOrApprove(
  tab: unknown,
  kind: 'ask' | 'approve',
  question: unknown,
  options: unknown,
): QuestionArgs | { error: string } {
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

function readSingle(args: Record<string, unknown>): QuestionArgs | { error: string } {
  const { tab, kind, question, options, defaultOption, defaultOptions, max } = args;
  if (kind !== 'ask' && kind !== 'approve' && kind !== 'choose' && kind !== 'pick') {
    return { error: QUESTION_ERROR.invalidKind };
  }
  if (kind === 'pick' || defaultOptions !== undefined || max !== undefined) {
    return readPick(tab, kind, question, options, defaultOptions, max);
  }
  if (kind === 'choose') {
    return readChoose(tab, kind, question, options, defaultOption);
  }
  return readAskOrApprove(tab, kind, question, options);
}

export function validateQuestionArgs(args: Record<string, unknown>): QuestionArgs | { error: string } {
  const audience = args.audience;
  if (audience !== undefined && audience !== 'caller') return { error: QUESTION_ERROR.invalidAudience };
  const parsed = args.questions === undefined ? readSingle(args) : readBatch(args);
  if ('error' in parsed) return parsed;
  return audience === undefined ? parsed : { ...parsed, audience };
}
