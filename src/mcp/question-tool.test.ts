import { describe, expect, it } from 'vitest';
import { QUESTION_ERROR, validateQuestionArgs } from './question-tool.js';

describe('validateQuestionArgs', () => {
  it('rejects an unknown kind with the exact error text', () => {
    expect(validateQuestionArgs({ tab: 'build', kind: 'maybe', question: 'Deploy?' })).toEqual({
      error: 'kind must be "ask", "approve", "choose", or "pick".',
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

  it('accepts a valid pick with object options, defaultOptions, and max', () => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind: 'pick',
      question: 'Which sections?',
      options: [
        { label: 'Introduction', description: 'Opening' },
        { label: 'Conclusion' },
      ],
      defaultOptions: ['Introduction'],
      max: 2,
    })).toEqual({
      tab: 'build',
      kind: 'pick',
      question: 'Which sections?',
      choices: [
        { label: 'Introduction', description: 'Opening' },
        { label: 'Conclusion' },
      ],
      defaultOptions: ['Introduction'],
      max: 2,
    });
  });

  it.each([
    { label: 'a bare string option', options: ['Introduction'] },
    { label: 'a non-array options list', options: { label: 'Introduction' } },
    { label: 'a blank question', options: [{ label: 'Introduction' }], question: ' '.repeat(3) },
    { label: 'a non-string defaultOptions entry', options: [{ label: 'Introduction' }], defaultOptions: ['Introduction', 2] },
    { label: 'a non-array defaultOptions', options: [{ label: 'Introduction' }], defaultOptions: 'Introduction' },
    { label: 'an undeclared default', options: [{ label: 'Introduction' }], defaultOptions: ['Conclusion'] },
    { label: 'a repeated default', options: [{ label: 'Introduction' }], defaultOptions: ['Introduction', 'Introduction'] },
    { label: 'more defaults than max', options: [{ label: 'Introduction' }, { label: 'Conclusion' }], defaultOptions: ['Introduction', 'Conclusion'], max: 1 },
    { label: 'a fractional max', options: [{ label: 'Introduction' }], max: 1.5 },
    { label: 'a zero max', options: [{ label: 'Introduction' }], max: 0 },
    { label: 'a non-number max', options: [{ label: 'Introduction' }], max: '2' },
  ])('rejects $label for pick with the exact error text', ({ options, question, defaultOptions, max }) => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind: 'pick',
      question: question ?? 'Which sections?',
      options,
      defaultOptions,
      max,
    })).toEqual({ error: 'Invalid pick question.' });
  });

  it.each([
    { kind: 'ask', options: ['Staging'] },
    { kind: 'approve', options: ['Staging'] },
    { kind: 'choose', options: [{ label: 'Stable' }] },
  ])('refuses defaultOptions on $kind with the exact pick error text', ({ kind, options }) => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind,
      question: 'Deploy?',
      options,
      defaultOptions: ['Stable'],
    })).toEqual({ error: 'Invalid pick question.' });
  });

  it.each([
    { kind: 'ask', options: ['Staging'] },
    { kind: 'approve', options: ['Staging'] },
    { kind: 'choose', options: [{ label: 'Stable' }] },
  ])('refuses max on $kind with the exact pick error text', ({ kind, options }) => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind,
      question: 'Deploy?',
      options,
      max: 2,
    })).toEqual({ error: 'Invalid pick question.' });
  });

  it('accepts an empty defaultOptions and a max above the option count', () => {
    expect(validateQuestionArgs({
      tab: 'build',
      kind: 'pick',
      question: 'Which sections?',
      options: [{ label: 'Introduction' }, { label: 'Conclusion' }],
      defaultOptions: [],
      max: 10,
    })).toEqual({
      tab: 'build',
      kind: 'pick',
      question: 'Which sections?',
      choices: [{ label: 'Introduction' }, { label: 'Conclusion' }],
      max: 10,
    });
  });
});

describe('documented MCP examples', () => {
  it('resolves the documented ask example to the typed question', () => {
    expect(validateQuestionArgs({
      tab: 'opencode',
      kind: 'ask',
      question: 'What should the plan focus on?',
      options: ['Performance', 'Simplicity'],
    })).toEqual({
      tab: 'opencode',
      kind: 'ask',
      question: 'What should the plan focus on?',
      options: ['Performance', 'Simplicity'],
    });
  });

  it('resolves the documented approve example to its string options', () => {
    expect(validateQuestionArgs({
      tab: 'opencode',
      kind: 'approve',
      question: 'Which implementation approach should we use?',
      options: ['Incremental rollout', 'Full rewrite', 'Extend existing code', 'Spike first'],
    })).toEqual({
      tab: 'opencode',
      kind: 'approve',
      question: 'Which implementation approach should we use?',
      options: ['Incremental rollout', 'Full rewrite', 'Extend existing code', 'Spike first'],
    });
  });

  it('resolves the documented choose example to choices and a default label', () => {
    expect(validateQuestionArgs({
      tab: 'opencode',
      kind: 'choose',
      question: 'Which approach should we take?',
      options: [
        { label: 'Incremental rollout', description: 'Ship in small steps' },
        { label: 'Full rewrite', description: 'Replace in one pass' },
      ],
      defaultOption: 'Incremental rollout',
    })).toEqual({
      tab: 'opencode',
      kind: 'choose',
      question: 'Which approach should we take?',
      choices: [
        { label: 'Incremental rollout', description: 'Ship in small steps' },
        { label: 'Full rewrite', description: 'Replace in one pass' },
      ],
      defaultOption: 'Incremental rollout',
    });
  });

  it('resolves the documented pick example to choices, defaults, and a cap', () => {
    expect(validateQuestionArgs({
      tab: 'opencode',
      kind: 'pick',
      question: 'Which sections should the plan cover?',
      options: [{ label: 'Intro' }, { label: 'Conclusion' }, { label: 'Tests' }],
      defaultOptions: ['Intro'],
      max: 2,
    })).toEqual({
      tab: 'opencode',
      kind: 'pick',
      question: 'Which sections should the plan cover?',
      choices: [{ label: 'Intro' }, { label: 'Conclusion' }, { label: 'Tests' }],
      defaultOptions: ['Intro'],
      max: 2,
    });
  });
});
