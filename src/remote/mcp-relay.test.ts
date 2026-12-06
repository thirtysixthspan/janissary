import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Managers } from '../managers.js';
import { FILE_UNAUTHORIZED } from '../mcp/file-executor.js';
import { EDIT_TOOL, OPEN_TOOL } from '../mcp/file-tools.js';
import { initMemoryDirectory } from '../memory/directory.js';
import { deliverNotification } from '../notifications/deliver.js';
import { QUESTION_CANCELLED, Questions } from '../questions.js';
import type { Tab } from '../tab/types.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RemoteChannel } from './channel/index.js';
import type { ChannelTransport } from './channel/types.js';
import { createMcpRelay } from './mcp-relay.js';

vi.mock('../notifications/deliver.js', () => ({ deliverNotification: vi.fn() }));

function fixture() {
  const tabs = [
    { label: 'asker', harness: { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' } },
    { label: 'survivor' },
  ] as unknown as Tab[];
  const changes = vi.fn();
  const questions = new Questions(changes);
  const register = vi.spyOn(questions, 'register');
  const managers = {
    tab: { tabs, byLabel: (label: string) => tabs.find((tab) => tab.label === label), cur: () => tabs[0] },
    questions,
  } as unknown as Managers;
  const send = vi.fn();
  const relay = createMcpRelay(managers, send);
  const transport: ChannelTransport = { id: 'pty-1', write: vi.fn(), kill: vi.fn() };
  const channel = new RemoteChannel(transport, {
    onTerminalData: vi.fn(),
    onAttached: vi.fn(),
    onFrame: vi.fn(),
    onError: vi.fn(),
    onClose: vi.fn(),
    onFinalClose: () => relay.clear(),
  });
  const call = (id: string, question = 'Which port?', tab = 'asker') => relay.handle({
    type: 'mcp-call', call: id, tool: 'question',
    args: JSON.stringify({ tab, kind: 'ask', question }),
  });
  const answer = (text: string) => questions.answer('asker', questions.pendingFor('asker')!.id, text);
  return { managers, questions, changes, register, send, relay, call, answer, channel };
}

function fileFixture() {
  const projectDir = mkdtempSync(path.join(tmpdir(), 'relay-file-'));
  const { managers, relay, send } = fixture();
  writeFileSync(path.join(projectDir, 'notes.md'), 'hello');
  (managers.tab.tabs[0] as Tab).workspaceDir = projectDir;
  const openResolved = vi.fn(() => ({ label: 'notes.md' }));
  Object.assign(managers, { openFile: { openResolved } });
  return { projectDir, relay, send, openResolved };
}

const fileCall = (
  call: string, tool: string, args: Record<string, unknown>, sourceId = 'pty-1', fileTool = true,
) => ({
  type: 'mcp-call' as const, call, tool, args: JSON.stringify(args),
  ...(sourceId !== undefined && { sourceId }),
  ...(fileTool && { fileTool: true as const }),
});

beforeEach(() => { vi.mocked(deliverNotification).mockClear(); });

describe('createMcpRelay', () => {
  it('attaches a re-sent call to the in-flight question instead of registering a second', () => {
    const { call, register, questions } = fixture();

    call('call-1');
    call('call-1');

    expect(register).toHaveBeenCalledTimes(1);
    expect(questions.pendingFor('asker')?.question).toBe('Which port?');
  });

  it('answers a re-sent settled call from the stored result without registering again', async () => {
    const { call, register, answer, send } = fixture();
    call('call-1');
    expect(answer('3000')).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith({
      type: 'mcp-result', call: 'call-1', text: '3000', isError: false,
    }));
    send.mockClear();

    call('call-1');

    expect(register).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: '3000', isError: false,
    });
  });

  it('releases an acknowledged result without cancelling a still-pending question', async () => {
    const { call, answer, relay, register, questions, send } = fixture();
    call('done');
    expect(answer('Original answer')).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
    call('pending', 'Still waiting?');
    const active = questions.pendingFor('asker');

    relay.cancel({ type: 'mcp-cancel', call: 'pending', received: true });
    relay.cancel({ type: 'mcp-cancel', call: 'done', received: true });
    send.mockClear();
    call('done', 'New question?');

    expect(questions.pendingFor('asker')).toEqual(active);
    expect(register).toHaveBeenCalledTimes(3);
    expect(send).not.toHaveBeenCalled();
    expect(answer('Finally')).toBe(true);
    expect(questions.pendingFor('asker')?.question).toBe('New question?');
  });

  it('retains a long-running answer over repeated replay snapshots and retires an omitted result', async () => {
    vi.useFakeTimers();
    const { call, answer, relay, register, questions, send, channel } = fixture();
    try {
      call('abandoned', 'First?');
      expect(answer('Old answer')).toBe(true);
      await vi.advanceTimersByTimeAsync(0);
      call('kept', 'Long-running question?');
      await vi.advanceTimersByTimeAsync(120_000);
      expect(answer('Retained answer')).toBe(true);
      await vi.advanceTimersByTimeAsync(0);
      call('active', 'Unanswered?');
      send.mockClear();

      for (let reconnects = 0; reconnects < 2; reconnects++) {
        await vi.advanceTimersByTimeAsync(59_999);
        relay.reconcile(['kept']);
        call('kept');
      }

      expect(register).toHaveBeenCalledTimes(3);
      expect(questions.pendingFor('asker')?.question).toBe('Unanswered?');
      expect(send.mock.calls).toEqual(Array.from({ length: 2 }, () => [{
        type: 'mcp-result', call: 'kept', text: 'Retained answer', isError: false,
      }]));

      send.mockClear();
      call('abandoned', 'Fresh question?');
      expect(register).toHaveBeenCalledTimes(4);
      expect(send).not.toHaveBeenCalled();
    } finally {
      channel.close();
      vi.useRealTimers();
    }
  });

  it('clears a completed replay result on final channel close', async () => {
    const { call, answer, send, channel, questions } = fixture();
    call('call-1');
    expect(answer('Original answer')).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());

    channel.close();
    send.mockClear();
    call('call-1', 'Fresh question?');

    expect(questions.pendingFor('asker')?.question).toBe('Fresh question?');
    expect(send).not.toHaveBeenCalled();
  });

  it('answers malformed arguments as an error and lets a later valid call with the same id register', async () => {
    const { relay, call, register, send, answer } = fixture();

    relay.handle({ type: 'mcp-call', call: 'call-1', tool: 'question', args: '{not json' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: 'Malformed MCP arguments: {not json', isError: true,
    });
    expect(register).not.toHaveBeenCalled();

    send.mockClear();
    call('call-1');
    expect(answer('3000')).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: '3000', isError: false,
    }));
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('answers null arguments with the malformed-arguments error and leaves no pending call', () => {
    const { relay, register, send } = fixture();
    const args = 'null';

    relay.handle({ type: 'mcp-call', call: 'call-1', tool: 'question', args });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: `Malformed MCP arguments: ${args}`, isError: true,
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('answers string arguments with the malformed-arguments error and leaves no pending call', () => {
    const { relay, register, send } = fixture();
    const args = '"just a string"';

    relay.handle({ type: 'mcp-call', call: 'call-1', tool: 'question', args });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: `Malformed MCP arguments: ${args}`, isError: true,
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('answers array arguments with the malformed-arguments error and lets a later valid call with the same id register', async () => {
    const { relay, call, register, send, answer } = fixture();
    const args = '[{"tab":"asker"}]';

    relay.handle({ type: 'mcp-call', call: 'call-1', tool: 'question', args });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: `Malformed MCP arguments: ${args}`, isError: true,
    });
    expect(register).not.toHaveBeenCalled();

    send.mockClear();
    call('call-1');
    expect(answer('3000')).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: '3000', isError: false,
    }));
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('answers number arguments with the malformed-arguments error and leaves no pending call', () => {
    const { relay, register, send } = fixture();
    const args = '42';

    relay.handle({ type: 'mcp-call', call: 'call-1', tool: 'question', args });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: `Malformed MCP arguments: ${args}`, isError: true,
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('answers boolean arguments with the malformed-arguments error and leaves no pending call', () => {
    const { relay, register, send } = fixture();
    const args = 'true';

    relay.handle({ type: 'mcp-call', call: 'call-1', tool: 'question', args });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: `Malformed MCP arguments: ${args}`, isError: true,
    });
    expect(register).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'an unknown tool', tool: 'shell', args: { tab: 'asker', kind: 'ask', question: 'Which port?' }, text: 'Unknown MCP tool "shell".' },
    { label: 'a non-string question', tool: 'question', args: { tab: 'asker', kind: 'ask', question: { text: 'Which port?' } }, text: 'question must not be empty.' },
    { label: 'a non-string option', tool: 'question', args: { tab: 'asker', kind: 'approve', question: 'Deploy?', options: ['Yes', 2] }, text: 'options must be a list of strings.' },
    { label: 'an unknown kind', tool: 'question', args: { tab: 'asker', kind: 'maybe', question: 'Deploy?' }, text: 'kind must be "ask", "approve", "choose", or "pick".' },
    { label: 'a choose with an invalid option object', tool: 'question', args: { tab: 'asker', kind: 'choose', question: 'Release?', options: [{}] }, text: 'Invalid choice question.' },
  ])('refuses $label without registering and lets a later valid call with the same id register', async ({ tool, args, text }) => {
    const { relay, call, register, send, answer } = fixture();

    relay.handle({ type: 'mcp-call', call: 'call-1', tool, args: JSON.stringify(args) });

    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'mcp-result', call: 'call-1', text, isError: true });
    expect(register).not.toHaveBeenCalled();

    send.mockClear();
    call('call-1');
    expect(answer('3000')).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: '3000', isError: false,
    }));
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('refuses a relayed memory call by name and creates no memory file', () => {
    const projectDir = mkdtempSync(path.join(tmpdir(), 'relay-memory-'));
    initMemoryDirectory(projectDir);
    try {
      const { relay, register, send } = fixture();

      relay.handle({
        type: 'mcp-call', call: 'call-1', tool: 'memory',
        args: JSON.stringify({ memory: '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47', action: 'search', query: 'handler' }),
      });

      expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'call-1', text: 'Unknown MCP tool "memory".', isError: true,
      });
      expect(register).not.toHaveBeenCalled();
      expect(existsSync(path.join(projectDir, '.janissary', 'memory'))).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('answers a non-string tab as the empty name without registering', async () => {
    const { relay, register, send } = fixture();

    relay.handle({
      type: 'mcp-call', call: 'call-1', tool: 'question',
      args: JSON.stringify({ tab: 7, kind: 'ask', question: 'Which port?' }),
    });

    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: 'No tab named "".', isError: true,
    }));
    expect(register).not.toHaveBeenCalled();
  });

  it('clears the map on channel close so a re-send registers a fresh question', async () => {
    const { call, register, channel, questions, answer, send } = fixture();
    call('call-1');

    channel.close();
    channel.close();
    call('call-1', 'Fresh question?');

    expect(register).toHaveBeenCalledTimes(2);
    expect(questions.pendingFor('asker')?.question).toBe('Fresh question?');
    expect(answer('Fresh answer')).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: 'Fresh answer', isError: false,
    }));
  });

  it('silently releases only its own questions from a surviving tab on final close', async () => {
    const { call, channel, changes, questions, send } = fixture();
    call('call-1', 'First?', 'survivor');
    call('call-2', 'Second?', 'survivor');
    const unrelated = questions.register({ tab: 'survivor', kind: 'ask', question: 'Unrelated?' });
    expect(questions.pendingFor('survivor')?.question).toBe('First?');
    changes.mockClear();

    channel.close();
    channel.close();

    expect(changes.mock.calls).toEqual([
      ['survivor', undefined],
      ['survivor', expect.objectContaining({ question: 'Unrelated?' }), 'new'],
    ]);
    const pending = questions.pendingFor('survivor');
    expect(pending?.question).toBe('Unrelated?');
    expect(questions.answer('survivor', pending!.id, 'Still here')).toBe(true);
    await expect(unrelated).resolves.toBe('Still here');
    expect(questions.pendingFor('survivor')).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(deliverNotification).not.toHaveBeenCalled();
  });

  it('withdraws an unanswered question on cancel and shows the next queued one', async () => {
    const { call, relay, register, questions, send } = fixture();
    call('call-1', 'First?');
    call('call-2', 'Second?');
    expect(questions.pendingFor('asker')?.question).toBe('First?');

    relay.cancel({ type: 'mcp-cancel', call: 'call-1' });

    await vi.waitFor(() => expect(send).toHaveBeenCalledWith({
      type: 'mcp-result', call: 'call-1', text: QUESTION_CANCELLED, isError: false,
    }));
    expect(questions.pendingFor('asker')?.question).toBe('Second?');
    expect(register).toHaveBeenCalledTimes(2);
    expect(deliverNotification).toHaveBeenCalledTimes(1);
    expect(vi.mocked(deliverNotification).mock.calls[0]?.[1]).toMatchObject({
      event: 'question-withdrawn',
      tabLabel: 'asker',
      message: 'Question from asker withdrawn',
    });
  });

  it('ignores a cancel in the same turn as the answer and still replays the stored result', async () => {
    const { call, relay, answer, register, send } = fixture();
    call('call-1');
    expect(answer('3000')).toBe(true);
    relay.cancel({ type: 'mcp-cancel', call: 'call-1' });
    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: '3000', isError: false,
    }));
    send.mockClear();

    call('call-1');

    expect(deliverNotification).not.toHaveBeenCalled();
    expect(register).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'call-1', text: '3000', isError: false,
    });
  });

  it('ignores a cancel for a call it never registered', () => {
    const { call, relay, questions } = fixture();
    call('call-1');

    relay.cancel({ type: 'mcp-cancel', call: 'missing' });

    expect(questions.pendingFor('asker')?.question).toBe('Which port?');
    expect(deliverNotification).not.toHaveBeenCalled();
  });

  it('registers a relayed batch on one tab and relays the JSON object text', async () => {
    const { relay, register, questions, send } = fixture();

    relay.handle({
      type: 'mcp-call', call: 'batch-1', tool: 'question',
      args: JSON.stringify({
        tab: 'asker',
        questions: [
          { id: 'release', kind: 'ask', question: 'Release?' },
          {
            id: 'sections', kind: 'pick', question: 'Which?',
            options: [{ label: 'Intro' }, { label: 'Tests' }],
          },
        ],
      }),
    });

    expect(register).toHaveBeenCalledTimes(1);
    const pending = questions.pendingFor('asker');
    expect(pending).toMatchObject({
      tab: 'asker',
      kind: 'batch',
      questions: [
        { id: 'release', kind: 'ask', question: 'Release?' },
        { id: 'sections', kind: 'pick', question: 'Which?' },
      ],
    });
    expect(questions.answer('asker', pending!.id, { release: 'stable', sections: ['Intro'] })).toBe(true);
    await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'batch-1', text: '{"release":"stable","sections":["Intro"]}', isError: false,
    }));
  });

  it('relays an open call with the harness resolved from the verified launch identity', async () => {
    const { projectDir, relay, send, openResolved } = fileFixture();
    try {
      relay.handle(fileCall('file-open', OPEN_TOOL, { path: 'notes.md' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'file-open', text: 'Opened notes.md in Janissary.', isError: false,
      }));
      expect(openResolved).toHaveBeenCalledWith(
        'asker', path.join(projectDir, 'notes.md'), expect.any(Object),
        { editorOnly: true, line: undefined, refuseMissing: true },
      );
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('relays an edit call with its 1-based line and reattaches a re-sent in-flight call', async () => {
    const { projectDir, relay, send, openResolved } = fileFixture();
    try {
      writeFileSync(path.join(projectDir, 'notes.md'), 'first\nsecond');
      relay.handle(fileCall('file-edit', EDIT_TOOL, { path: 'notes.md', line: 2 }));
      relay.handle(fileCall('file-edit', EDIT_TOOL, { path: 'notes.md', line: 2 }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'file-edit', text: 'Opened notes.md in Janissary.', isError: false,
      }));
      expect(openResolved).toHaveBeenCalledWith(
        'asker', path.join(projectDir, 'notes.md'), expect.any(Object),
        { editorOnly: true, line: 2, refuseMissing: false },
      );
      expect(openResolved).toHaveBeenCalledTimes(1);

      send.mockClear();
      relay.handle(fileCall('file-edit', EDIT_TOOL, { path: 'notes.md', line: 2 }));
      expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'file-edit', text: 'Opened notes.md in Janissary.', isError: false,
      });
      expect(openResolved).toHaveBeenCalledTimes(1);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('replays a settled file open from its stored result without opening a second tab', async () => {
    const { projectDir, relay, send, openResolved } = fileFixture();
    try {
      relay.handle(fileCall('file-open', OPEN_TOOL, { path: 'notes.md' }));
      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'file-open', text: 'Opened notes.md in Janissary.', isError: false,
      }));
      send.mockClear();

      relay.handle(fileCall('file-open', OPEN_TOOL, { path: 'notes.md' }));

      expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'file-open', text: 'Opened notes.md in Janissary.', isError: false,
      });
      expect(openResolved).toHaveBeenCalledTimes(1);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('reopens a settled file call after its result is acknowledged', async () => {
    const { projectDir, relay, send, openResolved } = fileFixture();
    try {
      relay.handle(fileCall('file-settled', OPEN_TOOL, { path: 'notes.md' }));
      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'file-settled', text: 'Opened notes.md in Janissary.', isError: false,
      }));
      relay.cancel({ type: 'mcp-cancel', call: 'file-settled', received: true });
      send.mockClear();

      relay.handle(fileCall('file-settled', OPEN_TOOL, { path: 'notes.md' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      expect(openResolved).toHaveBeenCalledTimes(2);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it.each([
    ['no verified launch identity', fileCall('file-refused', OPEN_TOOL, { path: 'notes.md' }, undefined, false)],
    ['an unmatched launch identity', fileCall('file-refused', OPEN_TOOL, { path: 'notes.md' }, 'other')],
    ['a missing file-tool kind', { ...fileCall('file-refused', OPEN_TOOL, { path: 'notes.md' }), fileTool: undefined }],
    ['malformed arguments', fileCall('file-refused', OPEN_TOOL, { path: '' })],
  ])('refuses a relayed file call with %s without opening a tab', (label, frame) => {
    const { projectDir, relay, send, openResolved } = fileFixture();
    try {
      relay.handle(frame);

      const text = label === 'malformed arguments' ? 'path must be a non-empty string.' : FILE_UNAUTHORIZED;
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'mcp-result', call: 'file-refused', text, isError: true });
      expect(openResolved).not.toHaveBeenCalled();
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });
});
