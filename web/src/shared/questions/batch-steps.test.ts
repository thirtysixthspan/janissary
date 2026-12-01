import type { PendingBatchDraft, PendingBatchQuestionView, PendingBatchView, QuestionKind } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import { describe, expect, it } from 'vitest';
import type { PickSelectionState } from './pick-selection';
import {
  assembleBatchAnswer,
  hasStepSelection,
  isStepSubmitEnabled,
  seedFormState,
  seedStepFromDraft,
  clearAllStepInput,
  seedStepIndex,
  selectAllStepInput,
  stepAnswer,
  withStepAnswer,
} from './batch-steps';

function makeStep(kind: QuestionKind, id: string, overrides: Partial<PendingBatchQuestionView> = {}): PendingBatchQuestionView {
  return { id, kind, question: 'Question?', ...overrides };
}

function askStep(id = 'a'): PendingBatchQuestionView {
  return makeStep('ask', id);
}

function approveStep(id = 'a'): PendingBatchQuestionView {
  return makeStep('approve', id, { options: ['yes', 'no'] });
}

function chooseStep(id = 'c'): PendingBatchQuestionView {
  return makeStep('choose', id, { choices: [{ label: 'stable' }, { label: 'beta' }] });
}

function pickStep(id = 'p', max = 2): PendingBatchQuestionView {
  return makeStep('pick', id, {
    choices: [{ label: 'Intro' }, { label: 'Body' }, { label: 'Conclusion' }],
    max,
  });
}

function draft(answers: Record<string, string | string[]>, step = 0): PendingBatchDraft {
  return { step, answers };
}

function selection(labels: string[] = [], customText = ''): PickSelectionState {
  return { checked: labels, customText, customChecked: customText !== '' };
}

function batchOf(questions: PendingBatchQuestionView[], saved?: PendingBatchDraft): PendingBatchView {
  const view: PendingBatchView = { kind: 'batch', id: 'batch-1', tab: 'build', questions };
  if (saved !== undefined) view.draft = saved;
  return view;
}

function overTheWire(record: Record<string, string | string[]>): Record<string, string | string[]> {
  // eslint-disable-next-line unicorn/prefer-structured-clone -- the wire is JSON; structuredClone would skip the serialized form
  return JSON.parse(JSON.stringify(record)) as Record<string, string | string[]>;
}

describe('isStepSubmitEnabled', () => {
  it('treats a blank ask answer as valid', () => {
    expect(isStepSubmitEnabled(askStep(), '')).toBe(true);
  });

  it('accepts a declared choose label', () => {
    expect(isStepSubmitEnabled(chooseStep(), 'stable')).toBe(true);
  });

  it('accepts an approve label listed in options', () => {
    expect(isStepSubmitEnabled(approveStep(), 'yes')).toBe(true);
  });

  it('refuses a whitespace-only choose answer', () => {
    expect(isStepSubmitEnabled(chooseStep(), ' '.repeat(3))).toBe(false);
  });

  it('refuses an approve label absent from options', () => {
    expect(isStepSubmitEnabled(approveStep(), 'maybe')).toBe(false);
  });

  it('disables a pick step while more labels are checked than the cap allows', () => {
    expect(isStepSubmitEnabled(pickStep(), selection(['Intro', 'Body', 'Conclusion']))).toBe(false);
  });
});

describe('assembleBatchAnswer', () => {
  it('keys the record by caller id with a pick list intact, a typed alternative as a string, and a blank ask kept', () => {
    const record = assembleBatchAnswer(
      [askStep('notes'), pickStep('sections'), pickStep('extra')],
      ['', selection(['Intro']), selection([], 'mine')],
    );
    expect(record).toEqual({ notes: '', sections: ['Intro'], extra: 'mine' });
  });

  it('returns a record keyed by the single id for a one-question batch', () => {
    expect(assembleBatchAnswer([askStep('only')], ['hello'])).toEqual({ only: 'hello' });
  });

  it('leaves a step with no value out of the draft while the record carries every id', () => {
    const steps = [approveStep(), askStep('b')];
    expect(stepAnswer(steps[0], '')).toBeUndefined();
    expect(assembleBatchAnswer(steps, ['', ''])).toEqual({ a: '', b: '' });
  });

  it('keeps a prototype-shaped id as an own key carrying that step\'s answer', () => {
    const record = assembleBatchAnswer([askStep('__proto__'), askStep('notes')], ['typed', 'memo']);
    expect(Object.hasOwn(record, '__proto__')).toBe(true);
    expect(Object.keys(record)).toEqual(['__proto__', 'notes']);
    expect(JSON.stringify(record)).toBe('{"__proto__":"typed","notes":"memo"}');
    expect(Object.entries(overTheWire(record))).toEqual([['__proto__', 'typed'], ['notes', 'memo']]);
  });

  it('carries constructor and toString ids as own keys through a JSON round trip', () => {
    const record = assembleBatchAnswer(
      [askStep('__proto__'), askStep('constructor'), askStep('toString')],
      ['a', 'b', 'c'],
    );
    expect(Object.entries(overTheWire(record))).toEqual([['__proto__', 'a'], ['constructor', 'b'], ['toString', 'c']]);
  });
});

