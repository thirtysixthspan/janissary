import { dispatchQuestionTokens, QUESTION_USAGE, QUESTION_VALUE_FLAGS } from './shared/question-single.js';
import type { BatchQuestion } from './shared/question-batch.js';
import { validateBatchShape } from './shared/question-batch.js';

export type ParsedBatchQuestion = { kind: 'batch'; questions: BatchQuestion[] };

function parseSegment(segment: string[]): BatchQuestion | undefined {
  const id = segment[0];
  if (id === undefined || segment[1]?.toLowerCase() !== '--header') return undefined;
  const header = segment[2];
  if (header === undefined) return undefined;
  const rest = segment.slice(3);
  let kindTokens = rest;
  let prefill: string | undefined;
  if (rest[0]?.toLowerCase() === 'ask' && rest[2]?.toLowerCase() === '--default') {
    prefill = rest[3];
    if (prefill === undefined) return undefined;
    kindTokens = [...rest.slice(0, 2), ...rest.slice(4)];
  }
  const parsed = dispatchQuestionTokens(['question', ...kindTokens]);
  if ('error' in parsed) return undefined;
  const item: BatchQuestion = { ...parsed, id, header };
  return prefill === undefined ? item : { ...item, defaultOption: prefill };
}

function armsValueEscape(segment: string[], flag: string): boolean {
  if (segment.length < 5) return false;
  const kind = segment[3]?.toLowerCase();
  if (kind === 'choose' || kind === 'pick') return true;
  return kind === 'ask' && flag === '--default';
}

function splitBatchSegments(tokens: string[]): string[][] | undefined {
  const segments: string[][] = [];
  let current: string[] | undefined;
  let isFlagValue = false;
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (isFlagValue) {
      isFlagValue = false;
      if (current === undefined) return undefined;
      current.push(token);
    } else if (QUESTION_VALUE_FLAGS.has(lower)) {
      if (current === undefined) return undefined;
      isFlagValue = armsValueEscape(current, lower);
      current.push(token);
    } else if (lower === '--id') {
      current = [];
      segments.push(current);
    } else if (current === undefined) {
      return undefined;
    } else {
      current.push(token);
    }
  }
  return segments;
}

export function parseQuestionBatchCommand(tokens: string[]): ParsedBatchQuestion | { error: string } {
  if (tokens[0]?.toLowerCase() !== 'question' || tokens[1]?.toLowerCase() !== 'batch') {
    return { error: QUESTION_USAGE };
  }
  const segments = splitBatchSegments(tokens.slice(2));
  if (segments === undefined || segments.length === 0) return { error: QUESTION_USAGE };
  const questions: BatchQuestion[] = [];
  for (const segment of segments) {
    const item = parseSegment(segment);
    if (item === undefined) return { error: QUESTION_USAGE };
    questions.push(item);
  }
  const valid = validateBatchShape(questions);
  return valid === undefined ? { error: QUESTION_USAGE } : { kind: 'batch', questions: valid };
}
