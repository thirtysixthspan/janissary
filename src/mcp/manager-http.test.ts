import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loopbackReachable } from '../http-test-fixture.js';
import type { Managers } from '../managers.js';
import { deliverNotification } from '../notifications/deliver.js';
import { OpenFileManager } from '../open/file-manager.js';
import { QUESTION_CANCELLED, Questions } from '../questions.js';
import { makeToken } from '../security.js';
import { command as mcpCommand } from '../commands/mcp.js';
import type { Tab } from '../tab/types.js';
import type * as FetchModule from '../web/fetch/fetch.js';
import type * as SearchModule from '../web/search/search.js';
import { McpManager, type McpLaunch } from './manager.js';

vi.mock('../notifications/deliver.js', () => ({ deliverNotification: vi.fn() }));

const mocks = vi.hoisted(() => ({
  runWebFetch: vi.fn(),
  runWebSearch: vi.fn(),
  openEditorTab: vi.fn(() => 'editor'),
  realRunWebFetch: undefined as unknown as typeof FetchModule.runWebFetch,
  realRunWebSearch: undefined as unknown as typeof SearchModule.runWebSearch,
}));

vi.mock('../web/fetch/fetch.js', async (importOriginal) => {
  const original = await importOriginal<typeof FetchModule>();
  mocks.realRunWebFetch = original.runWebFetch;
  return {
    ...original,
    runWebFetch: (...args: Parameters<typeof FetchModule.runWebFetch>) => mocks.runWebFetch(...args),
  };
});

vi.mock('../web/search/search.js', async (importOriginal) => {
  const original = await importOriginal<typeof SearchModule>();
  mocks.realRunWebSearch = original.runWebSearch;
  return {
    ...original,
    runWebSearch: (...args: Parameters<typeof SearchModule.runWebSearch>) => mocks.runWebSearch(...args),
  };
});

const canReachLoopback = await loopbackReachable();
const TAB = 'build';

function fixtureManagers(questions: Questions, root: string): Managers {
  const tab = { label: TAB, dotColor: '#fff', workspaceDir: root } as Tab;
  const managers = {
    tab: {
      tabs: [tab],
      cur: () => tab,
      byLabel: (label: string) => label === TAB ? tab : undefined,
      launchDir: root,
      registerFile: (file: string) => `/open/${path.basename(file)}`,
      openEditorTab: mocks.openEditorTab,
    },
    questions,
  } as unknown as Managers;
  managers.openFile = new OpenFileManager(managers);
  return managers;
}

async function sendApprovalQuestion(launch: McpLaunch, id: number, question: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(launch.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${launch.token}`,
      accept: 'application/json, text/event-stream',
      connection: 'close',
    },
    body: JSON.stringify({
      jsonrpc: '2.0', id, method: 'tools/call',
      params: { name: 'question', arguments: { tab: TAB, kind: 'approve', question, options: ['Yes', 'No'] } },
    }),
    signal,
  });
  expect(response.status).toBe(200);
  const body = await response.text();
  const data = body.split('\n').find((line) => line.startsWith('data: '));
  if (!data) throw new Error('expected a JSON-RPC response');
  return JSON.parse(data.slice('data: '.length));
}

async function sendToolCall(
  launch: McpLaunch,
  id: number,
  name: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await fetch(launch.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${launch.token}`,
      accept: 'application/json, text/event-stream',
      connection: 'close',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }),
    signal,
  });
  expect(response.status).toBe(200);
  const body = await response.text();
  const data = body.split('\n').find((line) => line.startsWith('data: '));
  if (!data) throw new Error('expected a JSON-RPC response');
  return JSON.parse(data.slice('data: '.length));
}

function expectedError(id: number, text: string) {
  return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text }] } };
}

function expectedReply(id: number, text: string) {
  return { jsonrpc: '2.0', id, result: { isError: false, content: [{ type: 'text', text }] } };
}

