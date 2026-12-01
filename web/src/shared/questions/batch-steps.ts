import type {
  PendingBatchDraft,
  PendingBatchQuestionView,
  PendingBatchView,
  PendingQuestionView,
} from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL, refusesQuestionAnswer } from '@shared/shared/question-choice';
import {
  clearAllPickLabels,
  initialPickSelection,
  isPickSubmitEnabled,
  pickAnswer,
  selectAllPickLabels,
  setPickCustomText,
  togglePickLabel,
  type PickSelectionState,
} from './pick-selection';

export type ChooseInput = {
  selection: string;
  customText: string;
};

export type StepInput = string | ChooseInput | PickSelectionState;

export type BatchStepInput = StepInput;

export function asPickQuestion(step: PendingBatchQuestionView): PendingQuestionView {
  return { ...step, tab: '' };
}

export function isChooseInput(input: StepInput): input is ChooseInput {
  return typeof input !== 'string' && 'selection' in input;
}

export function isPickInput(input: StepInput): input is PickSelectionState {
  return typeof input !== 'string' && 'checked' in input;
}

function chooseAnswer(input: ChooseInput): string {
  return input.selection === CUSTOM_ANSWER_LABEL ? input.customText.trim() : input.selection;
}

function stringAnswer(step: PendingBatchQuestionView, input: StepInput): string {
  if (step.kind === 'choose' && isChooseInput(input)) return chooseAnswer(input);
  return typeof input === 'string' ? input : '';
}

function pickState(step: PendingBatchQuestionView, input: StepInput): PickSelectionState {
  if (isPickInput(input)) return input;
  return initialPickSelection(asPickQuestion(step));
}

export function isStepSubmitEnabled(step: PendingBatchQuestionView, input: StepInput): boolean {
  if (step.kind === 'pick') return isPickSubmitEnabled(pickState(step, input), asPickQuestion(step));
  return !refusesQuestionAnswer(step.kind, step.options, step.choices ?? [], step.max, stringAnswer(step, input));
}

export function stepAnswer(step: PendingBatchQuestionView, input: StepInput): string | string[] | undefined {
  if (step.kind === 'pick') return pickAnswer(pickState(step, input), asPickQuestion(step));
  const answer = stringAnswer(step, input);
  if (step.kind === 'ask') return answer;
  return answer === '' ? undefined : answer;
}

export function assembleBatchAnswer(
  steps: PendingBatchQuestionView[],
  inputs: StepInput[],
): Record<string, string | string[]> {
  const record = Object.create(null) as Record<string, string | string[]>;
  for (const [index, step] of steps.entries()) {
    record[step.id] = stepAnswer(step, inputs[index] ?? '') ?? '';
  }
  return record;
}

function seedPickSelection(
  step: PendingBatchQuestionView,
  saved: string | string[] | undefined,
): PickSelectionState {
  const base = initialPickSelection(asPickQuestion(step));
  if (Array.isArray(saved)) {
    let state = clearAllPickLabels(base);
    for (const label of saved) {
      state = togglePickLabel(state, label);
    }
    return state;
  }
  if (typeof saved === 'string') return setPickCustomText(clearAllPickLabels(base), saved);
  return base;
}

function seedChoose(step: PendingBatchQuestionView, saved: string | string[] | undefined): ChooseInput {
  const text = typeof saved === 'string' ? saved : undefined;
  if (text === undefined) return { selection: step.defaultOption ?? '', customText: '' };
  const labels = (step.choices ?? []).map((choice) => choice.label);
  if (labels.includes(text)) return { selection: text, customText: '' };
  return { selection: CUSTOM_ANSWER_LABEL, customText: text };
}

export function seedStepFromDraft(step: PendingBatchQuestionView, draft: PendingBatchDraft): StepInput {
  const saved = draft.answers[step.id];
  if (step.kind === 'pick') return seedPickSelection(step, saved);
  if (step.kind === 'choose') return seedChoose(step, saved);
  const text = typeof saved === 'string' ? saved : undefined;
  return text ?? step.defaultOption ?? '';
}

export type BatchFormState = {
  step: number;
  inputs: StepInput[];
  answers: Record<string, string | string[]>;
};

export function seedStepIndex(batch: PendingBatchView): number {
  return Math.min(Math.max(batch.draft?.step ?? 0, 0), Math.max(batch.questions.length - 1, 0));
}

export function seedFormState(batch: PendingBatchView): BatchFormState {
  const draft = batch.draft;
  return {
    step: seedStepIndex(batch),
    inputs: batch.questions.map((question) => seedStepFromDraft(question, draft ?? { step: 0, answers: {} })),
    answers: { ...draft?.answers },
  };
}

export function hasStepSelection(step: PendingBatchQuestionView, input: StepInput): boolean {
  if (step.kind === 'choose') return isChooseInput(input) && input.selection !== '';
  if (step.kind === 'pick') return isPickInput(input) && (input.checked.length > 0 || input.customChecked);
  return false;
}

export function withStepAnswer(
  answers: Record<string, string | string[]>,
  step: PendingBatchQuestionView,
  input: StepInput,
): Record<string, string | string[]> {
  const answer = isStepSubmitEnabled(step, input) ? stepAnswer(step, input) : undefined;
  if (answer === undefined) {
    return Object.fromEntries(Object.entries(answers).filter(([id]) => id !== step.id));
  }
  return { ...answers, [step.id]: answer };
}

export function selectAllStepInput(step: PendingBatchQuestionView, input: StepInput): PickSelectionState {
  return selectAllPickLabels(pickState(step, input), asPickQuestion(step));
}

export function clearAllStepInput(step: PendingBatchQuestionView, input: StepInput): PickSelectionState {
  return clearAllPickLabels(pickState(step, input));
}
