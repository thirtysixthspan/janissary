import { describe, expect, it } from 'vitest';
import {
  CUSTOM_ANSWER_LABEL,
  formatQuestionAnswer,
  refusesQuestionAnswer,
  validateChoiceRequest,
  validatePickAnswer,
  validatePickRequest,
} from './question-choice.js';

describe('validateChoiceRequest', () => {
  it('accepts a valid list with descriptions and a default, keeping labels and descriptions verbatim', () => {
    const choices = [
      { label: ' Ship it ', description: ' Deploy to production ' },
      { label: 'Hold off', description: 'Wait for the next release' },
    ];
    expect(validateChoiceRequest('  Ship today?  ', choices, ' Ship it '))
      .toEqual({ question: '  Ship today?  ', choices, defaultOption: ' Ship it ' });
  });

  it('rejects a blank or whitespace-only question', () => {
    expect(validateChoiceRequest(' '.repeat(3), [{ label: 'Yes' }])).toBeUndefined();
    expect(validateChoiceRequest('', [{ label: 'Yes' }])).toBeUndefined();
  });

  it('rejects an empty choice list', () => {
    expect(validateChoiceRequest('Ship it?', [])).toBeUndefined();
  });

  it('rejects a blank or whitespace-only option label', () => {
    expect(validateChoiceRequest('Ship it?', [{ label: '' }])).toBeUndefined();
    expect(validateChoiceRequest('Ship it?', [{ label: '  ' }, { label: 'Yes' }])).toBeUndefined();
  });

  it('rejects the exact reserved label', () => {
    expect(validateChoiceRequest('Ship it?', [{ label: CUSTOM_ANSWER_LABEL }])).toBeUndefined();
    expect(validateChoiceRequest('Ship it?', [{ label: CUSTOM_ANSWER_LABEL.toLowerCase() }])).toBeDefined();
  });

  it('rejects an exact duplicate label', () => {
    expect(validateChoiceRequest('Ship it?', [{ label: 'Yes' }, { label: 'Yes' }])).toBeUndefined();
  });

  it('retains labels that differ only in case or whitespace', () => {
    const choices = [{ label: 'Yes' }, { label: 'yes' }, { label: ' Yes ' }];
    expect(validateChoiceRequest('Ship it?', choices)).toEqual({ question: 'Ship it?', choices });
  });

  it('rejects an empty or whitespace-only option description', () => {
    expect(validateChoiceRequest('Ship it?', [{ label: 'Yes', description: '' }])).toBeUndefined();
    expect(validateChoiceRequest('Ship it?', [{ label: 'Yes', description: '  ' }])).toBeUndefined();
  });

  it('rejects a default that does not exactly match an option label', () => {
    expect(validateChoiceRequest('Ship it?', [{ label: 'Yes' }], 'yes')).toBeUndefined();
    expect(validateChoiceRequest('Ship it?', [{ label: 'Yes' }], ' Yes')).toBeUndefined();
  });
});

