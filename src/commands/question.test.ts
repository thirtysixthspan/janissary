import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TabManager } from '../tab/manager.js';
import { Questions } from '../questions.js';
import type { Managers } from '../managers.js';
import type { CommandInvocationContext } from './types.js';
import { command } from './question.js';
import { CommandManager } from '../command/manager.js';
import { backgroundRepliesFor } from '../tab/background-replies.js';
import { makeTab } from '../tab/index.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';

function makeManagers(): Managers {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers);
  seedRootTab(managers.tab);
  managers.questions = new Questions();
  managers.schedule = { get: () => [] } as unknown as Managers['schedule'];
  managers.command = new CommandManager(managers);
  return managers;
}

const log = (managers: Managers, label: string) =>
  managers.tab.tabs.find((t) => t.label === label)!.log;

function acpInvocation(signal: AbortSignal): CommandInvocationContext {
  return {
    runId: 'run', invocationId: 'invocation',
    caller: { label: 'janus', cwd: process.cwd(), context: [] },
    signal, awaitResult: true, acpTool: true,
  };
}

describe('question command', () => {
  let managers: Managers;
  beforeEach(() => { managers = makeManagers(); });

  it('has the correct name', () => {
    expect(command.name).toBe('question');
  });

  it('matches ask and approve forms case-insensitively', () => {
    expect(command.match('question ask "What port?"')).toBe(true);
    expect(command.match('QUESTION APPROVE "Deploy?" Yes No')).toBe(true);
  });

  it('matches the choose form case-insensitively', () => {
    expect(command.match('question choose "Release?" stable beta')).toBe(true);
    expect(command.match('QUESTION CHOOSE "Release?" stable')).toBe(true);
  });

  it('matches the batch form case-insensitively and rejects a near miss', () => {
    expect(command.match('question batch --id a --header A ask "Q"')).toBe(true);
    expect(command.match('QUESTION BATCH --id a --header A ask "Q"')).toBe(true);
    expect(command.match('question batching --id a')).toBe(false);
  });

  it('does not match unrelated input', () => {
    expect(command.match('questionnaire')).toBe(false);
    expect(command.match('clear')).toBe(false);
  });

  it('registers a pending ask question, marks the tab running, and resolves with the answer', async () => {
    command.run('question ask "What port?"', { label: 'janus', index: 0 }, managers);

    expect(managers.tab.isBusy('janus')).toBe(true);
    const pending = managers.questions.pendingFor('janus');
    expect(pending).toMatchObject({ tab: 'janus', kind: 'ask', question: 'What port?' });

    expect(managers.questions.answer('janus', pending!.id, '8080')).toBe(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(managers.tab.isBusy('janus')).toBe(false);
    expect(log(managers, 'janus').some((e) => e.output === '8080')).toBe(true);
  });

  it('registers a pending approve question validated against the supplied options', async () => {
    command.run('question approve "Deploy?" Yes No', { label: 'janus', index: 0 }, managers);

    const pending = managers.questions.pendingFor('janus')!;
    expect(pending).toMatchObject({ tab: 'janus', kind: 'approve', question: 'Deploy?', options: ['Yes', 'No'] });

    expect(managers.questions.answer('janus', pending.id, 'Yes')).toBe(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(log(managers, 'janus').some((e) => e.output === 'Yes')).toBe(true);
  });

  it('registers a pending choice question with its choices and default', async () => {
    command.run('question choose "Release?" --default stable stable --description "Stable release" beta', { label: 'janus', index: 0 }, managers);

    const pending = managers.questions.pendingFor('janus')!;
    expect(pending).toMatchObject({
      tab: 'janus',
      kind: 'choose',
      question: 'Release?',
      choices: [{ label: 'stable', description: 'Stable release' }, { label: 'beta' }],
      defaultOption: 'stable',
    });

    expect(managers.questions.answer('janus', pending.id, 'beta')).toBe(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(log(managers, 'janus').some((e) => e.output === 'beta')).toBe(true);
  });

  it('awaits an answer and resolves cancellation for an invocation-scoped question', async () => {
    const controller = new AbortController();
    const pendingAnswer = command.run('question ask "What next?"', { label: 'janus', index: 0 }, managers, {
      runId: 'run', invocationId: 'invocation', caller: { label: 'janus', cwd: process.cwd(), context: [] }, signal: controller.signal, awaitResult: true,
    });
    const pending = managers.questions.pendingFor('janus')!;
    expect(managers.questions.answer('janus', pending.id, 'Continue')).toBe(true);
    await expect(pendingAnswer).resolves.toBe('Continue');

    const cancelled = command.run('question ask "Stop?"', { label: 'janus', index: 0 }, managers, {
      runId: 'run-2', invocationId: 'invocation-2', caller: { label: 'janus', cwd: process.cwd(), context: [] }, signal: controller.signal, awaitResult: true,
    });
    controller.abort();
    await expect(cancelled).resolves.toBe('Question cancelled.');
  });

  it('returns the answer for an ACP invocation without marking the tab running', async () => {
    const startRunning = vi.spyOn(managers.tab, 'startRunning');
    const finishRunning = vi.spyOn(managers.tab, 'finishRunning');
    const answer = command.run(
      'question ask "What port?"', { label: 'janus', index: 0 }, managers, acpInvocation(new AbortController().signal),
    );
    const pending = managers.questions.pendingFor('janus')!;
    expect(managers.questions.answer('janus', pending.id, '8080')).toBe(true);

    await expect(answer).resolves.toBe('8080');
    expect(startRunning).not.toHaveBeenCalled();
    expect(finishRunning).not.toHaveBeenCalled();
    expect(log(managers, 'janus').some((e) => e.output === '8080')).toBe(false);
    expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([]);
  });

  it('resolves a cancelled ACP question without marking the tab running', async () => {
    const startRunning = vi.spyOn(managers.tab, 'startRunning');
    const finishRunning = vi.spyOn(managers.tab, 'finishRunning');
    const controller = new AbortController();
    const cancelled = command.run(
      'question ask "Stop?"', { label: 'janus', index: 0 }, managers, acpInvocation(controller.signal),
    );
    controller.abort();

    await expect(cancelled).resolves.toBe('Question cancelled.');
    expect(startRunning).not.toHaveBeenCalled();
    expect(finishRunning).not.toHaveBeenCalled();
  });

  it('appends usage text for a malformed command without registering a question or running', () => {
    command.run('question ask', { label: 'janus', index: 0 }, managers);

    expect(managers.questions.pendingFor('janus')).toBeUndefined();
    expect(managers.tab.isBusy('janus')).toBe(false);
    expect(log(managers, 'janus').some((e) => e.output.startsWith('Usage: question'))).toBe(true);
    expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([]);
  });

  it('delivers a command-line pick answer as a background reply on the issuing tab', async () => {
    const line = 'question pick "Which sections?" Intro Body Conclusion';
    managers.tab.tabs.push(makeTab('other', '#fff'));
    const dispatch = await managers.command.dispatchLineWithOutput('janus', line);

    expect(dispatch).toEqual({
      dispatched: true,
      output: '',
      result: { replyId: expect.any(String), kind: 'question' },
    });
    expect(managers.tab.isBusy('janus')).toBe(true);
    expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([]);

    const pending = managers.questions.pendingFor('janus')!;
    expect(managers.questions.answer('janus', pending.id, ['Body', 'Conclusion'])).toBe(true);

    const replyId = (dispatch.result as { replyId: string }).replyId;
    await vi.waitFor(() => expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([{
      id: replyId,
      output: '["Body","Conclusion"]',
      line,
    }]));
    expect(managers.tab.isBusy('janus')).toBe(false);
    expect(backgroundRepliesFor(managers.tab.byLabel('other')!)).toEqual([]);
  });

  it.each<[string | string[], string]>([
    ['something else', 'something else'],
    [[], '[]'],
  ])('writes a command-line answer %j as exact background reply text', async (answer, output) => {
    const line = 'question pick "Q" a b';
    const dispatch = await managers.command.dispatchLineWithOutput('janus', line);
    const pending = managers.questions.pendingFor('janus')!;
    expect(managers.questions.answer('janus', pending.id, answer)).toBe(true);

    const replyId = (dispatch.result as { replyId: string }).replyId;
    await vi.waitFor(() => expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([{
      id: replyId, output, line,
    }]));
  });

  it('echoes a typed batch once and its id-keyed JSON answer once beneath it', async () => {
    const line = 'question batch --id a --header A ask "First?" --id b --header B ask "Second?"';
    await managers.command.dispatchLineWithOutput('janus', line);

    const pending = managers.questions.pendingFor('janus')!;
    expect(pending.kind).toBe('batch');
    expect(managers.questions.answer('janus', pending.id, { a: 'one', b: 'two' })).toBe(true);

    await vi.waitFor(() => {
      const echoes = log(managers, 'janus').filter((entry) => entry.input === line && entry.background === undefined);
      expect(echoes).toHaveLength(1);
      expect(echoes[0].output).toBe('{"a":"one","b":"two"}');
    });
    expect(managers.tab.isBusy('janus')).toBe(false);
  });

  it('echoes Question cancelled. once when a typed batch is cancelled', async () => {
    const line = 'question batch --id a --header A ask "First?"';
    await managers.command.dispatchLineWithOutput('janus', line);

    const pending = managers.questions.pendingFor('janus')!;
    expect(managers.questions.answer('janus', pending.id, null)).toBe(true);

    await vi.waitFor(() => {
      const echoes = log(managers, 'janus').filter((entry) => entry.input === line && entry.background === undefined);
      expect(echoes).toHaveLength(1);
      expect(echoes[0].output).toBe('Question cancelled.');
    });
    expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([{
      id: expect.any(String), output: 'Question cancelled.', line,
    }]);
  });

  it('delivers a command-line batch answer as one id-keyed background reply', async () => {
    const line = 'question batch --id a --header A ask "First?" --id b --header B ask "Second?"';
    const dispatch = await managers.command.dispatchLineWithOutput('janus', line);

    expect(dispatch).toEqual({
      dispatched: true,
      output: '',
      result: { replyId: expect.any(String), kind: 'question' },
    });
    expect(managers.tab.isBusy('janus')).toBe(true);
    expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([]);

    const pending = managers.questions.pendingFor('janus')!;
    expect(managers.questions.answer('janus', pending.id, { a: 'one', b: 'two' })).toBe(true);

    const replyId = (dispatch.result as { replyId: string }).replyId;
    await vi.waitFor(() => expect(backgroundRepliesFor(managers.tab.byLabel('janus')!)).toEqual([{
      id: replyId,
      output: '{"a":"one","b":"two"}',
      line,
    }]));
    expect(managers.tab.isBusy('janus')).toBe(false);
  });
});
