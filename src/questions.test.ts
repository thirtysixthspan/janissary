import { describe, expect, it, vi } from 'vitest';
import { QUESTION_CANCELLED, Questions, type QuestionRequest } from './questions.js';

describe('Questions', () => {
  it('exposes a registered question for its tab', () => {
    const questions = new Questions();
    void questions.register({ tab: 'build', kind: 'ask', question: 'What port?' });

    expect(questions.pendingFor('build')).toMatchObject({
      tab: 'build',
      kind: 'ask',
      question: 'What port?',
    });
  });

  it('resolves an answered question with the given value', async () => {
    const questions = new Questions();
    const result = questions.register({
      tab: 'build',
      kind: 'approve',
      question: 'Deploy?',
      options: ['Yes', 'No'],
    });
    const pending = questions.pendingFor('build')!;

    expect(questions.answer('build', pending.id, 'Yes')).toBe(true);
    await expect(result).resolves.toBe('Yes');
    expect(questions.pendingFor('build')).toBeUndefined();
  });

  it('resolves a blank ask answer with an empty string and clears pending', async () => {
    const questions = new Questions();
    const result = questions.register({ tab: 'build', kind: 'ask', question: 'Anything?' });
    const pending = questions.pendingFor('build')!;

    expect(questions.answer('build', pending.id, '')).toBe(true);
    await expect(result).resolves.toBe('');
    expect(questions.pendingFor('build')).toBeUndefined();
  });

  it('reports cancellation to the waiting agent', async () => {
    const questions = new Questions();
    const result = questions.register({ tab: 'build', kind: 'ask', question: 'What port?' });
    const pending = questions.pendingFor('build')!;

    questions.answer('build', pending.id, null);
    await expect(result).resolves.toBe(QUESTION_CANCELLED);
  });

  it('resolves active and queued questions when their tab closes', async () => {
    const questions = new Questions();
    const first = questions.register({ tab: 'build', kind: 'ask', question: 'First?' });
    const second = questions.register({ tab: 'build', kind: 'ask', question: 'Second?' });

    questions.cancelTab('build');

    await expect(first).resolves.toBe(QUESTION_CANCELLED);
    await expect(second).resolves.toBe(QUESTION_CANCELLED);
    expect(questions.pendingFor('build')).toBeUndefined();
  });

  it('holds a second question until the first resolves', async () => {
    const changes = vi.fn();
    const questions = new Questions(changes);
    const first = questions.register({ tab: 'build', kind: 'ask', question: 'First?' });
    const second = questions.register({ tab: 'build', kind: 'ask', question: 'Second?' });

    expect(questions.pendingFor('build')?.question).toBe('First?');
    questions.answer('build', questions.pendingFor('build')!.id, 'first answer');
    await expect(first).resolves.toBe('first answer');
    expect(questions.pendingFor('build')?.question).toBe('Second?');
    expect(changes).toHaveBeenLastCalledWith('build', expect.objectContaining({ question: 'Second?' }));

    questions.answer('build', questions.pendingFor('build')!.id, 'second answer');
    await expect(second).resolves.toBe('second answer');
  });

  it('projects choices and defaultOption through pendingFor and queue promotion', async () => {
    const questions = new Questions();
    const first = questions.register({ tab: 'build', kind: 'ask', question: 'First?' });
    const choices = [{ label: 'Small' }, { label: 'Large', description: 'Bigger' }];
    const second = questions.register({
      tab: 'build',
      kind: 'choose',
      question: 'Size?',
      choices,
      defaultOption: 'Large',
    });

    questions.answer('build', questions.pendingFor('build')!.id, 'first answer');
    await expect(first).resolves.toBe('first answer');
    expect(questions.pendingFor('build')).toMatchObject({
      kind: 'choose',
      question: 'Size?',
      choices,
      defaultOption: 'Large',
    });

    questions.answer('build', questions.pendingFor('build')!.id, 'Small');
    await expect(second).resolves.toBe('Small');
  });

  it('refuses a blank or whitespace-only choose answer and keeps the question open', async () => {
    const questions = new Questions();
    const result = questions.register({
      tab: 'build',
      kind: 'choose',
      question: 'Size?',
      choices: [{ label: 'Small' }, { label: 'Large' }],
      defaultOption: 'Small',
    });
    const pending = questions.pendingFor('build')!;

    expect(questions.answer('build', pending.id, '')).toBe(false);
    expect(questions.answer('build', pending.id, ' '.repeat(3))).toBe(false);
    expect(questions.pendingFor('build')?.id).toBe(pending.id);

    expect(questions.answer('build', pending.id, 'Large')).toBe(true);
    await expect(result).resolves.toBe('Large');
  });

  it('refuses a list answer to ask, approve, and choose and keeps the question open', () => {
    const refusesList = (request: QuestionRequest) => {
      const questions = new Questions();
      void questions.register(request);
      const pending = questions.pendingFor('build')!;

      expect(questions.answer('build', pending.id, ['Yes'])).toBe(false);
      expect(questions.pendingFor('build')?.id).toBe(pending.id);
    };

    refusesList({ tab: 'build', kind: 'ask', question: 'Port?' });
    refusesList({ tab: 'build', kind: 'approve', question: 'Deploy?', options: ['Yes', 'No'] });
    refusesList({ tab: 'build', kind: 'choose', question: 'Size?', choices: [{ label: 'Yes' }, { label: 'No' }] });
  });

  it('projects defaultOptions and max for a pick question and resolves its list verbatim', async () => {
    const questions = new Questions();
    const result = questions.register({
      tab: 'build',
      kind: 'pick',
      question: 'Sections?',
      choices: [{ label: 'Introduction' }, { label: 'Conclusion' }],
      defaultOptions: ['Introduction', 'Conclusion'],
      max: 2,
    });
    const pending = questions.pendingFor('build')!;
    const selected = ['Introduction', 'Conclusion'];

    expect(questions.pendingFor('build')).toMatchObject({
      kind: 'pick',
      question: 'Sections?',
      defaultOptions: ['Introduction', 'Conclusion'],
      max: 2,
    });
    expect(questions.answer('build', pending.id, selected)).toBe(true);
    await expect(result).resolves.toEqual(selected);
  });

  it('accepts a nonblank choose answer verbatim even when it is not a listed label', async () => {
    const questions = new Questions();
    const result = questions.register({
      tab: 'build',
      kind: 'choose',
      question: 'Size?',
      choices: [{ label: 'Small' }, { label: 'Large' }],
    });
    const pending = questions.pendingFor('build')!;

    expect(questions.answer('build', pending.id, '  Custom  ')).toBe(true);
    await expect(result).resolves.toBe('  Custom  ');
    expect(questions.pendingFor('build')).toBeUndefined();
  });

  const registerPick = (request: Partial<QuestionRequest> = {}) => {
    const changes = vi.fn();
    const questions = new Questions(changes);
    const result = questions.register({
      tab: 'build',
      kind: 'pick',
      question: 'Sections?',
      choices: [{ label: 'Introduction' }, { label: 'Conclusion' }],
      ...request,
    });
    return { questions, result, pending: questions.pendingFor('build')!, changes };
  };

  it('resolves a pick answer with an empty list and clears pending', async () => {
    const { questions, result, pending } = registerPick();

    expect(questions.answer('build', pending.id, [])).toBe(true);
    await expect(result).resolves.toEqual([]);
    expect(questions.pendingFor('build')).toBeUndefined();
  });

  it('refuses an undeclared pick label and keeps the question open', () => {
    const { questions, pending, changes } = registerPick();

    expect(questions.answer('build', pending.id, ['Missing'])).toBe(false);
    expect(questions.pendingFor('build')?.id).toBe(pending.id);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('refuses a repeated pick label and keeps the question open', () => {
    const { questions, pending, changes } = registerPick();

    expect(questions.answer('build', pending.id, ['Introduction', 'Introduction'])).toBe(false);
    expect(questions.pendingFor('build')?.id).toBe(pending.id);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('refuses a blank pick string and keeps the question open', () => {
    const { questions, pending, changes } = registerPick();

    expect(questions.answer('build', pending.id, ' '.repeat(3))).toBe(false);
    expect(questions.pendingFor('build')?.id).toBe(pending.id);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('refuses an over-cap pick list and keeps the question open', () => {
    const { questions, pending, changes } = registerPick({ max: 1 });

    expect(questions.answer('build', pending.id, ['Introduction', 'Conclusion'])).toBe(false);
    expect(questions.pendingFor('build')?.id).toBe(pending.id);
    expect(changes).toHaveBeenCalledTimes(1);
  });
});