describe('seedStepFromDraft', () => {
  it('restores a saved ask text including the empty string', () => {
    expect(seedStepFromDraft(askStep(), draft({ a: '' }))).toBe('');
    expect(seedStepFromDraft(askStep(), draft({ a: 'hello' }))).toBe('hello');
  });

  it('restores a saved approve label', () => {
    expect(seedStepFromDraft(approveStep(), draft({ a: 'yes' }))).toBe('yes');
  });

  it('restores a declared choose label', () => {
    expect(seedStepFromDraft(chooseStep(), draft({ c: 'stable' }))).toEqual({ selection: 'stable', customText: '' });
  });

  it('seeds the custom-answer row with a choose value that is not a label', () => {
    expect(seedStepFromDraft(chooseStep(), draft({ c: 'my own' }))).toEqual({
      selection: CUSTOM_ANSWER_LABEL,
      customText: 'my own',
    });
  });

  it('restores a saved pick label list into the checked labels', () => {
    expect(seedStepFromDraft(pickStep(), draft({ p: ['Intro', 'Conclusion'] }))).toEqual({
      checked: ['Intro', 'Conclusion'],
      customText: '',
      customChecked: false,
    });
  });

  it('restores a saved pick typed value into the alternative row', () => {
    expect(seedStepFromDraft(pickStep(), draft({ p: 'typed' }))).toEqual({
      checked: [],
      customText: 'typed',
      customChecked: true,
    });
  });
});

describe('seedStepIndex', () => {
  it('returns the saved draft step when it is in range', () => {
    expect(seedStepIndex(batchOf([askStep('a'), askStep('b'), askStep('c')], draft({}, 2)))).toBe(2);
  });

  it('returns the first question when there is no saved draft', () => {
    expect(seedStepIndex(batchOf([askStep('a'), askStep('b')]))).toBe(0);
  });

  it('clamps a saved step above the last question and below zero', () => {
    expect(seedStepIndex(batchOf([askStep('a'), askStep('b')], draft({}, 9)))).toBe(1);
    expect(seedStepIndex(batchOf([askStep('a'), askStep('b')], draft({}, -4)))).toBe(0);
  });
});

describe('seedFormState', () => {
  it('clamps a saved step above the last question to the last question', () => {
    expect(seedFormState(batchOf([askStep('a'), askStep('b')], draft({}, 5))).step).toBe(1);
  });

  it('clamps a saved step below zero to the first question', () => {
    expect(seedFormState(batchOf([askStep('a'), askStep('b')], draft({}, -1))).step).toBe(0);
  });

  it('starts at step zero with empty answers when there is no saved draft', () => {
    expect(seedFormState(batchOf([askStep('a')]))).toEqual({ step: 0, inputs: [''], answers: {} });
  });

  it('seeds the saved step, the saved answers, and each input from a saved draft', () => {
    expect(seedFormState(batchOf([approveStep('a'), askStep('b')], draft({ a: 'yes', b: 'typed' }, 1)))).toEqual({
      step: 1,
      inputs: ['yes', 'typed'],
      answers: { a: 'yes', b: 'typed' },
    });
  });
});

describe('hasStepSelection', () => {
  it('reports a choose step with a selection and not an empty one', () => {
    expect(hasStepSelection(chooseStep(), { selection: 'stable', customText: '' })).toBe(true);
    expect(hasStepSelection(chooseStep(), { selection: '', customText: '' })).toBe(false);
  });

  it('reports a pick step with a checked label or a checked alternative and not an empty pick step', () => {
    expect(hasStepSelection(pickStep(), selection(['Intro']))).toBe(true);
    expect(hasStepSelection(pickStep(), selection([], 'mine'))).toBe(true);
    expect(hasStepSelection(pickStep(), selection())).toBe(false);
  });

  it('reports false for ask and approve steps', () => {
    expect(hasStepSelection(askStep(), 'typed')).toBe(false);
    expect(hasStepSelection(approveStep(), 'yes')).toBe(false);
  });
});

describe('withStepAnswer', () => {
  it('sets the step id to its answer when the step is submit-enabled', () => {
    expect(withStepAnswer({ b: 'kept' }, askStep('a'), 'hi')).toEqual({ b: 'kept', a: 'hi' });
    expect(withStepAnswer({}, chooseStep('c'), { selection: 'stable', customText: '' })).toEqual({ c: 'stable' });
  });

  it('drops the step id when an approve label is absent from its options', () => {
    const result = withStepAnswer({ a: 'yes', b: 'x' }, approveStep('a'), 'maybe');
    expect(result).toEqual({ b: 'x' });
    expect(Object.hasOwn(result, 'a')).toBe(false);
  });

  it('drops the step id when a custom choose answer is only whitespace', () => {
    const result = withStepAnswer({ c: 'old' }, chooseStep('c'), { selection: CUSTOM_ANSWER_LABEL, customText: ' '.repeat(3) });
    expect(Object.hasOwn(result, 'c')).toBe(false);
  });
});

describe('selectAllStepInput and clearAllStepInput', () => {
  it('checks every declared label of a pick step and clears the alternative', () => {
    const next = selectAllStepInput(pickStep(), selection([], 'mine'));
    expect(next.checked).toEqual(['Intro', 'Body', 'Conclusion']);
    expect(next.customText).toBe('');
    expect(next.customChecked).toBe(false);
  });

  it('unchecks every label of a pick step and clears the alternative', () => {
    const next = clearAllStepInput(pickStep(), selection(['Intro'], 'mine'));
    expect(next.checked).toEqual([]);
    expect(next.customText).toBe('');
    expect(next.customChecked).toBe(false);
  });

  it('seeds from the default pick state when the step has no saved input yet', () => {
    expect(selectAllStepInput(pickStep(), '').checked).toEqual(['Intro', 'Body', 'Conclusion']);
    expect(clearAllStepInput(pickStep(), '').checked).toEqual([]);
  });
});
