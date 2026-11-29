import type { PendingQuestionView } from '@shared/protocol';
import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';
import { describe, expect, it } from 'vitest';
import {
  clearAllPickLabels,
  initialPickSelection,
  isPickSelectAllVisible,
  isPickSubmitEnabled,
  pickAnswer,
  selectAllPickLabels,
  setPickCustomChecked,
  setPickCustomText,
  togglePickLabel,
} from './pick-selection';

function question(overrides: Partial<PendingQuestionView> = {}): PendingQuestionView {
  return {
    id: 'q1',
    tab: 'shell',
    kind: 'pick',
    question: 'Which sections?',
    choices: [{ label: 'Intro' }, { label: 'Body' }, { label: 'Conclusion' }],
    ...overrides,
  };
}

describe('initialPickSelection', () => {
  it('checks exactly the labels named in defaultOptions with the alternative unset', () => {
    const state = initialPickSelection(question({ defaultOptions: ['Conclusion', 'Intro'] }));
    expect(state.checked).toEqual(['Conclusion', 'Intro']);
    expect(state.customText).toBe('');
    expect(state.customChecked).toBe(false);
  });

  it('starts with nothing checked when no defaults are supplied', () => {
    expect(initialPickSelection(question()).checked).toEqual([]);
  });
});

describe('togglePickLabel', () => {
  it('adds a label on the first toggle and removes it on the second', () => {
    const state = initialPickSelection(question());
    const added = togglePickLabel(state, 'Intro');
    expect(added.checked).toEqual(['Intro']);
    expect(togglePickLabel(added, 'Intro').checked).toEqual([]);
  });

  it('clears the alternative flag but keeps the typed text when a label is checked', () => {
    const typed = setPickCustomText(initialPickSelection(question()), 'mine');
    const toggled = togglePickLabel(typed, 'Intro');
    expect(toggled.customChecked).toBe(false);
    expect(toggled.customText).toBe('mine');
  });

  it('keeps every checkbox operable over the cap', () => {
    const state = initialPickSelection(question());
    const one = togglePickLabel(state, 'Intro');
    const two = togglePickLabel(one, 'Body');
    const three = togglePickLabel(two, 'Conclusion');
    expect(three.checked).toEqual(['Intro', 'Body', 'Conclusion']);
  });
});

describe('custom alternative', () => {
  it('checking the alternative clears every checked label', () => {
    const state = togglePickLabel(initialPickSelection(question()), 'Intro');
    expect(setPickCustomChecked(state, true).checked).toEqual([]);
  });

  it('typing the alternative clears every checked label and sets the flag', () => {
    const state = togglePickLabel(initialPickSelection(question()), 'Intro');
    const typed = setPickCustomText(state, 'mine');
    expect(typed.checked).toEqual([]);
    expect(typed.customChecked).toBe(true);
    expect(typed.customText).toBe('mine');
  });

  it('clearing the typed text back to blank clears the labels but does not restore them', () => {
    const state = togglePickLabel(initialPickSelection(question()), 'Intro');
    const typed = setPickCustomText(state, 'mine');
    const blanked = setPickCustomText(typed, '');
    expect(blanked.checked).toEqual([]);
    expect(blanked.customChecked).toBe(true);
  });
});

describe('Select all and Clear all', () => {
  it('Select all checks every declared label and clears the alternative', () => {
    const q = question();
    const state = setPickCustomText(initialPickSelection(q), 'mine');
    const all = selectAllPickLabels(state, q);
    expect(all.checked).toEqual(['Intro', 'Body', 'Conclusion']);
    expect(all.customChecked).toBe(false);
    expect(all.customText).toBe('');
  });

  it('Clear all unchecks every label and clears the alternative', () => {
    const q = question({ defaultOptions: ['Intro', 'Body'] });
    const state = setPickCustomText(initialPickSelection(q), 'mine');
    const cleared = clearAllPickLabels(state);
    expect(cleared.checked).toEqual([]);
    expect(cleared.customChecked).toBe(false);
    expect(cleared.customText).toBe('');
  });

  it('hides Select all when the cap is below the option count', () => {
    expect(isPickSelectAllVisible(question({ max: 2 }))).toBe(false);
  });

  it('shows Select all with no cap or a cap equal to the option count', () => {
    expect(isPickSelectAllVisible(question())).toBe(true);
    expect(isPickSelectAllVisible(question({ max: 3 }))).toBe(true);
  });

  it('needs no visibility rule to Clear all under a cap', () => {
    const q = question({ max: 2, defaultOptions: ['Intro', 'Body'] });
    expect(clearAllPickLabels(initialPickSelection(q)).checked).toEqual([]);
  });
});

