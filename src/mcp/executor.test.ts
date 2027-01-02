import type { Managers } from '../managers.js';
import { deliverNotification } from '../notifications/deliver.js';
import { QUESTION_CANCELLED, Questions } from '../questions.js';
import type { Tab } from '../tab/types.js';
import { mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../bus.js';
import { createFarSideExecutor } from '../remote/serve/mcp-executor.js';
import { initMemoryDirectory } from '../memory/directory.js';
import { EDITOR_MAX_BYTES } from '../openers/editor.js';
import { FILE_CANCELLED } from './file/cancelled.js';
import { FILE_UNAUTHORIZED } from './file/executor.js';
import { createLocalExecutor } from './executor.js';
import { OpenFileManager } from '../open/file-manager.js';
import { EDIT_TOOL, OPEN_TOOL } from './file/tools.js';
import { HARNESS_TOOL } from '../harness/delegation/tool.js';
import { askCaller, endClarification } from '../harness/delegation/caller-question.js';
import { CHILD_EXITED_REASON } from '../harness/delegation/run/launch-outcome.js';
import { disposeLocalDelegation, localDelegationService } from '../harness/delegation/local/service.js';
import type { RunCaller, RunRecord } from '../harness/delegation/run/record.js';
import { RunService } from '../harness/delegation/run/service.js';
import { attachRunChild, settleRun } from '../harness/delegation/run/settlement.js';
import { QUESTION_ERROR } from './question-tool.js';
import { MEMORY_TOOL, QUESTION_TOOL, TOOLS, unknownToolError, type ToolExecutor } from './tools.js';
import { TTS_TOOL } from './tts-tool.js';
import { WEB_TOOL } from './web-tool.js';

vi.mock('../notifications/deliver.js', () => ({ deliverNotification: vi.fn() }));

function fixture(title?: string) {
  const tabs = [
    {
      label: 'build', ...(title && { title }), dotColor: '#fff', number: 1, view: 'harness',
      workspaceDir: projectDir,
      harness: { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' },
    },
  ] as unknown as Tab[];
  const questions = new Questions();
  const openEditorTab = vi.fn(() => 'editor');
  const managers = {
    tab: {
      tabs,
      byLabel: (label: string) => tabs.find((tab) => tab.label === label),
      cur: () => tabs[0],
      launchDir: projectDir,
      registerFile: (file: string) => `/open/${path.basename(file)}`,
      openEditorTab,
    },
    questions,
  } as unknown as Managers;
  managers.openFile = new OpenFileManager(managers);
  return { managers, questions, tabs, openEditorTab, execute: createLocalExecutor(managers) };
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
  [TTS_TOOL]: { action: 'text', text: 'Hello' },
  [OPEN_TOOL]: { path: 'notes.txt' },
  [EDIT_TOOL]: { path: 'notes.txt', line: 2 },
  [HARNESS_TOOL]: { action: 'list' },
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
      tab: 'build', kind: 'choose', question: 'Release?', options: choices, defaultOption: 'Stable',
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
      tab: 'build', kind: 'pick', question: 'Which sections?', options: choices,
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
      options: [{ label: 'Introduction' }, { label: 'Conclusion' }],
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
      questions: [
        { id: 'release', kind: 'choose', question: 'Release?', options: [{ label: 'Stable' }] },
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
      questions: [{ id: 'notes', kind: 'ask', question: 'Notes?' }],
    }, new AbortController().signal);
    expect(questions.answer('build', questions.pendingFor('build')!.id, null)).toBe(true);

    await expect(result).resolves.toEqual({ text: QUESTION_CANCELLED, isError: false });
  });

  it('keeps a delegated child on the human panel when audience is omitted', async () => {
    const { execute, questions } = fixture();

    const result = execute(
      QUESTION_TOOL,
      { tab: 'build', kind: 'ask', question: 'Which port?' },
      new AbortController().signal,
      { sourceId: 'build', incarnation: 'child-incarnation' },
    );
    const pending = questions.pendingFor('build');
    expect(pending?.question).toBe('Which port?');
    expect(questions.answer('build', pending!.id, '3000')).toBe(true);
    await expect(result).resolves.toEqual({ text: '3000', isError: false });
  });

  it('refuses a caller-routed question without a delegated identity', async () => {
    const { execute } = fixture();

    const result = await execute(
      QUESTION_TOOL,
      { tab: 'build', kind: 'ask', question: 'Which port?', audience: 'caller' },
      new AbortController().signal,
    );

    expect(result).toEqual({ text: QUESTION_ERROR.noCaller, isError: true });
  });

  it.each([{}, { audience: 'caller' }])('refuses a malformed batch with or without audience', (extra) => {
    const question = TOOLS.find((tool) => tool.name === QUESTION_TOOL);

    expect(question?.validate({ tab: 'build', questions: [{ id: '', kind: 'ask', question: '?' }], ...extra }))
      .toEqual({ error: QUESTION_ERROR.invalidBatch });
  });

  it('refuses an audience other than caller', () => {
    const question = TOOLS.find((tool) => tool.name === QUESTION_TOOL);

    expect(question?.validate({ tab: 'build', kind: 'ask', question: '?', audience: 'root' }))
      .toEqual({ error: QUESTION_ERROR.invalidAudience });
  });

  describe('caller-routed questions', () => {
    function callerTabs() {
      const runtime = (incarnation: string) => ({ incarnation, busy: false, context: [], queue: [] });
      const tabs = [
        { label: 'root', harness: { name: 'claude', ptyId: 'pty-root', status: 'running' }, runtime: runtime('root-inc') },
        { label: 'child-a', harness: { name: 'codex', ptyId: 'pty-a', status: 'running' }, runtime: runtime('a-inc') },
      ] as unknown as Tab[];
      const input = vi.fn();
      const terminals: Record<string, string | undefined> = { root: 'pty-root', 'child-a': 'pty-a' };
      const questions = new Questions();
      const managers = {
        tab: { tabs, byLabel: (label: string) => tabs.find((tab) => tab.label === label), isBusy: () => false },
        pty: { input, terminalIdFor: (label: string) => terminals[label], isRunningFor: () => true },
        questions,
        harness: { latestScreenText: () => ({ text: '❯ ', capturedAt: Date.now(), settled: true }) },
      } as unknown as Managers;
      return { managers, input, questions };
    }

    function serviceWithRuns() {
      const service = new RunService({ capabilities: { isKnownModel: () => true } });
      const launch = (caller: RunCaller): RunRecord => {
        const outcome = service.launch(caller, { harness: 'claude', command: 'work' });
        if (!('receipt' in outcome)) throw new Error('launch refused');
        return service.get(outcome.receipt.runId)!;
      };
      const now = new Date().toISOString();
      const root = launch({ label: 'root', incarnation: 'root-inc' });
      attachRunChild(root, { label: 'child-a', processId: 'pty-a', incarnation: 'a-inc' }, now);
      const nested = launch({ label: 'child-a', incarnation: 'a-inc' });
      attachRunChild(nested, { label: 'child-b', processId: 'pty-b', incarnation: 'b-inc' }, now);
      return { service, root, nested };
    }

    async function flush(): Promise<void> {
      for (let index = 0; index < 5; index += 1) await Promise.resolve();
    }

    it('delivers a structured prompt to the immediate caller and opens no panel', async () => {
      const { managers, input, questions } = callerTabs();
      const { service } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const controller = new AbortController();
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'ask', question: 'Which port?' },
          controller.signal,
        );
        await flush();

        const prompt = input.mock.calls[0]?.[1] as string;
        expect(input).toHaveBeenCalledWith('pty-root', expect.stringMatching(/Delegated question question-\d+ from child-a/));
        expect(prompt).toContain('Which port?');
        expect(prompt).toContain('"kind":"ask"');
        expect(questions.pendingFor('child-a')).toBeUndefined();

        vi.advanceTimersByTime(50);
        expect(input).toHaveBeenCalledWith('pty-root', '\r');
        controller.abort();
        await expect(pending).resolves.toEqual({ answer: QUESTION_CANCELLED });
      } finally {
        vi.useRealTimers();
      }
    });

    it('reaches a nested child its own direct caller instead of the root', async () => {
      const { managers, input } = callerTabs();
      const { service } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const controller = new AbortController();
        const pending = askCaller(
          managers,
          service,
          { label: 'child-b', incarnation: 'b-inc' },
          { tab: 'child-b', kind: 'approve', question: 'Deploy?', options: ['Staging', 'Production'] },
          controller.signal,
        );
        await flush();

        expect(input).toHaveBeenCalledWith('pty-a', expect.stringContaining('from child-b'));
        expect(input).not.toHaveBeenCalledWith('pty-root', expect.anything());
        controller.abort();
        await expect(pending).resolves.toEqual({ answer: QUESTION_CANCELLED });
      } finally {
        vi.useRealTimers();
      }
    });

    it('returns the answer to the waiting child and clears the pending entry', async () => {
      const { managers, input } = callerTabs();
      const { service, root } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'ask', question: 'Which port?' },
          new AbortController().signal,
        );
        await flush();
        const questionId = root.pendingClarification!.questionId;

        endClarification(root, questionId, '3000');

        await expect(pending).resolves.toEqual({ answer: '3000' });
        expect(root.pendingClarification).toBeUndefined();
        expect(input.mock.calls[0]?.[0]).toBe('pty-root');
      } finally {
        vi.useRealTimers();
      }
    });

    it('refuses to deliver when the recorded caller tab is gone', async () => {
      const { managers } = callerTabs();
      const { service } = serviceWithRuns();
      managers.tab.tabs.shift();

      const outcome = await askCaller(
        managers,
        service,
        { label: 'child-a', incarnation: 'a-inc' },
        { tab: 'child-a', kind: 'ask', question: 'Which port?' },
        new AbortController().signal,
      );

      expect(outcome).toEqual({ error: 'The delegated caller is not reachable.' });
    });

    it('settles the matching answer and returns it to the waiting child', async () => {
      const { managers } = callerTabs();
      const { service, root } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'ask', question: 'Which port?' },
          new AbortController().signal,
        );
        await flush();
        const questionId = root.pendingClarification!.questionId;

        expect(service.answer(root.runId, { label: 'root', incarnation: 'root-inc' }, questionId, '3000'))
          .toHaveProperty('record');

        await expect(pending).resolves.toEqual({ answer: '3000' });
        expect(root.pendingClarification).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('refuses an answer for the wrong question id and keeps the question pending', async () => {
      const { managers } = callerTabs();
      const { service, root } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const controller = new AbortController();
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'ask', question: 'Which port?' },
          controller.signal,
        );
        await flush();
        const questionId = root.pendingClarification!.questionId;

        expect(service.answer(root.runId, { label: 'root', incarnation: 'root-inc' }, 'question-999', '3000'))
          .toMatchObject({ refusal: { error: 'invalid_state' } });
        expect(root.pendingClarification?.questionId).toBe(questionId);

        controller.abort();
        await expect(pending).resolves.toEqual({ answer: QUESTION_CANCELLED });
      } finally {
        vi.useRealTimers();
      }
    });

    it('refuses a second answer for the same question', async () => {
      const { managers } = callerTabs();
      const { service, root } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'ask', question: 'Which port?' },
          new AbortController().signal,
        );
        await flush();
        const questionId = root.pendingClarification!.questionId;
        const owner = { label: 'root', incarnation: 'root-inc' };

        expect(service.answer(root.runId, owner, questionId, '3000')).toHaveProperty('record');
        expect(service.answer(root.runId, owner, questionId, '4000'))
          .toMatchObject({ refusal: { error: 'invalid_state' } });

        await expect(pending).resolves.toEqual({ answer: '3000' });
      } finally {
        vi.useRealTimers();
      }
    });

    it('refuses an invalid answer for the question kind and keeps it pending', async () => {
      const { managers } = callerTabs();
      const { service, root } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'approve', question: 'Deploy?', options: ['Staging'] },
          new AbortController().signal,
        );
        await flush();
        const questionId = root.pendingClarification!.questionId;
        const owner = { label: 'root', incarnation: 'root-inc' };

        expect(service.answer(root.runId, owner, questionId, 'Production'))
          .toMatchObject({ refusal: { error: 'invalid_state' } });
        expect(root.pendingClarification?.questionId).toBe(questionId);

        expect(service.answer(root.runId, owner, questionId, 'Staging')).toHaveProperty('record');
        await expect(pending).resolves.toEqual({ answer: 'Staging' });
      } finally {
        vi.useRealTimers();
      }
    });

    it('clears the pending entry when the waiting call aborts and refuses a later answer', async () => {
      const { managers } = callerTabs();
      const { service, root } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const controller = new AbortController();
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'ask', question: 'Which port?' },
          controller.signal,
        );
        await flush();
        const questionId = root.pendingClarification!.questionId;

        controller.abort();
        await expect(pending).resolves.toEqual({ answer: QUESTION_CANCELLED });
        expect(root.pendingClarification).toBeUndefined();
        expect(service.answer(root.runId, { label: 'root', incarnation: 'root-inc' }, questionId, 'late'))
          .toMatchObject({ refusal: { error: 'invalid_state' } });
      } finally {
        vi.useRealTimers();
      }
    });

    it('releases the pending entry when the child exits', async () => {
      const { managers } = callerTabs();
      const { service, root } = serviceWithRuns();
      vi.useFakeTimers();
      try {
        const pending = askCaller(
          managers,
          service,
          { label: 'child-a', incarnation: 'a-inc' },
          { tab: 'child-a', kind: 'ask', question: 'Which port?' },
          new AbortController().signal,
        );
        await flush();
        const questionId = root.pendingClarification!.questionId;

        settleRun(root, { status: 'failed', reason: CHILD_EXITED_REASON, now: new Date().toISOString() });

        await expect(pending).resolves.toEqual({ answer: QUESTION_CANCELLED });
        expect(root.pendingClarification).toBeUndefined();
        expect(service.answer(root.runId, { label: 'root', incarnation: 'root-inc' }, questionId, 'late'))
          .toMatchObject({ refusal: { error: 'invalid_state' } });
      } finally {
        vi.useRealTimers();
      }
    });

    it('reports no delegated child when the asking incarnation owns no run', async () => {
      const { managers } = callerTabs();
      const { service } = serviceWithRuns();

      const outcome = await askCaller(
        managers,
        service,
        { label: 'unknown', incarnation: 'unknown-inc' },
        { tab: 'unknown', kind: 'ask', question: 'Which port?' },
        new AbortController().signal,
      );

      expect(outcome).toEqual({ error: 'audience caller needs a delegated child tab.' });
    });

    it('reports the run ended when the question arrives after settlement', async () => {
      const { managers } = callerTabs();
      const { service, root } = serviceWithRuns();
      settleRun(root, { status: 'cancelled', reason: 'Caller cancelled.', now: new Date().toISOString() });

      const outcome = await askCaller(
        managers,
        service,
        { label: 'child-a', incarnation: 'a-inc' },
        { tab: 'child-a', kind: 'ask', question: 'Which port?' },
        new AbortController().signal,
      );

      expect(outcome).toEqual({ error: 'The delegated run has ended.' });
    });

    describe('through the local executor', () => {
      const childIdentity = { sourceId: 'child-a', incarnation: 'a-inc' };
      const callerQuestion = { tab: 'nowhere', kind: 'ask', question: 'Which port?', audience: 'caller' };

      function executorWithRun() {
        const { managers, input, questions } = callerTabs();
        Object.assign(managers.tab, { cwdOf: () => projectDir });
        Object.assign(managers.harness, { openDelegated: vi.fn() });
        const service = localDelegationService(managers);
        const outcome = service.launch({ label: 'root', incarnation: 'root-inc' }, { harness: 'claude', command: 'work' });
        if (!('receipt' in outcome)) throw new Error('launch refused');
        const record = service.get(outcome.receipt.runId)!;
        attachRunChild(record, { label: 'child-a', processId: 'pty-a', incarnation: 'a-inc' }, new Date().toISOString());
        return { managers, input, questions, record, execute: createLocalExecutor(managers) };
      }

      function typedQuestions(input: ReturnType<typeof vi.fn>): string[] {
        return input.mock.calls
          .map((call) => call[1] as string)
          .filter((text) => text.startsWith('\u{1B}[200~Delegated question'));
      }

      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('routes by identity past an unknown tab and returns the formatted answer', async () => {
        const { managers, input, questions, record, execute } = executorWithRun();
        const emit = vi.spyOn(messageBus, 'emit');
        try {
          const result = execute(QUESTION_TOOL, callerQuestion, new AbortController().signal, childIdentity);
          await vi.advanceTimersByTimeAsync(1000);

          const questionId = record.pendingClarification?.questionId;
          expect(questionId).toBeDefined();
          expect(typedQuestions(input)).toEqual([expect.stringContaining('Which port?')]);
          expect(input).toHaveBeenCalledWith('pty-root', expect.stringContaining(`Delegated question ${questionId}`));
          expect(questions.pendingFor('nowhere')).toBeUndefined();
          expect(questions.pendingFor('child-a')).toBeUndefined();
          expect(questions.pendingFor('root')).toBeUndefined();
          expect(managers.tab.byLabel('child-a')?.harness?.mcpUsed).toBe(true);
          expect(managers.tab.byLabel('root')?.harness?.mcpUsed).toBeUndefined();
          expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });

          const answered = await execute(
            HARNESS_TOOL,
            { action: 'answer', runId: record.runId, questionId, answer: '3000' },
            new AbortController().signal,
            { sourceId: 'root', incarnation: 'root-inc' },
          );

          expect(answered.isError).toBe(false);
          await expect(result).resolves.toEqual({ text: '3000', isError: false });
          expect(record.pendingClarification).toBeUndefined();
        } finally {
          emit.mockRestore();
          disposeLocalDelegation(managers);
        }
      });

      it('returns the ended-run error when the run settles before the question', async () => {
        const { managers, input, questions, record, execute } = executorWithRun();
        try {
          settleRun(record, { status: 'cancelled', reason: 'Caller cancelled.', now: new Date().toISOString() });

          const result = await execute(QUESTION_TOOL, callerQuestion, new AbortController().signal, childIdentity);
          await vi.advanceTimersByTimeAsync(1000);

          expect(result).toEqual({ text: 'The delegated run has ended.', isError: true });
          expect(typedQuestions(input)).toEqual([]);
          expect(questions.pendingFor('child-a')).toBeUndefined();
          expect(record.pendingClarification).toBeUndefined();
        } finally {
          disposeLocalDelegation(managers);
        }
      });
    });
  });

  const identity = { sourceId: 'build' };

  it('refuses a file tool called without a verified scoped identity', async () => {
    const { execute, openEditorTab } = fixture();

    const result = await execute(OPEN_TOOL, { path: 'notes.txt' }, new AbortController().signal);

    expect(result).toEqual({ text: FILE_UNAUTHORIZED, isError: true });
    expect(openEditorTab).not.toHaveBeenCalled();
  });

  it('stops an already-aborted file call before a tab opens', async () => {
    const controller = new AbortController();
    controller.abort();
    const { execute, openEditorTab } = fixture();

    const result = await execute(OPEN_TOOL, { path: 'notes.txt' }, controller.signal, identity);

    expect(result).toEqual({ text: FILE_CANCELLED, isError: true });
    expect(openEditorTab).not.toHaveBeenCalled();
  });

  it('opens an authorized file for the verified launch with the exact confirmation', async () => {
    const file = path.join(projectDir, 'notes.txt');
    writeFileSync(file, 'hello');
    const { execute, openEditorTab } = fixture();

    const result = await execute(OPEN_TOOL, { path: 'notes.txt' }, new AbortController().signal, identity);

    expect(result).toEqual({ text: 'Opened notes.txt in Janissary.', isError: false });
    expect(openEditorTab).toHaveBeenCalledWith(expect.objectContaining({
      name: 'notes.txt', path: file, url: '/open/notes.txt',
      authorizedRoot: projectDir, sourceId: 'build', localRoot: projectDir,
    }));
  });

  it('carries the harness root and launch identity into a new-file editor for a missing nested edit target', async () => {
    const { execute, openEditorTab } = fixture();

    const result = await execute(EDIT_TOOL, { path: 'nested/new.txt' }, new AbortController().signal, identity);

    expect(result).toEqual({ text: 'Opened new.txt in Janissary.', isError: false });
    expect(openEditorTab).toHaveBeenCalledWith(expect.objectContaining({
      name: 'new.txt', path: path.join(projectDir, 'nested', 'new.txt'), newFile: true,
      authorizedRoot: projectDir, sourceId: 'build', localRoot: projectDir,
    }));
  });

  it('refuses an open on a missing authorized target without opening a tab', async () => {
    const { execute, openEditorTab } = fixture();

    const result = await execute(OPEN_TOOL, { path: 'nested/new.txt' }, new AbortController().signal, identity);

    expect(result.isError).toBe(true);
    expect(result.text).toContain('no such file');
    expect(openEditorTab).not.toHaveBeenCalled();
  });

  it('forwards the 1-based edit line to the editor tab', async () => {
    writeFileSync(path.join(projectDir, 'notes.txt'), 'hello');
    const { execute, openEditorTab } = fixture();

    const result = await execute(EDIT_TOOL, { path: 'notes.txt', line: 2 }, new AbortController().signal, identity);

    expect(result).toEqual({ text: 'Opened notes.txt in Janissary.', isError: false });
    expect(openEditorTab).toHaveBeenCalledWith(expect.objectContaining({ line: 2 }));
  });

  it('returns the resolver reason for a refused target without opening a tab', async () => {
    const { execute, openEditorTab } = fixture();

    const result = await execute(
      OPEN_TOOL,
      { path: path.join(projectDir, '..', 'outside.txt') },
      new AbortController().signal,
      identity,
    );

    expect(result).toEqual({ text: 'Outside the workspace', isError: true });
    expect(openEditorTab).not.toHaveBeenCalled();
  });

  it('returns the editor size refusal for an oversized target without opening a tab', async () => {
    const file = path.join(projectDir, 'big.txt');
    writeFileSync(file, '');
    truncateSync(file, EDITOR_MAX_BYTES + 1);
    const { execute, openEditorTab } = fixture();

    const result = await execute(OPEN_TOOL, { path: 'big.txt' }, new AbortController().signal, identity);

    expect(result.isError).toBe(true);
    expect(result.text).toContain('limit 16 MB');
    expect(openEditorTab).not.toHaveBeenCalled();
  });

  it('keeps an opened tab when the call is cancelled after creation', async () => {
    writeFileSync(path.join(projectDir, 'notes.txt'), 'hello');
    const { execute, openEditorTab } = fixture();
    const controller = new AbortController();
    openEditorTab.mockImplementation(() => { controller.abort(); return 'editor'; });

    const result = await execute(OPEN_TOOL, { path: 'notes.txt' }, controller.signal, identity);

    expect(result).toEqual({ text: 'Opened notes.txt in Janissary.', isError: false });
    expect(openEditorTab).toHaveBeenCalledOnce();
  });

  it('dispatches both file tools through the far-side relay with the launch identity', async () => {
    const relay = vi.fn<ToolExecutor>(async (name) => ({ text: `relayed ${name}`, isError: false }));
    const farSide = createFarSideExecutor(relay, {}, '/remote/workspace');
    const signal = new AbortController().signal;

    await expect(farSide(OPEN_TOOL, { path: 'notes.md' }, signal, identity))
      .resolves.toEqual({ text: 'relayed open', isError: false });
    await expect(farSide(EDIT_TOOL, { path: 'notes.md', line: 2 }, signal, identity))
      .resolves.toEqual({ text: 'relayed edit', isError: false });
    expect(relay.mock.calls.map((call) => [call[0], call[3]])).toEqual([
      [OPEN_TOOL, identity], [EDIT_TOOL, identity],
    ]);
  });
});
