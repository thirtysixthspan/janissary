import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type * as RolesModule from '../commands/roles.js';
import type { Managers } from '../managers.js';
import { FILE_CANCELLED } from '../mcp/file/cancelled.js';
import { createFileExecutor, FILE_UNAUTHORIZED, CHILD_WORKSPACE_UNAVAILABLE } from '../mcp/file/executor.js';
import { installTestPluginHost } from '../mcp/file/file-test-fixture.js';
import { EDIT_TOOL, OPEN_TOOL } from '../mcp/file/tools.js';
import { remoteFileToolPort } from '../mcp/remote-file-port.js';
import { initMemoryDirectory } from '../memory/directory.js';
import { deliverNotification } from '../notifications/deliver.js';
import { NotificationQueue } from '../notifications/queue.js';
import { QUESTION_CANCELLED, Questions } from '../questions.js';
import { TabManager } from '../tab/manager.js';
import type { Tab } from '../tab/types.js';
import type { FileSystemPort } from '../file/navigator/filesystem-port.js';
import { initRemoteFileCache, remoteCacheFilePath, remoteFileFor } from '../file/navigator/remote/file-cache.js';
import { saveFile } from '../editor/save.js';
import { EDITOR_MAX_BYTES } from '../openers/editor.js';
import { OpenFileManager } from '../open/file-manager.js';
import type { TabPluginHost } from '../plugins/host/index.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RemoteChannel } from './channel/index.js';
import type { ChannelTransport } from './channel/types.js';
import { createMcpRelay } from './mcp-relay.js';

vi.mock('../notifications/deliver.js', () => ({ deliverNotification: vi.fn() }));
vi.mock('../mcp/remote-file-port.js', () => ({ remoteFileToolPort: vi.fn() }));
const rolesListingMock = vi.hoisted(() => ({
  text: '{"roles":[]}',
  error: undefined as Error | undefined,
  calls: [] as unknown[],
}));
vi.mock('../commands/roles.js', async (importOriginal) => {
  const actual = await importOriginal<typeof RolesModule>();
  return {
    ...actual,
    readRolesListing: (managers: Managers) => {
      rolesListingMock.calls.push(managers);
      if (rolesListingMock.error !== undefined) throw rolesListingMock.error;
      return rolesListingMock.text;
    },
  };
});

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

beforeEach(() => {
  vi.mocked(deliverNotification).mockClear();
  vi.mocked(remoteFileToolPort).mockReset();
  rolesListingMock.text = '{"roles":[]}';
  rolesListingMock.error = undefined;
  rolesListingMock.calls.length = 0;
});

const pluginHosts: TabPluginHost[] = [];

afterEach(() => {
  for (const host of pluginHosts) host.dispose();
  pluginHosts.length = 0;
});

const REMOTE_MEDIA_MODIFIED = 1_700_000_000_000;
const REMOTE_MEDIA_OWNER = {
  destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude',
};

