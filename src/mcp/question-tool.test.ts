import { describe, expect, it } from 'vitest';
import { QUESTION_ERROR, validateQuestionArgs } from './question-tool.js';

describe('validateQuestionArgs', () => {
  it('rejects an unknown kind with the exact error text', () => {
    expect(validateQuestionArgs({ tab: 'build', kind: 'maybe', question: 'Deploy?' })).toEqual({
      error: 'kind must be "ask", "approve", or "choose".',
    });
  });

  it('rejects an empty question with the exact error text', () => {
    expect(validateQuestionArgs({ tab: 'build', kind: 'ask', question: ' '.repeat(3) })).toEqual({
      error: 'question must not be empty.',
    });
  });

  it('rejects an approve with no options with the exact error text', () => {
    expect(validateQuestionArgs({ tab: 'build', kind: 'approve', question: 'Deploy?', options: [] })).toEqual({
      error: 'approve needs at least one option.',
    });
  });

  it.each(['approve', 'ask'])('rejects a non-string option for %s with the exact error text', (kind) => {
    expect(validateQuestionArgs({ tab: 'build', kind, question: 'Deploy?', options: ['Staging', null] })).toEqual({
      error: 'options must be a list of strings.',
    });
  });

  it('declares the exact no-tab error text produced after tab resolution', () => {
    expect(QUESTION_ERROR.noTab('build')).toBe('No tab named "build".');
  });

  it('accepts a valid ask', () => {
    expect(validateQuestionArgs({ tab: 'build', kind: 'ask', question: 'Which port?' })).toEqual({
      tab: 'build',
      kind: 'ask',
      question: 'Which port?',
    });
  });

  it('accepts a valid approve with options', () => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind: 'approve',
      question: 'Deploy?',
      options: ['Staging', 'Production'],
    })).toEqual({
      tab: 'build',
      kind: 'approve',
      question: 'Deploy?',
      options: ['Staging', 'Production'],
    });
  });

  it('accepts a valid choose with option objects and a default label', () => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      options: [
        { label: 'Stable', description: 'Stable release' },
        { label: 'Beta' },
      ],
      defaultOption: 'Stable',
    })).toEqual({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      choices: [
        { label: 'Stable', description: 'Stable release' },
        { label: 'Beta' },
      ],
      defaultOption: 'Stable',
    });
  });

  it('ignores extra keys on a choose option object', () => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      options: [{ label: 'Stable', description: 'Stable release', weight: 2 }],
    })).toEqual({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'Stable', description: 'Stable release' }],
    });
  });

  it.each([
    { label: 'a bare string option', options: ['Stable'] },
    { label: 'a non-array options list', options: { label: 'Stable' } },
    { label: 'a blank question', options: [{ label: 'Stable' }], question: ' '.repeat(3) },
    { label: 'a non-string default', options: [{ label: 'Stable' }], defaultOption: 2 },
    { label: 'a default that is not a label', options: [{ label: 'Stable' }], defaultOption: 'Beta' },
  ])('rejects $label for choose with the exact error text', ({ options, question, defaultOption }) => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind: 'choose',
      question: question ?? 'Release?',
      options,
      defaultOption,
    })).toEqual({ error: 'Invalid choice question.' });
  });

  it.each(['ask', 'approve'])('ignores defaultOption for %s', (kind) => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind,
      question: 'Deploy?',
      options: ['Staging'],
      defaultOption: 'Staging',
    })).toEqual({
      tab: 'build',
      kind,
      question: 'Deploy?',
      options: ['Staging'],
    });
  });
});