describe('Submit enablement', () => {
  it('stays enabled with nothing checked and no typed text', () => {
    expect(isPickSubmitEnabled(initialPickSelection(question()), question())).toBe(true);
  });

  it('is disabled while more labels are checked than the cap allows', () => {
    const q = question({ max: 2 });
    const state = selectAllPickLabels(initialPickSelection(q), q);
    expect(isPickSubmitEnabled(state, q)).toBe(false);
  });

  it('is enabled when the checked count equals the cap and bounds the submitted count', () => {
    const q = question({ max: 2, defaultOptions: ['Intro', 'Body'] });
    const state = initialPickSelection(q);
    expect(isPickSubmitEnabled(state, q)).toBe(true);
    expect(pickAnswer(state, q)).toEqual(['Intro', 'Body']);
  });
});

describe('pickAnswer', () => {
  it('returns an empty list with nothing checked and no typed text', () => {
    expect(pickAnswer(initialPickSelection(question()), question())).toEqual([]);
  });

  it('returns an empty list when the alternative is checked with blank or whitespace-only text', () => {
    const state = setPickCustomChecked(initialPickSelection(question()), true);
    expect(pickAnswer(state, question())).toEqual([]);
    expect(pickAnswer(setPickCustomText(state, ' '.repeat(3)), question())).toEqual([]);
  });

  it('returns non-blank typed text trimmed', () => {
    const state = setPickCustomText(initialPickSelection(question()), '  mine  ');
    expect(pickAnswer(state, question())).toBe('mine');
  });

  it('returns checked labels in declaration order despite check order', () => {
    const q = question();
    const state = togglePickLabel(togglePickLabel(initialPickSelection(q), 'Conclusion'), 'Intro');
    expect(pickAnswer(state, q)).toEqual(['Intro', 'Conclusion']);
  });

  it('returns typed text verbatim even when it equals the reserved label', () => {
    const q = question();
    const state = setPickCustomText(initialPickSelection(q), CUSTOM_ANSWER_LABEL);
    expect(pickAnswer(state, q)).toBe(CUSTOM_ANSWER_LABEL);
  });

  it('does not leak preserved typed text into a list answer after a label is checked', () => {
    const q = question();
    const typed = setPickCustomText(initialPickSelection(q), 'mine');
    const toggled = togglePickLabel(typed, 'Intro');
    expect(pickAnswer(toggled, q)).toEqual(['Intro']);
  });

  it('restores preserved typed text when the alternative is re-checked', () => {
    const q = question();
    const typed = setPickCustomText(initialPickSelection(q), 'mine');
    const toggled = togglePickLabel(typed, 'Intro');
    expect(pickAnswer(setPickCustomChecked(toggled, true), q)).toBe('mine');
  });
});

describe('purity', () => {
  it('returns a new state from every transition and leaves its input unchanged', () => {
    const q = question({ defaultOptions: ['Intro'] });
    const state = initialPickSelection(q);
    const before = { ...state, checked: [...state.checked] };
    const results = [
      togglePickLabel(state, 'Body'),
      setPickCustomText(state, 'mine'),
      setPickCustomChecked(state, true),
      selectAllPickLabels(state, q),
      clearAllPickLabels(state),
    ];
    expect(state).toEqual(before);
    for (const result of results) {
      expect(result).not.toBe(state);
      expect(result.checked).not.toBe(state.checked);
    }
  });
});
