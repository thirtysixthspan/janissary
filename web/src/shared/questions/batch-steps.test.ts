import type { PendingBatchDraft, PendingBatchQuestionView, QuestionKind } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import { describe, expect, it } from 'vitest';
import type { PickSelectionState } from './pick-selection';
import { assembleBatchAnswer, isStepSubmitEnabled, seedStepFromDraft, stepAnswer } from './batch-steps';

function makeStep(kind: QuestionKind, id: string, overrides: Partial<PendingBatchQuestionView> = {}): PendingBatchQuestionView {
  return { id, header: 'One', kind, question: 'Question?', ...overrides };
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
