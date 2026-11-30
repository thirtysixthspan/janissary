import type { PendingBatchDraft, PendingBatchView, QuestionChoice, QuestionKind } from '../protocol/tab.js';
import { refusesQuestionAnswer } from './question-choice.js';

// One step of a batch. The caller's id and header travel with the question fields a single
// QuestionRequest carries; the tab belongs to the batch as a whole, not to each step.
export type BatchQuestion = {
  id: string;
  header: string;
  kind: QuestionKind;
  question: string;
  options?: string[];
  choices?: QuestionChoice[];
  defaultOption?: string;
  defaultOptions?: string[];
  max?: number;
};

const MAX_HEADER_CODE_POINTS = 12;

// Counting through the string iterator keeps a supplementary character at one, where String.length
// would count its two UTF-16 units as two.
function headerExceedsLimit(header: string): boolean {
  let count = 0;
  const iterator = header[Symbol.iterator]();
  while (iterator.next().done !== true) {
    count += 1;
    if (count > MAX_HEADER_CODE_POINTS) return true;
  }
  return false;
}

// Takes an ordered item list and returns it unchanged when it holds at least one item with unique,
// non-blank ids and non-blank headers of at most twelve code points. The first refusal yields
// undefined. Ids are compared exactly, so case and whitespace variants stay distinct.
export function validateBatchShape(items: BatchQuestion[]): BatchQuestion[] | undefined {
  if (items.length === 0) return undefined;
  const ids = new Set<string>();
  for (const item of items) {
    if (item.id.trim() === '') return undefined;
    if (ids.has(item.id)) return undefined;
    ids.add(item.id);
    if (item.header.trim() === '') return undefined;
    if (headerExceedsLimit(item.header)) return undefined;
  }
  return items;
}

// True when the record holds exactly one answer for every batch id, no extra key, and every value
// passes the shared per-question check for that item's kind.
export function validateBatchAnswer(
  items: BatchQuestion[],
  answers: Record<string, string | string[]>,
): boolean {
  if (Object.keys(answers).length !== items.length) return false;
  for (const item of items) {
    if (!Object.hasOwn(answers, item.id)) return false;
    if (refusesQuestionAnswer(item.kind, item.options, item.choices ?? [], item.max, answers[item.id])) {
      return false;
    }
  }
  return true;
}

// A draft is partial: it holds only the steps the human has left. The step must be a safe integer
// inside the batch; each key must name a batch id and each value must pass that item's kind check.
export function validateBatchDraft(
  items: BatchQuestion[],
  step: number,
  answers: Record<string, string | string[]>,
): boolean {
  if (!Number.isSafeInteger(step) || step < 0 || step >= items.length) return false;
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const [id, answer] of Object.entries(answers)) {
    const item = byId.get(id);
    if (item === undefined) return false;
    if (refusesQuestionAnswer(item.kind, item.options, item.choices ?? [], item.max, answer)) return false;
  }
  return true;
}

// Projects a stored batch entry to the wire view, dropping the tab from each step and carrying the
// draft only when one has been supplied.
export function toPendingBatchView(entry: {
  id: string;
  tab: string;
  questions: BatchQuestion[];
  draft?: PendingBatchDraft;
}): PendingBatchView {
  const view: PendingBatchView = {
    kind: 'batch',
    id: entry.id,
    tab: entry.tab,
    questions: entry.questions.map((item) => ({
      id: item.id,
      header: item.header,
      kind: item.kind,
      question: item.question,
      options: item.options,
      choices: item.choices,
      defaultOption: item.defaultOption,
      defaultOptions: item.defaultOptions,
      max: item.max,
    })),
  };
  return entry.draft === undefined ? view : { ...view, draft: entry.draft };
}