describe.skipIf(!canReachLoopback)('McpManager question calls over HTTP', () => {
  let root: string;
  let manager: McpManager;
  let questions: Questions;
  let launch: McpLaunch;
  let calls: { controller: AbortController; reply: Promise<unknown> }[];

  beforeEach(async () => {
    vi.mocked(deliverNotification).mockClear();
    mocks.runWebFetch.mockReset();
    mocks.runWebSearch.mockReset();
    mocks.openEditorTab.mockReset();
    mocks.openEditorTab.mockReturnValue('editor');
    mocks.runWebFetch.mockImplementation((...args) => mocks.realRunWebFetch(...args));
    mocks.runWebSearch.mockImplementation((...args) => mocks.realRunWebSearch(...args));
    root = mkdtempSync(path.join(tmpdir(), 'janus-mcp-http-'));
    questions = new Questions();
    calls = [];
    manager = new McpManager(fixtureManagers(questions, root), root);
    await manager.ready;
    const available = manager.localLaunch();
    if (!available) throw new Error('expected a running MCP listener');
    launch = available;
  });

  afterEach(async () => {
    for (const { controller } of calls) controller.abort();
    questions.dispose();
    manager.dispose();
    await Promise.allSettled(calls.map(({ reply }) => reply));
    rmSync(root, { recursive: true, force: true });
  });

  function approve(question: string) {
    const id = calls.length + 1;
    const controller = new AbortController();
    const reply = sendApprovalQuestion(launch, id, question, controller.signal);
    void reply.catch(() => {});
    calls.push({ controller, reply });
    return { id, controller, reply };
  }

  function waitForQuestion(text: string) {
    return vi.waitFor(() => {
      const pending = questions.pendingFor(TAB);
      if (pending?.question !== text) throw new Error(`expected a pending question: ${text}`);
      return pending;
    });
  }

  it.each([
    { action: 'accepts an offered option', answer: 'Yes', result: 'Yes' },
    { action: 'selects Cancel', answer: null, result: QUESTION_CANCELLED },
  ])('returns the question result when the user $action', async ({ answer, result }) => {
    const call = approve('Deploy?');
    const pending = await waitForQuestion('Deploy?');
    expect(pending).toMatchObject({ tab: TAB, kind: 'approve', options: ['Yes', 'No'] });

    expect(questions.answer(TAB, pending.id, answer)).toBe(true);

    await expect(call.reply).resolves.toMatchObject(expectedReply(call.id, result));
    expect(questions.pendingFor(TAB)).toBeUndefined();
    expect(deliverNotification).not.toHaveBeenCalled();
  });

  it('withdraws a disconnected HTTP call and answers the next queued caller', async () => {
    const register = vi.spyOn(questions, 'register');
    const first = approve('Deploy first?');
    const original = await waitForQuestion('Deploy first?');
    const second = approve('Deploy second?');
    await vi.waitFor(() => { expect(register).toHaveBeenCalledTimes(2); });
    expect(questions.pendingFor(TAB)).toEqual(original);

    first.controller.abort();

    await expect(first.reply).rejects.toMatchObject({ name: 'AbortError' });
    const promoted = await waitForQuestion('Deploy second?');
    expect(promoted.id).not.toBe(original.id);
    expect(deliverNotification).toHaveBeenCalledOnce();
    expect(vi.mocked(deliverNotification).mock.calls[0]?.[1]).toMatchObject({
      event: 'question-withdrawn', tabLabel: TAB, message: 'Question from build withdrawn',
    });
    expect(questions.answer(TAB, promoted.id, 'No')).toBe(true);
    await expect(second.reply).resolves.toMatchObject(expectedReply(second.id, 'No'));
    expect(questions.pendingFor(TAB)).toBeUndefined();
  });

  it('refuses an authenticated localhost fetch through the real executor', async () => {
    const result = await sendToolCall(
      launch, 1, 'web', { action: 'fetch', url: 'http://127.0.0.1/' }, new AbortController().signal,
    );

    expect(result).toMatchObject(expectedError(1, 'Web fetch: only public HTTP(S) URLs are allowed.'));
    expect(mocks.runWebFetch).not.toHaveBeenCalled();
  });

  it('returns the resolution refusal for an authenticated search naming the local provider', async () => {
    const result = await sendToolCall(
      launch, 2, 'web', { action: 'search', query: 'IANA example domains', provider: 'local' }, new AbortController().signal,
    );

    expect(result).toMatchObject(expectedError(2, 'Web search: unknown provider "local" (available: auto, tavily, tinyfish).'));
  });

  it('returns an error result for an invalid web call', async () => {
    const result = await sendToolCall(
      launch, 3, 'web',
      { action: 'search', query: 'IANA example domains', url: 'https://example.com/' },
      new AbortController().signal,
    );
    const text = (result as { result: { content: { text: string }[] } }).result.content[0]?.text ?? '';

    expect(result).toMatchObject({ result: { isError: true } });
    expect(text).toMatch(/^Input validation error: Invalid arguments for tool web:/);
  });

  it('verifies a registered scoped bearer without exposing it in the launch record or mcp output', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const result = await sendToolCall(
      { ...launch, token: scope }, 5, 'web',
      { action: 'search', query: 'IANA example domains', provider: 'local' },
      new AbortController().signal,
    );

    expect(result).toMatchObject(expectedError(5, 'Web search: unknown provider "local" (available: auto, tavily, tinyfish).'));
    expect(manager.localLaunch()).toEqual(launch);
    const append = vi.fn<(label: string, entry: { input: string; output: string }) => void>();
    const managers = {
      tab: { append, appendForInvocation: vi.fn() },
      mcp: { status: () => manager.status() },
    } as unknown as Managers;
    mcpCommand.run('mcp', { label: TAB } as Tab, managers);
    expect(append.mock.calls[0]?.[1].output).not.toContain(scope);
  });

  it('stops a web call when the caller disconnects', async () => {
    const controller = new AbortController();
    const seen: AbortSignal[] = [];
    mocks.runWebSearch.mockImplementation(async (_registry: unknown, _request: unknown, deps: { signal?: AbortSignal }) => {
      const callSignal = deps.signal;
      if (callSignal === undefined) throw new Error('expected a request signal');
      seen.push(callSignal);
      await new Promise<never>((_resolve, reject) => {
        if (callSignal.aborted) {
          reject(callSignal.reason);
          return;
        }
        callSignal.addEventListener('abort', () => reject(callSignal.reason), { once: true });
      });
    });

    const reply = sendToolCall(launch, 4, 'web', { action: 'search', query: 'IANA example domains' }, controller.signal);
    void reply.catch(() => {});
    calls.push({ controller, reply });

    await vi.waitFor(() => { expect(seen).toHaveLength(1); });
    controller.abort();

    await expect(reply).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => { expect(seen[0]?.aborted).toBe(true); });
  });

  it('opens a file for a verified scoped bearer and returns the exact confirmation', async () => {
    const file = path.join(root, 'notes.txt');
    writeFileSync(file, 'hello');
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const result = await sendToolCall(
      { ...launch, token: scope }, 6, 'open', { path: 'notes.txt' }, new AbortController().signal,
    );

    expect(result).toMatchObject(expectedReply(6, 'Opened notes.txt in Janissary.'));
    expect(mocks.openEditorTab).toHaveBeenCalledWith(expect.objectContaining({ name: 'notes.txt', path: file }));
  });

  it('opens an edit at the requested line for a scoped bearer', async () => {
    writeFileSync(path.join(root, 'notes.txt'), 'hello');
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const result = await sendToolCall(
      { ...launch, token: scope }, 7, 'edit', { path: 'notes.txt', line: 2 }, new AbortController().signal,
    );

    expect(result).toMatchObject(expectedReply(7, 'Opened notes.txt in Janissary.'));
    expect(mocks.openEditorTab).toHaveBeenCalledWith(expect.objectContaining({ line: 2 }));
  });

  it('refuses a file tool called with only the shared server bearer', async () => {
    const result = await sendToolCall(launch, 8, 'open', { path: 'notes.txt' }, new AbortController().signal);

    expect(result).toMatchObject(expectedError(8, 'Unauthorized'));
    expect(mocks.openEditorTab).not.toHaveBeenCalled();
  });

  it('refuses a malformed file call through input validation without opening a tab', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const result = await sendToolCall(
      { ...launch, token: scope }, 9, 'open', { path: '' }, new AbortController().signal,
    );
    const text = (result as { result: { content: { text: string }[] } }).result.content[0]?.text ?? '';

    expect(result).toMatchObject({ result: { isError: true } });
    expect(text).toMatch(/^Input validation error: Invalid arguments for tool open:/);
    expect(mocks.openEditorTab).not.toHaveBeenCalled();
  });

  it('refuses a revoked scoped bearer before a file tool runs', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    manager.closeTab(TAB);

    const response = await fetch(launch.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${scope}`,
        accept: 'application/json, text/event-stream',
        connection: 'close',
      },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 10, method: 'tools/call',
        params: { name: 'open', arguments: { path: 'notes.txt' } },
      }),
      signal: new AbortController().signal,
    });

    expect(response.status).toBe(401);
    expect(await response.text()).toBe('Unauthorized');
    expect(mocks.openEditorTab).not.toHaveBeenCalled();
  });
});
