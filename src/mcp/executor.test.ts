import type { Managers } from '../managers.js';
import { deliverNotification } from '../notifications/deliver.js';
import { QUESTION_CANCELLED, Questions } from '../questions.js';
import type { Tab } from '../tab/types.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../bus.js';
import { initMemoryDirectory } from '../memory/directory.js';
import { createLocalExecutor } from './executor.js';
import { MEMORY_TOOL, QUESTION_TOOL, TOOLS, unknownToolError } from './tools.js';
import { WEB_TOOL } from './web-tool.js';

vi.mock('../notifications/deliver.js', () => ({ deliverNotification: vi.fn() }));

function fixture(title?: string) {
  const tabs = [
    {
      label: 'build', ...(title && { title }), dotColor: '#fff', number: 1, view: 'harness',
      harness: { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' },
    },
  ] as unknown as Tab[];
  const questions = new Questions();
  const managers = {
    tab: {
      tabs,
      byLabel: (label: string) => tabs.find((tab) => tab.label === label),
      cur: () => tabs[0],
    },
    questions,
  } as unknown as Managers;
  return { managers, questions, tabs, execute: createLocalExecutor(managers) };
}

let projectDir = '';

beforeEach(() => {
  vi.mocked(deliverNotification).mockClear();
  projectDir = mkdtempSync(path.join(tmpdir(), 'executor-memory-'));
  initMemoryDirectory(projectDir);
});

afterEach(() => {
  rmSync(projectDir, { recursive: true, force: true });
});

const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';

const VALID_ARGS: Record<string, Record<string, unknown>> = {
  [QUESTION_TOOL]: { tab: 'build', kind: 'ask', question: 'Which port?' },
  [MEMORY_TOOL]: { memory: STORE, action: 'search', query: 'handler' },
  [WEB_TOOL]: { action: 'search', query: 'IANA example domains' },
};

describe('createLocalExecutor', () => {
  it.each(TOOLS.map((tool) => tool.name))('has an executor handler for the registered tool %s', async (name) => {
    const { execute } = fixture();
    const args = VALID_ARGS[name];
    expect(args, `add valid arguments for ${name} to VALID_ARGS`).toBeDefined();
    const tool = TOOLS.find((candidate) => candidate.name === name);
    expect(tool?.validate(args!)).not.toHaveProperty('error');
    const aborted = new AbortController();
    aborted.abort();

    const result = await execute(name, args!, aborted.signal);

    expect(result.text).not.toBe(unknownToolError(name));
  });

  it('runs a memory record call and leaves the harness MCP flag unset and the panel state untouched', async () => {
    const { execute, tabs } = fixture();
    const emit = vi.spyOn(messageBus, 'emit');

    const result = await execute(
      MEMORY_TOOL,
      { memory: STORE, action: 'record', content: 'The handler validates first.' },
      new AbortController().signal,
    );

    expect(result).toEqual({ text: '{"id":1}', isError: false });
    expect(tabs[0]?.harness?.mcpUsed).toBeUndefined();
    expect(emit).not.toHaveBeenCalledWith('state', expect.anything());
    expect(emit).toHaveBeenCalledWith('memory', { type: 'store-ready', memory: STORE });
    emit.mockRestore();
  });

  it('registers a valid ask on the resolved tab and returns the answer', async () => {
    const { execute, questions } = fixture();

    const result = execute('question', { tab: 'build', kind: 'ask', question: 'Which port?' }, new AbortController().signal);
    const pending = questions.pendingFor('build');
    expect(pending).toMatchObject({ tab: 'build', kind: 'ask', question: 'Which port?' });
    expect(questions.answer('build', pending!.id, '3000')).toBe(true);
    await expect(result).resolves.toEqual({ text: '3000', isError: false });
  });

  it('registers a valid approve on the resolved tab and returns the chosen option', async () => {
    const { execute, questions } = fixture();

    const result = execute('question', {
      tab: 'build', kind: 'approve', question: 'Deploy?', options: ['Staging', 'Production'],
    }, new AbortController().signal);
    const pending = questions.pendingFor('build');
    expect(pending).toMatchObject({ tab: 'build', kind: 'approve', options: ['Staging', 'Production'] });
    expect(questions.answer('build', pending!.id, 'Production')).toBe(true);
    await expect(result).resolves.toEqual({ text: 'Production', isError: false });
  });

  it('registers a choose with choices and defaultOption reaching the question manager', async () => {
    const { execute, questions } = fixture();
    const choices = [
      { label: 'Stable', description: 'Stable release' },
      { label: 'Beta' },
    ];

    const result = execute('question', {
      tab: 'build', kind: 'choose', question: 'Release?', choices, defaultOption: 'Stable',
    }, new AbortController().signal);
    const pending = questions.pendingFor('build');
    expect(pending).toMatchObject({
      tab: 'build', kind: 'choose', question: 'Release?', choices, defaultOption: 'Stable',
    });
    expect(questions.answer('build', pending!.id, 'Stable')).toBe(true);
    await expect(result).resolves.toEqual({ text: 'Stable', isError: false });
  });

  it('registers a pick with choices, defaultOptions, and max reaching the question manager', async () => {
    const { execute, questions } = fixture();
    const choices = [{ label: 'Introduction' }, { label: 'Conclusion' }];

    const result = execute('question', {
      tab: 'build', kind: 'pick', question: 'Which sections?', choices,
      defaultOptions: ['Introduction'], max: 2,
    }, new AbortController().signal);
    const pending = questions.pendingFor('build');
    expect(pending).toMatchObject({
      tab: 'build', kind: 'pick', question: 'Which sections?', choices,
      defaultOptions: ['Introduction'], max: 2,
    });
    expect(questions.answer('build', pending!.id, ['Introduction', 'Conclusion'])).toBe(true);
    await expect(result).resolves.toEqual({ text: '["Introduction","Conclusion"]', isError: false });
  });

  it.each([
    { label: 'list', answer: ['Introduction', 'Conclusion'], text: '["Introduction","Conclusion"]' },
    { label: 'string', answer: 'Introduction', text: 'Introduction' },
  ])('serializes a resolved $label answer through the pick executor result', async ({ answer, text }) => {
    const { execute, questions } = fixture();
    vi.spyOn(questions, 'register').mockResolvedValue(answer);

    const result = await execute('question', {
      tab: 'build', kind: 'pick', question: 'Which sections?',
      choices: [{ label: 'Introduction' }, { label: 'Conclusion' }],
    }, new AbortController().signal);

    expect(result).toEqual({ text, isError: false });
  });

  it('serializes a list answer as compact JSON text in the MCP result', async () => {
    const { execute, questions } = fixture();
    vi.spyOn(questions, 'register').mockResolvedValue(['Introduction', 'Conclusion']);

    const result = await execute('question', {
      tab: 'build', kind: 'ask', question: 'Sections?',
    }, new AbortController().signal);

    expect(result).toEqual({ text: '["Introduction","Conclusion"]', isError: false });
  });

  it('returns Question cancelled. when the user cancels in the panel', async () => {
    const { execute, questions } = fixture();

    const result = execute('question', { tab: 'build', kind: 'ask', question: 'Which port?' }, new AbortController().signal);
    questions.answer('build', questions.pendingFor('build')!.id, null);
    await expect(result).resolves.toEqual({ text: 'Question cancelled.', isError: false });
    expect(deliverNotification).not.toHaveBeenCalled();
  });

  it('resolves an alias to the tab and registers against its label', async () => {
    const { execute, questions } = fixture('builder');

    const result = execute('question', { tab: 'BUILDER', kind: 'ask', question: 'Which port?' }, new AbortController().signal);
    expect(questions.pendingFor('build')?.question).toBe('Which port?');
    questions.answer('build', questions.pendingFor('build')!.id, '3000');
    await expect(result).resolves.toEqual({ text: '3000', isError: false });
  });

  it('does not pass a restored harness question to a replacement tab using its rebuilt label', async () => {
    const { managers, questions, tabs } = fixture();
    const original = tabs[0]!;
    const execute = createLocalExecutor(managers, { originalLabel: 'restored', label: original.label, harness: original.harness });
    tabs[0] = { ...original, harness: { ...original.harness! } };

    const result = await execute('question', { tab: 'restored', kind: 'ask', question: 'Which port?' }, new AbortController().signal);

    expect(result).toEqual({ text: 'No tab named "restored".', isError: true });
    expect(questions.pendingFor('build')).toBeUndefined();
  });

  it('marks the harness view as using MCP and emits a dirty state before registering', async () => {
    const { execute, tabs } = fixture();
    const emit = vi.spyOn(messageBus, 'emit');

    const result = execute('question', { tab: 'build', kind: 'ask', question: 'Which port?' }, new AbortController().signal);

    expect(tabs[0]?.harness?.mcpUsed).toBe(true);
    expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });
    emit.mockRestore();
    void result;
  });

  it.each(['unregistered', 'constructor', 'toString', '__proto__'])(
    'returns the unknown-tool error for %s without touching a tab or registering a question',
    async (name) => {
      const { execute, questions, tabs } = fixture();
      const register = vi.spyOn(questions, 'register');
      const emit = vi.spyOn(messageBus, 'emit');

      const result = await execute(name, { tab: 'build', kind: 'ask', question: 'Which port?' }, new AbortController().signal);

      expect(result).toEqual({ text: `Unknown MCP tool "${name}".`, isError: true });
      expect(register).not.toHaveBeenCalled();
      expect(questions.pendingFor('build')).toBeUndefined();
      expect(tabs[0]?.harness?.mcpUsed).toBeUndefined();
      expect(emit).not.toHaveBeenCalled();
      emit.mockRestore();
    },
  );

  it('returns an exact no-tab error without registering or notifying', async () => {
    const { execute, questions } = fixture();
    const register = vi.spyOn(questions, 'register');

    const result = await execute('question', { tab: 'x', kind: 'ask', question: '?' }, new AbortController().signal);

    expect(result).toEqual({ text: 'No tab named "x".', isError: true });
    expect(register).not.toHaveBeenCalled();
    expect(deliverNotification).not.toHaveBeenCalled();
  });

  it('withdraws an aborted question, shows the next queued question, and records one notification', async () => {
    const { execute, questions } = fixture();
    const controller = new AbortController();
    const first = execute('question', { tab: 'build', kind: 'ask', question: 'First?' }, controller.signal);
    const second = execute('question', { tab: 'build', kind: 'ask', question: 'Second?' }, new AbortController().signal);
    expect(questions.pendingFor('build')?.question).toBe('First?');

    controller.abort();

    await expect(first).resolves.toEqual({ text: QUESTION_CANCELLED, isError: false });
    expect(questions.pendingFor('build')?.question).toBe('Second?');
    expect(deliverNotification).toHaveBeenCalledTimes(1);
    expect(vi.mocked(deliverNotification).mock.calls[0]?.[1]).toMatchObject({
      event: 'question-withdrawn',
      tabLabel: 'build',
      message: 'Question from build withdrawn',
    });
    void second;
  });

  it.each([
    { action: 'answered', answer: '3000', text: '3000' },
    { action: 'cancelled in the panel', answer: null, text: QUESTION_CANCELLED },
  ])('keeps the result when the signal aborts immediately after the question was $action', async ({ answer, text }) => {
    const { execute, questions } = fixture();
    const controller = new AbortController();

    const result = execute('question', { tab: 'build', kind: 'ask', question: 'Which port?' }, controller.signal);
    expect(questions.answer('build', questions.pendingFor('build')!.id, answer)).toBe(true);
    controller.abort();

    await expect(result).resolves.toEqual({ text, isError: false });
    expect(deliverNotification).not.toHaveBeenCalled();
  });

  it('registers a batch on the resolved tab and returns compact JSON object text', async () => {
    const { execute, questions } = fixture();

    const result = execute('question', {
      tab: 'build',
      kind: 'batch',
      questions: [
        { id: 'release', kind: 'choose', question: 'Release?', choices: [{ label: 'Stable' }] },
        { id: 'notes', kind: 'ask', question: 'Notes?' },
      ],
    }, new AbortController().signal);
    const pending = questions.pendingFor('build');
    expect(pending).toMatchObject({ tab: 'build', kind: 'batch' });
    expect(questions.answer('build', pending!.id, { release: 'Stable', notes: 'ship it' })).toBe(true);

    await expect(result).resolves.toEqual({ text: '{"release":"Stable","notes":"ship it"}', isError: false });
  });

  it('returns Question cancelled. when a batch is cancelled in the panel', async () => {
    const { execute, questions } = fixture();

    const result = execute('question', {
      tab: 'build',
      kind: 'batch',
      questions: [{ id: 'notes', kind: 'ask', question: 'Notes?' }],
    }, new AbortController().signal);
    expect(questions.answer('build', questions.pendingFor('build')!.id, null)).toBe(true);

    await expect(result).resolves.toEqual({ text: QUESTION_CANCELLED, isError: false });
  });
});