function remoteFileFixture(size?: number) {
  const projectDir = mkdtempSync(path.join(tmpdir(), 'relay-remote-file-'));
  initRemoteFileCache(projectDir);
  writeFileSync(path.join(projectDir, 'notes.md'), 'local bytes');
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers, projectDir);
  managers.editorWatch = { watch: vi.fn(), markSaved: vi.fn() } as unknown as Managers['editorWatch'];
  managers.openFile = new OpenFileManager(managers);
  managers.tab.tabs.push({
    label: 'asker', view: 'harness', group: 1, groupColor: '#fff', log: [],
    harness: { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' },
    remote: { address: 'devbox', host: 'devbox' },
  } as unknown as Tab);
  managers.remote = {
    entryOf: vi.fn(() => ({
      address: { destination: 'devbox' }, workspaceDir: '/remote/ws', workspaceLabel: 'claude',
      closed: false,
    })),
    workspaceOf: vi.fn(() => '/remote/ws'),
    projectedChildOf: vi.fn(),
  } as unknown as Managers['remote'];
  let remoteContent = 'remote bytes';
  const remoteFiles = new Map<string, { bytes: Buffer; modified: number }>();
  let chunkHook: ((root: string, relPath: string, offset: number) => void) | undefined;
  const readFileChunk = vi.fn(async (root: string, relPath: string, offset: number) => {
    chunkHook?.(root, relPath, offset);
    const file = remoteFiles.get(relPath);
    if (!file) throw new Error(`open: ${relPath}: no such file`);
    return { bytes: file.bytes.subarray(offset, offset + 4), size: file.bytes.length, modified: file.modified };
  });
  const readFile = vi.fn(async () => Buffer.from(remoteContent));
  const statRows = vi.fn(async () => ({
    'notes.md': { size: size ?? Buffer.byteLength(remoteContent) },
  }));
  const writeFile = vi.fn(async (_root: string, _relPath: string, content: Uint8Array) => {
    remoteContent = Buffer.from(content).toString('utf8');
    return { ok: true };
  });
  const port = { readFile, readFileChunk, statRows, writeFile } as unknown as FileSystemPort;
  vi.mocked(remoteFileToolPort).mockReturnValue({
    port, root: '/remote/ws', owner: REMOTE_MEDIA_OWNER,
  } as unknown as ReturnType<typeof remoteFileToolPort>);
  const send = vi.fn();
  const relay = createMcpRelay(managers, send);
  const setRemoteFile = (relPath: string, content: string, modified = REMOTE_MEDIA_MODIFIED) => {
    remoteFiles.set(relPath, { bytes: Buffer.from(content), modified });
  };
  const setChunkHook = (hook: ((root: string, relPath: string, offset: number) => void) | undefined) => {
    chunkHook = hook;
  };
  return {
    managers, relay, send, readFile, readFileChunk, writeFile, projectDir, setRemoteFile, setChunkHook,
    remoteContent: () => remoteContent,
  };
}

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

  it('answers a relayed roles call with the local roles list text and registers no question', () => {
    const { relay, register, send } = fixture();
    rolesListingMock.text = '{"roles":[{"name":"planning","description":"Plans the work"}]}';

    relay.handle({ type: 'mcp-call', call: 'roles-1', tool: 'roles', args: '{}' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'roles-1',
      text: '{"roles":[{"name":"planning","description":"Plans the work"}]}', isError: false,
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('replays a settled roles answer for a re-sent call', () => {
    const { relay, register, send } = fixture();
    rolesListingMock.text = 'first listing';
    relay.handle({ type: 'mcp-call', call: 'roles-1', tool: 'roles', args: '{}' });
    rolesListingMock.text = 'second listing';
    send.mockClear();

    relay.handle({ type: 'mcp-call', call: 'roles-1', tool: 'roles', args: '{}' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'roles-1', text: 'first listing', isError: false,
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('settles a thrown roles listing read as an error and replays it without reading again', () => {
    const { relay, register, send, managers } = fixture();
    rolesListingMock.error = new Error('roles file could not be read');

    relay.handle({ type: 'mcp-call', call: 'roles-1', tool: 'roles', args: '{}' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'roles-1', text: 'roles file could not be read', isError: true,
    });
    expect(register).not.toHaveBeenCalled();
    expect(rolesListingMock.calls).toEqual([managers]);

    send.mockClear();
    relay.handle({ type: 'mcp-call', call: 'roles-1', tool: 'roles', args: '{}' });

    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'mcp-result', call: 'roles-1', text: 'roles file could not be read', isError: true,
    });
    expect(rolesListingMock.calls).toEqual([managers]);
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

  it('reads a remote harness file through the port and saves edits back to the source host', async () => {
    const { managers, relay, send, readFile, writeFile, projectDir, remoteContent } = remoteFileFixture();
    try {
      relay.handle(fileCall('remote-open', OPEN_TOOL, { path: 'notes.md' }));
      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-open', text: 'Opened notes.md in Janissary.', isError: false,
      }));

      expect(readFile).toHaveBeenCalledWith('/remote/ws', 'notes.md');
      const editor = managers.tab.tabs.find((tab) => tab.editor?.name === 'notes.md');
      expect(editor).toBeDefined();
      expect(editor!.group).toBe(1);
      expect(editor!.editor).toMatchObject({
        authorizedRoot: '/remote/ws', sourceId: 'asker', localRoot: path.dirname(editor!.editor.path),
      });
      expect(remoteFileFor(editor!.editor.path)).toMatchObject({
        root: '/remote/ws', relPath: 'notes.md', authorizedRoot: '/remote/ws', sourceId: 'asker',
      });
      expect(readFileSync(editor!.editor.path, 'utf8')).toBe('remote bytes');
      expect(readFileSync(path.join(projectDir, 'notes.md'), 'utf8')).toBe('local bytes');

      await saveFile(managers, editor!.editor.url, 'edited on the remote host');

      expect(writeFile).toHaveBeenCalledWith(
        '/remote/ws', 'notes.md', Buffer.from('edited on the remote host'),
        undefined, undefined, { authorizedRoot: '/remote/ws', sourceId: 'asker' },
      );
      expect(remoteContent()).toBe('edited on the remote host');
      expect(readFileSync(path.join(projectDir, 'notes.md'), 'utf8')).toBe('local bytes');
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('focuses the same remote editor for a repeated call and moves the requested line', async () => {
    const { managers, relay, send, readFile, projectDir } = remoteFileFixture();
    try {
      relay.handle(fileCall('remote-open', OPEN_TOOL, { path: 'notes.md' }));
      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      const editor = managers.tab.tabs.find((tab) => tab.editor?.name === 'notes.md')!;
      editor.editorDraft = { content: 'unsaved', updatedAt: Date.now() };
      send.mockClear();

      relay.handle(fileCall('remote-edit', EDIT_TOOL, { path: 'notes.md', line: 2 }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-edit', text: 'Opened notes.md in Janissary.', isError: false,
      }));
      expect(readFile).toHaveBeenCalledTimes(1);
      expect(managers.tab.tabs.filter((tab) => tab.editor?.name === 'notes.md')).toHaveLength(1);
      expect(editor.editor).toMatchObject({ line: 2, lineRequest: 1 });
      expect(editor.editorDraft?.content).toBe('unsaved');
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it.each([
    ['an escaping path', { path: '../outside.md' }, 'Outside the workspace'],
    ['a secret path', { path: '.env' }, 'Secret file'],
  ])('refuses %s before reading the remote file', async (_label, args, text) => {
    const { relay, send, readFile, projectDir } = remoteFileFixture();
    try {
      relay.handle(fileCall('remote-refused', OPEN_TOOL, args));

      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-refused', text, isError: true,
      });
      expect(readFile).not.toHaveBeenCalled();
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('returns the source size refusal before transferring a remote body', async () => {
    const { relay, send, readFile, projectDir } = remoteFileFixture(EDITOR_MAX_BYTES + 1);
    try {
      relay.handle(fileCall('remote-large', OPEN_TOOL, { path: 'notes.md' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      expect(send.mock.calls[0][0].text).toContain('limit 16 MB');
      expect(send.mock.calls[0][0].isError).toBe(true);
      expect(readFile).not.toHaveBeenCalled();
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('stops an already-aborted remote call before a transfer', async () => {
    const { managers, readFile, projectDir } = remoteFileFixture();
    try {
      const controller = new AbortController();
      controller.abort();

      const result = await createFileExecutor(managers)(
        OPEN_TOOL, { path: 'notes.md' }, controller.signal, { sourceId: 'asker' },
      );

      expect(result).toEqual({ text: FILE_CANCELLED, isError: true });
      expect(readFile).not.toHaveBeenCalled();
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('opens no editor when the remote workspace is unavailable', async () => {
    const { managers, relay, send, projectDir } = remoteFileFixture();
    try {
      vi.mocked(remoteFileToolPort).mockReturnValue(undefined);
      relay.handle(fileCall('remote-unavailable', OPEN_TOOL, { path: 'notes.md' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-unavailable', text: 'Remote connection unavailable.', isError: true,
      });
      expect(managers.tab.tabs.some((tab) => tab.editor?.name === 'notes.md')).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('refuses a projected child\'s file call when the navigator serves only the caller workspace', async () => {
    const { managers, relay, send, readFile, projectDir } = remoteFileFixture();
    try {
      vi.mocked(managers.remote.projectedChildOf).mockReturnValue({
        processId: 'child1', label: 'asker', directory: '/remote/run-1',
      });
      relay.handle(fileCall('child-open', OPEN_TOOL, { path: 'notes.md' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'child-open', text: CHILD_WORKSPACE_UNAVAILABLE, isError: true,
      });
      expect(readFile).not.toHaveBeenCalled();
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it.each([
    ['photo.png', 'image'],
    ['clip.mp4', 'video'],
  ])('opens a remote %s in the %s tab in the harness group with focus only after its copy completes', async (name, pluginId) => {
    const { managers, relay, send, readFile, readFileChunk, projectDir, setRemoteFile } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      setRemoteFile(name, 'remote media bytes');
      relay.handle(fileCall('remote-media-open', OPEN_TOOL, { path: name }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-media-open', text: `Opened ${name} in Janissary.`, isError: false,
      }));
      const tab = managers.tab.tabs.find((candidate) => candidate.plugin?.id === pluginId);
      expect(tab).toBeDefined();
      expect(tab!.group).toBe(1);
      expect(managers.tab.activeTab).toBe(managers.tab.tabs.indexOf(tab!));
      const cached = remoteCacheFilePath(REMOTE_MEDIA_OWNER, '/remote/ws', name);
      expect(cached).toBeDefined();
      expect(readFileSync(cached!, 'utf8')).toBe('remote media bytes');
      expect(Math.trunc(statSync(cached!).mtimeMs)).toBe(REMOTE_MEDIA_MODIFIED);
      expect(readFile).not.toHaveBeenCalled();
      expect(readFileChunk.mock.calls.map((call) => call[2])).toEqual([0, 4, 8, 12, 16]);
      expect(tab!.plugin?.payload).toMatchObject({ name, path: realpathSync(cached!) });
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('queues a remote audio file as the current track in the harness group with focus only after its copy completes', async () => {
    const { managers, relay, send, readFile, projectDir, setRemoteFile } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      setRemoteFile('song.mp3', 'remote media bytes');
      relay.handle(fileCall('remote-audio-open', OPEN_TOOL, { path: 'song.mp3' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-audio-open', text: 'Opened song.mp3 in Janissary.', isError: false,
      }));
      const tab = managers.tab.tabs.find((candidate) => candidate.plugin?.id === 'audio');
      expect(tab).toBeDefined();
      expect(tab!.group).toBe(1);
      expect(managers.tab.activeTab).toBe(managers.tab.tabs.indexOf(tab!));
      const cached = remoteCacheFilePath(REMOTE_MEDIA_OWNER, '/remote/ws', 'song.mp3');
      expect(readFileSync(cached!, 'utf8')).toBe('remote media bytes');
      expect(readFile).not.toHaveBeenCalled();
      const payload = tab!.plugin?.payload as {
        tracks: Array<{ name: string; path: string; url: string }>; current: number;
      };
      expect(payload.current).toBe(0);
      expect(payload.tracks).toMatchObject([{ name: 'song.mp3', path: realpathSync(cached!) }]);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it.each([['clip.mkv'], ['CLIP.MKV']])(
    'refuses a remote unplayable %s before any chunk request, opening nothing and starting no opener',
    async (name) => {
      const { managers, relay, send, readFile, readFileChunk, projectDir, setRemoteFile } = remoteFileFixture();
      try {
        const host = installTestPluginHost(managers, pluginHosts);
        const runOpenerResult = vi.spyOn(host, 'runOpenerResult');
        setRemoteFile(name, 'remote media bytes');
        relay.handle(fileCall('remote-unplayable', OPEN_TOOL, { path: name }));

        await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
          type: 'mcp-result', call: 'remote-unplayable',
          text: `open: ${name}: no in-app player for .mkv files.`, isError: true,
        }));
        expect(readFileChunk).not.toHaveBeenCalled();
        expect(readFile).not.toHaveBeenCalled();
        expect(runOpenerResult).not.toHaveBeenCalled();
        expect(managers.tab.tabs.some((tab) => tab.plugin !== undefined)).toBe(false);
        expect(managers.tab.tabs.some((tab) => tab.editor !== undefined)).toBe(false);
      } finally {
        rmSync(projectDir, { recursive: true, force: true });
      }
    },
  );

  it('refuses a remote edit of a png as not a text file without a chunk request, an opener, or a tab', async () => {
    const { managers, relay, send, readFile, readFileChunk, projectDir, setRemoteFile } = remoteFileFixture();
    try {
      const host = installTestPluginHost(managers, pluginHosts);
      const runOpenerResult = vi.spyOn(host, 'runOpenerResult');
      setRemoteFile('photo.png', 'remote media bytes');
      readFile.mockResolvedValueOnce(Buffer.from([0xff, 0xfe, 0xfd]));
      relay.handle(fileCall('remote-media-edit', EDIT_TOOL, { path: 'photo.png' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-media-edit', text: 'Not a text file', isError: true,
      }));
      expect(readFileChunk).not.toHaveBeenCalled();
      expect(readFile).toHaveBeenCalledWith('/remote/ws', 'photo.png');
      expect(readFile).toHaveBeenCalledTimes(1);
      expect(runOpenerResult).not.toHaveBeenCalled();
      expect(managers.tab.tabs.some((tab) => tab.plugin !== undefined)).toBe(false);
      expect(managers.tab.tabs.some((tab) => tab.editor !== undefined)).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('answers File call cancelled and opens nothing when the call aborts during the final chunk of a remote copy', async () => {
    const { managers, readFileChunk, projectDir, setRemoteFile, setChunkHook } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      setRemoteFile('clip.mp4', 'aaaabbbbcccc');
      const controller = new AbortController();
      setChunkHook((_root, _relPath, offset) => {
        if (offset === 8) controller.abort();
      });

      const result = await createFileExecutor(managers)(
        OPEN_TOOL, { path: 'clip.mp4' }, controller.signal, { sourceId: 'asker' },
      );

      expect(result).toEqual({ text: FILE_CANCELLED, isError: true });
      expect(readFileChunk.mock.calls.map((call) => call[2])).toEqual([0, 4, 8]);
      expect(managers.tab.tabs.some((tab) => tab.plugin !== undefined)).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('opens nothing and answers an error when the calling tab closes during a remote copy', async () => {
    const { managers, projectDir, setRemoteFile, setChunkHook } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      setRemoteFile('photo.png', 'aaaabbbbcccc');
      setChunkHook((_root, _relPath, offset) => {
        if (offset !== 0) return;
        const index = managers.tab.tabs.findIndex((tab) => tab.label === 'asker');
        if (index !== -1) managers.tab.tabs.splice(index, 1);
      });

      const result = await createFileExecutor(managers)(
        OPEN_TOOL, { path: 'photo.png' }, new AbortController().signal, { sourceId: 'asker' },
      );

      expect(result).toEqual({ text: FILE_CANCELLED, isError: true });
      expect(managers.tab.tabs.some((tab) => tab.plugin !== undefined)).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('opens nothing and answers the connection-ended text when the remote session ends during a remote copy', async () => {
    const { managers, readFileChunk, projectDir, setRemoteFile, setChunkHook } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      setRemoteFile('clip.mp4', 'aaaabbbbcccc');
      setChunkHook((_root, _relPath, offset) => {
        if (offset > 0) throw new Error('The remote connection ended.');
      });

      const result = await createFileExecutor(managers)(
        OPEN_TOOL, { path: 'clip.mp4' }, new AbortController().signal, { sourceId: 'asker' },
      );

      expect(result).toEqual({ text: 'The remote connection ended.', isError: true });
      expect(readFileChunk.mock.calls.map((call) => call[2])).toEqual([0, 4]);
      expect(managers.tab.tabs.some((tab) => tab.plugin !== undefined)).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('answers a missing remote media file with the port rejection unchanged and opens no editor', async () => {
    const { managers, relay, send, readFile, projectDir } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      relay.handle(fileCall('remote-missing-media', OPEN_TOOL, { path: 'missing.png' }));

      await vi.waitFor(() => expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'mcp-result', call: 'remote-missing-media', text: 'open: missing.png: no such file', isError: true,
      }));
      expect(readFile).not.toHaveBeenCalled();
      expect(managers.tab.tabs.some((tab) => tab.editor !== undefined)).toBe(false);
      expect(managers.tab.tabs.some((tab) => tab.plugin !== undefined)).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('answers a failing media plugin with its failure text and no confirmation on a remote open', async () => {
    const { managers, projectDir, setRemoteFile } = remoteFileFixture();
    try {
      const host = installTestPluginHost(managers, pluginHosts);
      vi.spyOn(host, 'runOpenerResult').mockResolvedValue({
        status: 'failed', error: new Error('boom'),
      });
      setRemoteFile('photo.png', 'aaaabbbb');
      const result = await createFileExecutor(managers)(
        OPEN_TOOL, { path: 'photo.png' }, new AbortController().signal, { sourceId: 'asker' },
      );

      expect(result).toEqual({ text: 'Tab plugin "image" disabled: boom.', isError: true });
      expect(managers.tab.tabs.some((tab) => tab.plugin !== undefined)).toBe(false);
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('sends exactly one chunk request and reloads nothing when an unchanged remote file opens again', async () => {
    const { managers, readFileChunk, projectDir, setRemoteFile } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      const execute = createFileExecutor(managers);
      setRemoteFile('photo.png', 'aaaabbbbcccc');
      const first = await execute(
        OPEN_TOOL, { path: 'photo.png' }, new AbortController().signal, { sourceId: 'asker' },
      );
      expect(first).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
      const tab = managers.tab.tabs.find((candidate) => candidate.plugin?.id === 'image')!;
      const url = (tab.plugin?.payload as { url: string }).url;
      const cached = remoteCacheFilePath(REMOTE_MEDIA_OWNER, '/remote/ws', 'photo.png')!;
      readFileChunk.mockClear();
      managers.tab.activeTab = 0;

      const again = await execute(
        OPEN_TOOL, { path: 'photo.png' }, new AbortController().signal, { sourceId: 'asker' },
      );

      expect(again).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
      expect(readFileChunk.mock.calls).toEqual([['/remote/ws', 'photo.png', 0]]);
      expect(managers.tab.tabs.filter((candidate) => candidate.plugin?.id === 'image')).toHaveLength(1);
      expect((tab.plugin?.payload as { url: string }).url).toBe(url);
      expect(readFileSync(cached, 'utf8')).toBe('aaaabbbbcccc');
      expect(managers.tab.activeTab).toBe(managers.tab.tabs.indexOf(tab));
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('recopies a changed remote image into the same tab showing the new bytes', async () => {
    const { managers, projectDir, setRemoteFile } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      const execute = createFileExecutor(managers);
      setRemoteFile('photo.png', 'aaaabbbb');
      await execute(OPEN_TOOL, { path: 'photo.png' }, new AbortController().signal, { sourceId: 'asker' });
      const tab = managers.tab.tabs.find((candidate) => candidate.plugin?.id === 'image')!;
      const url = (tab.plugin?.payload as { url: string }).url;
      const cached = remoteCacheFilePath(REMOTE_MEDIA_OWNER, '/remote/ws', 'photo.png')!;
      setRemoteFile('photo.png', 'zzzzYYYYxxxx', REMOTE_MEDIA_MODIFIED + 60_000);

      const again = await execute(
        OPEN_TOOL, { path: 'photo.png' }, new AbortController().signal, { sourceId: 'asker' },
      );

      expect(again).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
      expect(managers.tab.tabs.filter((candidate) => candidate.plugin?.id === 'image')).toHaveLength(1);
      expect(tab.plugin?.payload).toMatchObject({ name: 'photo.png', path: realpathSync(cached) });
      expect((tab.plugin?.payload as { url: string }).url).not.toBe(url);
      expect(readFileSync(cached, 'utf8')).toBe('zzzzYYYYxxxx');
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('restarts a changed queued remote audio track in its same playlist position', async () => {
    const { managers, projectDir, setRemoteFile } = remoteFileFixture();
    try {
      installTestPluginHost(managers, pluginHosts);
      const execute = createFileExecutor(managers);
      const open = (path: string) => execute(
        OPEN_TOOL, { path }, new AbortController().signal, { sourceId: 'asker' },
      );
      setRemoteFile('first.mp3', 'aaaabbbb');
      setRemoteFile('second.mp3', 'ccccdddd');
      await open('first.mp3');
      await open('second.mp3');
      const tab = managers.tab.tabs.find((candidate) => candidate.plugin?.id === 'audio')!;
      const before = (tab.plugin?.payload as {
        tracks: Array<{ name: string; path: string; url: string }>; current: number;
      });
      expect(before.tracks.map((track) => track.name)).toEqual(['first.mp3', 'second.mp3']);
      expect(before.current).toBe(1);
      const firstCached = remoteCacheFilePath(REMOTE_MEDIA_OWNER, '/remote/ws', 'first.mp3')!;
      setRemoteFile('first.mp3', 'zzzzYYYY', REMOTE_MEDIA_MODIFIED + 60_000);

      const again = await open('first.mp3');

      expect(again).toEqual({ text: 'Opened first.mp3 in Janissary.', isError: false });
      expect(managers.tab.tabs.filter((candidate) => candidate.plugin?.id === 'audio')).toHaveLength(1);
      const after = tab.plugin?.payload as {
        tracks: Array<{ name: string; path: string; url: string }>; current: number;
      };
      expect(after.tracks.map((track) => track.name)).toEqual(['first.mp3', 'second.mp3']);
      expect(after.tracks[0]).toMatchObject({ name: 'first.mp3', path: realpathSync(firstCached) });
      expect(after.tracks[0]?.url).not.toBe(before.tracks[0]?.url);
      expect(after.tracks[1]?.url).toBe(before.tracks[1]?.url);
      expect(after.current).toBe(0);
      expect(readFileSync(firstCached, 'utf8')).toBe('zzzzYYYY');
    } finally {
      rmSync(projectDir, { recursive: true, force: true });
    }
  });
});