describe('validatePickRequest', () => {
  it('accepts a well-formed request with fields in declaration order and absent optional keys omitted', () => {
    const choices = [
      { label: ' Introduction ', description: ' Read the intro ' },
      { label: 'Conclusion', description: 'Read the conclusion' },
    ];
    expect(validatePickRequest('  Which chapters?  ', choices, [' Introduction ', 'Conclusion'], 2))
      .toEqual({
        question: '  Which chapters?  ',
        choices,
        defaultOptions: [' Introduction ', 'Conclusion'],
        max: 2,
      });
    expect(validatePickRequest('Which chapters?', choices))
      .toStrictEqual({ question: 'Which chapters?', choices });
  });

  it('rejects a blank or whitespace-only question', () => {
    const choices = [{ label: 'Yes' }];
    expect(validatePickRequest('', choices)).toBeUndefined();
    expect(validatePickRequest(' '.repeat(3), choices)).toBeUndefined();
  });

  it('rejects an empty choice list', () => {
    expect(validatePickRequest('Pick one?', [])).toBeUndefined();
  });

  it('rejects a blank or whitespace-only label', () => {
    expect(validatePickRequest('Pick one?', [{ label: '' }])).toBeUndefined();
    expect(validatePickRequest('Pick one?', [{ label: '  ' }, { label: 'Yes' }])).toBeUndefined();
  });

  it('rejects an exact duplicate label', () => {
    expect(validatePickRequest('Pick one?', [{ label: 'Yes' }, { label: 'Yes' }])).toBeUndefined();
  });

  it('rejects the reserved label as a declared option', () => {
    expect(validatePickRequest('Pick one?', [{ label: CUSTOM_ANSWER_LABEL }])).toBeUndefined();
    expect(validatePickRequest('Pick one?', [{ label: CUSTOM_ANSWER_LABEL.toLowerCase() }])).toBeDefined();
  });

  it('rejects an empty or whitespace-only description', () => {
    expect(validatePickRequest('Pick one?', [{ label: 'Yes', description: '' }])).toBeUndefined();
    expect(validatePickRequest('Pick one?', [{ label: 'Yes', description: '  ' }])).toBeUndefined();
  });

  it('rejects a cap that is not a finite whole number of at least 1', () => {
    const choices = [{ label: 'Yes' }, { label: 'No' }];
    expect(validatePickRequest('Pick?', choices, undefined, NaN)).toBeUndefined();
    expect(validatePickRequest('Pick?', choices, undefined, Infinity)).toBeUndefined();
    expect(validatePickRequest('Pick?', choices, undefined, 1.5)).toBeUndefined();
    expect(validatePickRequest('Pick?', choices, undefined, 0)).toBeUndefined();
    expect(validatePickRequest('Pick?', choices, undefined, -1)).toBeUndefined();
  });

  it('rejects an undeclared or blank default', () => {
    const choices = [{ label: 'Yes' }, { label: ' No ' }];
    expect(validatePickRequest('Pick?', choices, ['yes'])).toBeUndefined();
    expect(validatePickRequest('Pick?', choices, [' Yes'])).toBeUndefined();
    expect(validatePickRequest('Pick?', choices, [''])).toBeUndefined();
    expect(validatePickRequest('Pick?', choices, [' '.repeat(3)])).toBeUndefined();
  });

  it('rejects a repeated default', () => {
    const choices = [{ label: 'Yes' }, { label: 'No' }];
    expect(validatePickRequest('Pick?', choices, ['Yes', 'Yes'])).toBeUndefined();
  });

  it('rejects more defaults than the cap', () => {
    const choices = [{ label: 'Yes' }, { label: 'No' }, { label: 'Maybe' }];
    expect(validatePickRequest('Pick?', choices, ['Yes', 'No'], 1)).toBeUndefined();
  });

  it('accepts an empty default list and omits defaultOptions', () => {
    const choices = [{ label: 'Yes' }, { label: 'No' }];
    expect(validatePickRequest('Pick?', choices, [])).toStrictEqual({ question: 'Pick?', choices });
  });

  it('accepts a cap above the option count without clamping it', () => {
    const choices = [{ label: 'Yes' }, { label: 'No' }];
    expect(validatePickRequest('Pick?', choices, undefined, 10))
      .toStrictEqual({ question: 'Pick?', choices, max: 10 });
  });
});

