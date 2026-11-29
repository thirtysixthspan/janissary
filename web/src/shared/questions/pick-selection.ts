import type { PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';

export type PickSelectionState = {
  checked: string[];
  customText: string;
  customChecked: boolean;
};

function declaredLabels(question: PendingQuestionView): string[] {
  return (question.choices ?? [])
    .map((choice) => choice.label)
    .filter((label) => label !== CUSTOM_ANSWER_LABEL);
}

export function initialPickSelection(question: PendingQuestionView): PickSelectionState {
  const labels = declaredLabels(question);
  return {
    checked: (question.defaultOptions ?? []).filter((label) => labels.includes(label)),
    customText: '',
    customChecked: false,
  };
}

export function togglePickLabel(state: PickSelectionState, label: string): PickSelectionState {
  if (state.checked.includes(label)) {
    return { ...state, checked: state.checked.filter((checked) => checked !== label) };
  }
  return { ...state, checked: [...state.checked, label], customChecked: false };
}

export function setPickCustomText(state: PickSelectionState, text: string): PickSelectionState {
  return { ...state, checked: [], customText: text, customChecked: true };
}

export function setPickCustomChecked(state: PickSelectionState, checked: boolean): PickSelectionState {
  if (!checked) return { ...state, customChecked: false };
  return { checked: [], customText: state.customText, customChecked: true };
}

export function selectAllPickLabels(state: PickSelectionState, question: PendingQuestionView): PickSelectionState {
  return { ...state, checked: declaredLabels(question), customText: '', customChecked: false };
}

export function clearAllPickLabels(state: PickSelectionState): PickSelectionState {
  return { ...state, checked: [], customText: '', customChecked: false };
}

export function isPickSubmitEnabled(state: PickSelectionState, question: PendingQuestionView): boolean {
  const { max } = question;
  return max === undefined || state.checked.length <= max;
}

export function isPickSelectAllVisible(question: PendingQuestionView): boolean {
  const { max } = question;
  return max === undefined || max >= (question.choices?.length ?? 0);
}

export function pickAnswer(state: PickSelectionState, question: PendingQuestionView): string | string[] {
  if (state.customChecked) {
    const text = state.customText.trim();
    return text === '' ? [] : text;
  }
  return declaredLabels(question).filter((label) => state.checked.includes(label));
}
