import type { QuestionKind } from '../../protocol.js';
import type { QuestionChoice } from '../../protocol/tab.js';
import { isRecord } from '../../value-guards.js';

// The reserved label for the choice that lets a user type a free-form answer. Shared by server
// validation and the web panel so neither hard-codes the words.
export const CUSTOM_ANSWER_LABEL = 'Type your own answer';

export function validateChoiceRequest(
  question: string,
  choices: QuestionChoice[],
  defaultOption?: string,
): { question: string; choices: QuestionChoice[]; defaultOption?: string } | undefined {
  if (question.trim() === '') return undefined;
  if (choices.length === 0) return undefined;
  if (choices.some((choice) => choice.label.trim() === '')) return undefined;
  if (choices.some((choice) => choice.label === CUSTOM_ANSWER_LABEL)) return undefined;
  const labels = new Set<string>();
  for (const choice of choices) {
    if (labels.has(choice.label)) return undefined;
    labels.add(choice.label);
  }
  if (choices.some((choice) => choice.description !== undefined && choice.description.trim() === '')) {
    return undefined;
  }
  if (defaultOption !== undefined && !labels.has(defaultOption)) return undefined;
  return defaultOption === undefined ? { question, choices } : { question, choices, defaultOption };
}

export function validatePickRequest(
  question: string,
  choices: QuestionChoice[],
  defaultOptions?: string[],
  max?: number,
): { question: string; choices: QuestionChoice[]; defaultOptions?: string[]; max?: number } | undefined {
  if (validateChoiceRequest(question, choices) === undefined) return undefined;
  if (max !== undefined && !(Number.isSafeInteger(max) && max >= 1)) return undefined;
  if (defaultOptions === undefined || defaultOptions.length === 0) {
    return max === undefined ? { question, choices } : { question, choices, max };
  }
  const labels = new Set(choices.map((choice) => choice.label));
  const seen = new Set<string>();
  for (const defaultOption of defaultOptions) {
    if (!labels.has(defaultOption) || seen.has(defaultOption)) return undefined;
    seen.add(defaultOption);
  }
  if (max !== undefined && defaultOptions.length > max) return undefined;
  return max === undefined
    ? { question, choices, defaultOptions }
    : { question, choices, defaultOptions, max };
}

export function validatePickAnswer(
  choices: QuestionChoice[],
  max: number | undefined,
  answer: string | string[],
): boolean {
  if (typeof answer === 'string') return answer.trim() !== '';
  if (answer.length === 0) return true;
  if (max !== undefined && answer.length > max) return false;
  const labels = new Set(choices.map((choice) => choice.label));
  const seen = new Set<string>();
  for (const label of answer) {
    if (!labels.has(label) || seen.has(label)) return false;
    seen.add(label);
  }
  return true;
}

export function refusesQuestionAnswer(
  kind: QuestionKind,
  options: string[] | undefined,
  choices: QuestionChoice[],
  max: number | undefined,
  answer: string | string[],
): boolean {
  if (kind === 'pick') return !validatePickAnswer(choices, max, answer);
  if (Array.isArray(answer)) return true;
  if (kind === 'approve' && !options?.includes(answer)) return true;
  return kind === 'choose' && answer.trim() === '';
}

// A batch answer is a record keyed by caller question id. `isRecord` rules out arrays, so a pick
// list still takes the JSON-list branch and keeps its values as arrays.
export function formatQuestionAnswer(answer: string | string[] | Record<string, string | string[]>): string {
  if (isRecord(answer)) return JSON.stringify(answer);
  return typeof answer === 'string' ? answer : JSON.stringify(answer);
}