describe('validatePickAnswer', () => {
  const choices = [{ label: 'Introduction' }, { label: 'Conclusion' }];

  it('accepts an empty list regardless of the cap', () => {
    expect(validatePickAnswer(choices, undefined, [])).toBe(true);
    expect(validatePickAnswer(choices, 1, [])).toBe(true);
  });

  it('accepts a non-empty list of declared labels with no cap and with the cap at its length', () => {
    const answer = ['Introduction', 'Conclusion'];
    expect(validatePickAnswer(choices, undefined, answer)).toBe(true);
    expect(validatePickAnswer(choices, 2, answer)).toBe(true);
  });

  it('rejects an undeclared label including a case or whitespace variant', () => {
    expect(validatePickAnswer(choices, undefined, ['Missing'])).toBe(false);
    expect(validatePickAnswer(choices, undefined, ['introduction'])).toBe(false);
    expect(validatePickAnswer(choices, undefined, [' Introduction'])).toBe(false);
  });

  it('rejects a repeated label', () => {
    expect(validatePickAnswer(choices, undefined, ['Introduction', 'Introduction'])).toBe(false);
  });

  it('rejects a blank or whitespace-only string and accepts nonblank text verbatim including the reserved label', () => {
    expect(validatePickAnswer(choices, undefined, '')).toBe(false);
    expect(validatePickAnswer(choices, undefined, ' '.repeat(3))).toBe(false);
    expect(validatePickAnswer(choices, undefined, '  Custom  ')).toBe(true);
    expect(validatePickAnswer(choices, undefined, CUSTOM_ANSWER_LABEL)).toBe(true);
  });

  it('rejects a list longer than the cap', () => {
    expect(validatePickAnswer(choices, 1, ['Introduction', 'Conclusion'])).toBe(false);
  });
});

describe('refusesQuestionAnswer', () => {
  const choices = [{ label: 'Introduction' }, { label: 'Conclusion' }];

  it('accepts a blank ask string', () => {
    expect(refusesQuestionAnswer('ask', undefined, [], undefined, '')).toBe(false);
  });

  it('accepts an empty pick list', () => {
    expect(refusesQuestionAnswer('pick', undefined, choices, undefined, [])).toBe(false);
  });

  it('accepts nonblank choose text', () => {
    expect(refusesQuestionAnswer('choose', undefined, choices, undefined, 'Custom')).toBe(false);
  });

  it('refuses an approve label absent from options', () => {
    expect(refusesQuestionAnswer('approve', ['Yes', 'No'], [], undefined, 'Maybe')).toBe(true);
  });

  it('refuses a whitespace-only choose answer', () => {
    expect(refusesQuestionAnswer('choose', undefined, choices, undefined, ' '.repeat(3))).toBe(true);
  });

  it('refuses a blank pick string', () => {
    expect(refusesQuestionAnswer('pick', undefined, choices, undefined, ' '.repeat(3))).toBe(true);
  });

  it('refuses an over-cap pick list', () => {
    expect(refusesQuestionAnswer('pick', undefined, choices, 1, ['Introduction', 'Conclusion'])).toBe(true);
  });

  it('refuses an undeclared pick label', () => {
    expect(refusesQuestionAnswer('pick', undefined, choices, undefined, ['Missing'])).toBe(true);
  });

  it('refuses a repeated pick label', () => {
    expect(refusesQuestionAnswer('pick', undefined, choices, undefined, ['Introduction', 'Introduction'])).toBe(true);
  });

  it('refuses an array on ask, approve, or choose', () => {
    expect(refusesQuestionAnswer('ask', undefined, choices, undefined, ['Yes'])).toBe(true);
    expect(refusesQuestionAnswer('approve', ['Yes', 'No'], [], undefined, ['Yes'])).toBe(true);
    expect(refusesQuestionAnswer('choose', undefined, choices, undefined, ['Yes'])).toBe(true);
  });
});

describe('formatQuestionAnswer', () => {
  it('returns a string answer unchanged', () => {
    expect(formatQuestionAnswer('8080')).toBe('8080');
  });

  it('serializes a list answer as compact JSON', () => {
    expect(formatQuestionAnswer(['Introduction', 'Conclusion'])).toBe('["Introduction","Conclusion"]');
  });

  it('serializes an empty list as empty array text', () => {
    expect(formatQuestionAnswer([])).toBe('[]');
  });

  it('serializes a record as compact JSON object text with pick arrays intact', () => {
    const answer = { release: 'stable', sections: ['Intro'], notes: 'ship it' };
    expect(formatQuestionAnswer(answer)).toBe('{"release":"stable","sections":["Intro"],"notes":"ship it"}');
  });

  it('serializes a one-entry record as an id-keyed object', () => {
    expect(formatQuestionAnswer({ release: 'stable' })).toBe('{"release":"stable"}');
  });
});
