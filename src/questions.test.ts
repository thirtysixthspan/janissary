import { describe, expect, it, vi } from 'vitest';
import { QUESTION_CANCELLED, Questions, type QuestionRequest } from './questions.js';

function batchFor(questions: Questions, tab: string) {
  const pending = questions.pendingFor(tab);
  if (pending?.kind !== 'batch') throw new Error('expected a pending batch');
  return pending;
}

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

    expect(questions.pendingFor('build')).toMatchObject({ question: 'First?' });
    questions.answer('build', questions.pendingFor('build')!.id, 'first answer');
    await expect(first).resolves.toBe('first answer');
    expect(questions.pendingFor('build')).toMatchObject({ question: 'Second?' });
    expect(changes).toHaveBeenLastCalledWith('build', expect.objectContaining({ question: 'Second?' }), 'new');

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

  const batchRequest = () => ({
    tab: 'build',
    kind: 'batch' as const,
    questions: [
      { id: 'a', header: 'A', kind: 'ask' as const, question: 'First?' },
      { id: 'b', header: 'B', kind: 'ask' as const, question: 'Second?' },
    ],
  });

  it('queues a batch behind a single question and a single question behind a batch', async () => {
    const questions = new Questions();
    const single = questions.register({ tab: 'build', kind: 'ask', question: 'Single?' });
    const batch = questions.register(batchRequest());

    expect(questions.pendingFor('build')).toMatchObject({ question: 'Single?' });

    questions.answer('build', questions.pendingFor('build')!.id, 'single answer');
    await expect(single).resolves.toBe('single answer');
    expect(questions.pendingFor('build')?.kind).toBe('batch');
    expect(batchFor(questions, 'build').questions.map((q) => q.id)).toEqual(['a', 'b']);

    const later = questions.register({ tab: 'build', kind: 'ask', question: 'Later?' });
    questions.answer('build', batchFor(questions, 'build').id, { a: 'one', b: 'two' });
    await expect(batch).resolves.toEqual({ a: 'one', b: 'two' });
    expect(questions.pendingFor('build')).toMatchObject({ question: 'Later?' });

    questions.answer('build', questions.pendingFor('build')!.id, 'later answer');
    await expect(later).resolves.toBe('later answer');
  });

  it('resolves a complete batch answer and keeps a refused one pending', async () => {
    const questions = new Questions();
    const result = questions.register(batchRequest());
    const pending = batchFor(questions, 'build');

    expect(questions.answer('build', pending.id, { a: 'one' })).toBe(false);
    expect(questions.answer('build', pending.id, { a: 'one', b: 'two', extra: 'x' })).toBe(false);
    expect(questions.answer('build', pending.id, 'one')).toBe(false);
    expect(batchFor(questions, 'build').id).toBe(pending.id);

    expect(questions.answer('build', pending.id, { a: 'one', b: 'two' })).toBe(true);
    await expect(result).resolves.toEqual({ a: 'one', b: 'two' });
    expect(questions.pendingFor('build')).toBeUndefined();
  });

  it('resolves a batch promise with the exact id-keyed answer record', async () => {
    const questions = new Questions();
    const result = questions.register({
      tab: 'build',
      kind: 'batch',
      questions: [
        { id: 'release', header: 'R', kind: 'ask', question: 'Version?' },
        {
          id: 'sections', header: 'S', kind: 'pick', question: 'Sections?',
          choices: [{ label: 'Intro' }, { label: 'Tests' }],
        },
      ],
    });
    const pending = batchFor(questions, 'build');
    const answers = { release: 'stable', sections: ['Intro'] };

    expect(questions.answer('build', pending.id, answers)).toBe(true);
    await expect(result).resolves.toStrictEqual(answers);
  });

  it('refuses a record sent to a single question and keeps it pending', () => {
    const questions = new Questions();
    void questions.register({ tab: 'build', kind: 'ask', question: 'Single?' });
    const pending = questions.pendingFor('build')!;

    expect(questions.answer('build', pending.id, { a: 'one' })).toBe(false);
    expect(questions.pendingFor('build')?.id).toBe(pending.id);
  });

  it('resolves a batch with Question cancelled. from cancelTab and closeAll', async () => {
    const byTab = new Questions();
    const first = byTab.register(batchRequest());
    byTab.cancelTab('build');
    await expect(first).resolves.toBe(QUESTION_CANCELLED);

    const byShutdown = new Questions();
    const second = byShutdown.register(batchRequest());
    byShutdown.closeAll();
    await expect(second).resolves.toBe(QUESTION_CANCELLED);
  });

  it('projects a saved batch draft and reports it with the draft reason', () => {
    const changes = vi.fn();
    const questions = new Questions(changes);
    void questions.register(batchRequest());
    const pending = batchFor(questions, 'build');
    changes.mockClear();

    expect(questions.updateDraft('build', pending.id, 1, { a: 'one' })).toBe(true);
    const view = batchFor(questions, 'build');
    expect(view.id).toBe(pending.id);
    expect(view.questions.map((q) => q.id)).toEqual(['a', 'b']);
    expect(view.draft).toEqual({ step: 1, answers: { a: 'one' } });
    expect(changes).toHaveBeenCalledExactlyOnceWith('build', view, 'draft');
  });

  it('passes the pending batch view to the change callback on a draft save, as every other path does', () => {
    const changes = vi.fn();
    const questions = new Questions(changes);
    void questions.register(batchRequest());
    const pending = batchFor(questions, 'build');
    changes.mockClear();

    expect(questions.updateDraft('build', pending.id, 1, { a: 'one' })).toBe(true);

    expect(changes).toHaveBeenCalledExactlyOnceWith('build', questions.pendingFor('build'), 'draft');
    expect(questions.pendingFor('build')).toMatchObject({
      kind: 'batch',
      id: pending.id,
      draft: { step: 1, answers: { a: 'one' } },
    });
  });

  it('returns the pending batch with its saved step and answers from pendingFor', () => {
    const questions = new Questions();
    void questions.register(batchRequest());
    const first = batchFor(questions, 'build');

    expect(questions.pendingFor('build')?.kind).toBe('batch');
    expect(first.questions.map((q) => q.id)).toEqual(['a', 'b']);

    expect(questions.updateDraft('build', first.id, 1, { a: 'one' })).toBe(true);
    expect(questions.pendingFor('build')).toMatchObject({
      kind: 'batch',
      id: first.id,
      tab: 'build',
      questions: first.questions,
      draft: { step: 1, answers: { a: 'one' } },
    });
  });

  it('still projects a single question on the same field without batch-only fields', () => {
    const questions = new Questions();
    void questions.register({ tab: 'build', kind: 'ask', question: 'What port?' });
    const pending = questions.pendingFor('build');

    expect(pending).toMatchObject({ id: expect.any(String), tab: 'build', kind: 'ask', question: 'What port?' });
    expect(pending).not.toHaveProperty('questions');
    expect(pending).not.toHaveProperty('header');
    expect(pending).not.toHaveProperty('draft');
  });

  it('ignores a draft with an unknown id, an out-of-range step, or an unknown answer id', () => {
    const changes = vi.fn();
    const questions = new Questions(changes);
    void questions.register(batchRequest());
    const pending = batchFor(questions, 'build');
    changes.mockClear();

    expect(questions.updateDraft('build', 'unknown-id', 0, {})).toBe(false);
    expect(questions.updateDraft('build', pending.id, 2, {})).toBe(false);
    expect(questions.updateDraft('build', pending.id, 1, { unknown: 'one' })).toBe(false);
    expect(batchFor(questions, 'build').draft).toBeUndefined();
    expect(changes).not.toHaveBeenCalled();
  });
});
