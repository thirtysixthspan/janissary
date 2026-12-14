import type { Server } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { McpHttpHandler } from '@modelcontextprotocol/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ListenerModule from './listener.js';
import { loopbackReachable } from '../http-test-fixture.js';
import type { Managers } from '../managers.js';
import { deliverNotification } from '../notifications/deliver.js';
import { OpenFileManager } from '../open/file-manager.js';
import { QUESTION_CANCELLED, Questions } from '../questions.js';
import { makeToken } from '../security.js';
import { command as mcpCommand } from '../commands/mcp.js';
import { readRolesListing } from '../commands/roles.js';
import type { Tab } from '../tab/types.js';
import type * as FetchModule from '../web/fetch/fetch.js';
import type * as SearchModule from '../web/search/search.js';
import { REFUSAL_MESSAGES } from '../harness/delegation/refusals.js';
import { runLink } from '../harness/delegation/run-status.js';
import { HARNESS_ERROR } from '../harness/delegation/tool.js';
import type { BackgroundLaunch } from '../harness/spawn-options.js';
import { encodeModelCatalog, type ModelCatalog } from '../models/catalog-file.js';
import { ModelCatalogManager, type ModelCatalogManagerOptions } from '../models/manager.js';
import { CATALOG_RESOURCE_URI, harnessCatalogUri } from './catalog-resource.js';
import { MODERN_PROTOCOL_VERSION, modernMeta } from './http.test.fixture.js';
import { McpManager, type McpLaunch } from './manager.js';
import { parseRolesListing, roleListEntries, ROLES_RESOURCE_URI } from './roles-resource.js';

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

function fixtureManagers(
  questions: Questions,
  root: string,
  modelOptions: Omit<ModelCatalogManagerOptions, 'projectDir'> = {},
): { managers: Managers; tab: Tab } {
  const tab = {
    label: TAB,
    dotColor: '#fff',
    workspaceDir: root,
    runtime: { incarnation: 'build-incarnation' },
  } as Tab;
  const tabs = [tab];
  const managers = {
    tab: {
      tabs,
      cur: () => tabs[0],
      byLabel: (label: string) => tabs.find((candidate) => candidate.label === label),
      cwdOf: () => root,
      launchDir: root,
      registerFile: (file: string) => `/open/${path.basename(file)}`,
      openEditorTab: mocks.openEditorTab,
    },
    harness: { openDelegated: vi.fn() },
    questions,
  } as unknown as Managers;
  managers.models = new ModelCatalogManager(managers, { ...modelOptions, projectDir: root });
  managers.openFile = new OpenFileManager(managers);
  return { managers, tab };
}

function seedCatalog(root: string, catalog: ModelCatalog): void {
  const file = path.join(root, '.janissary', 'known-models.json');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, encodeModelCatalog(catalog));
}

function writeProjectRoles(root: string, roles: Record<string, unknown>): void {
  const file = path.join(root, '.janissary', 'roles.json');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(roles));
}

const HARNESS_LIST = { action: 'list' } as const;

// A bearer-only probe: it answers with the HTTP status the guard chose, without needing a tool call.
async function bearerStatus(
  url: string,
  headers: Record<string, string>,
  name = 'harness',
  args: Record<string, unknown> = HARNESS_LIST,
): Promise<number> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      connection: 'close',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  return response.status;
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

async function readResource(
  launch: McpLaunch,
  id: number,
  uri: string,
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
    body: JSON.stringify({ jsonrpc: '2.0', id, method: 'resources/read', params: { uri } }),
    signal,
  });
  expect(response.status).toBe(200);
  const body = await response.text();
  const data = body.split('\n').find((line) => line.startsWith('data: '));
  if (!data) throw new Error('expected a JSON-RPC response');
  return JSON.parse(data.slice('data: '.length));
}

async function listResources(
  launch: McpLaunch,
  id: number,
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
    body: JSON.stringify({ jsonrpc: '2.0', id, method: 'resources/list', params: {} }),
    signal,
  });
  expect(response.status).toBe(200);
  const body = await response.text();
  const data = body.split('\n').find((line) => line.startsWith('data: '));
  if (!data) throw new Error('expected a JSON-RPC response');
  return JSON.parse(data.slice('data: '.length));
}

type SseFrame = {
  method?: string;
  params?: { uri?: string; notifications?: Record<string, unknown> };
};

async function cancelReader(reader: ReadableStreamDefaultReader<Uint8Array> | undefined): Promise<void> {
  if (reader === undefined) return;
  try {
    await reader.cancel();
  } catch {
    return;
  }
}

async function readFrames(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  decoder: TextDecoder,
  count: number,
): Promise<SseFrame[]> {
  const frames: SseFrame[] = [];
  let buffer = '';
  while (frames.length < count) {
    const { value, done } = await reader.read();
    if (done) throw new Error('subscription stream closed before the expected frames');
    buffer += decoder.decode(value, { stream: true });
    let boundary: number;
    while ((boundary = buffer.indexOf('\n\n')) !== -1 && frames.length < count) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = frame.split('\n').find((line) => line.startsWith('data: '));
      if (data === undefined) continue;
      frames.push(JSON.parse(data.slice('data: '.length)) as SseFrame);
    }
  }
  return frames;
}

// A bearer-only probe for the resource endpoint: it answers with the HTTP status the guard chose.
async function resourceStatus(url: string, headers: Record<string, string>, uri: string): Promise<number> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      connection: 'close',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'resources/read', params: { uri } }),
  });
  return response.status;
}

function expectedError(id: number, text: string) {
  return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text }] } };
}

function expectedReply(id: number, text: string) {
  return { jsonrpc: '2.0', id, result: { isError: false, content: [{ type: 'text', text }] } };
}

type HarnessReply = {
  result: {
    isError: boolean;
    content: { type: string; text: string }[];
    structuredContent?: Record<string, unknown>;
  };
};

type ResourceReply = {
  result: {
    contents: { uri: string; mimeType?: string; text: string }[];
  };
};

type ResourcesReply = {
  result: {
    resources: { uri: string; name: string; description?: string }[];
  };
};

describe.skipIf(!canReachLoopback)('McpManager question calls over HTTP', () => {
  let root: string;
  let manager: McpManager;
  let managers: Managers;
  let tab: Tab;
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
    ({ managers, tab } = fixtureManagers(questions, root));
    manager = new McpManager(managers, root);
    await manager.ready;
    const available = manager.localLaunch();
    if (!available) throw new Error('expected a running MCP listener');
    launch = available;
  });

  afterEach(async () => {
    for (const { controller } of calls) controller.abort();
    questions.dispose();
    managers.models.dispose();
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

  function replaceModels(options: Omit<ModelCatalogManagerOptions, 'projectDir'>): void {
    managers.models.dispose();
    managers.models = new ModelCatalogManager(managers, { ...options, projectDir: root });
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

  it('returns runs: [] for an empty harness list', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const reply = await sendToolCall(
      { ...launch, token: scope }, 20, 'harness', { action: 'list' }, new AbortController().signal,
    );

    expect(reply).toMatchObject({ result: { isError: false, structuredContent: { runs: [] } } });
  });

  it('serves a harness launch with the same projection as text, then lists and reads the run', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = await sendToolCall(
      { ...launch, token: scope }, 21, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' },
      new AbortController().signal,
    );
    const launchResult = (launched as HarnessReply).result;
    expect(launchResult.isError).toBe(false);
    expect(launchResult.structuredContent).toMatchObject({ status: 'provisioning' });
    expect(JSON.parse(launchResult.content[0]!.text)).toEqual(launchResult.structuredContent);
    const runId = (launchResult.structuredContent as { runId: string }).runId;

    const listed = (await sendToolCall(
      { ...launch, token: scope }, 22, 'harness', { action: 'list' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runs = (listed.structuredContent as { runs: Record<string, unknown>[] }).runs;
    expect(runs.map((run) => run.runId)).toEqual([runId]);
    expect(Object.keys(runs[0]!).toSorted((a, b) => a.localeCompare(b)))
      .toEqual(['reason', 'runId', 'status', 'updatedAt']);

    const status = (await sendToolCall(
      { ...launch, token: scope }, 23, 'harness', { action: 'status', runId }, new AbortController().signal,
    ) as HarnessReply).result;
    expect(status.structuredContent).toEqual(runs[0]);
  });

  it('refuses a harness action missing its run id and an out-of-range result wait', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const missing = await sendToolCall(
      { ...launch, token: scope }, 24, 'harness', { action: 'status' }, new AbortController().signal,
    );
    expect(missing).toMatchObject(expectedError(24, `${REFUSAL_MESSAGES.invalid_request} ${HARNESS_ERROR.runId}`));

    const wait = await sendToolCall(
      { ...launch, token: scope }, 25, 'harness',
      { action: 'result', runId: 'run-1', waitMs: 30_001 },
      new AbortController().signal,
    );
    expect(wait).toMatchObject(expectedError(25, `${REFUSAL_MESSAGES.invalid_request} ${HARNESS_ERROR.waitMs}`));
  });

  it('refuses an unknown harness action as invalid_request through the advertised schema', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const reply = await sendToolCall(
      { ...launch, token: scope }, 26, 'harness', { action: 'stop' }, new AbortController().signal,
    );
    expect(reply).toMatchObject(expectedError(26, `${REFUSAL_MESSAGES.invalid_request} ${HARNESS_ERROR.action}`));
  });

  it.each([
    ['a launch with a string timeoutMs', { action: 'launch', harness: 'claude', command: 'go', timeoutMs: '1000' }, HARNESS_ERROR.launch],
    ['a launch with a numeric model', { action: 'launch', harness: 'claude', command: 'go', model: 5 }, HARNESS_ERROR.launch],
    ['a status with a numeric runId', { action: 'status', runId: 7 }, HARNESS_ERROR.runId],
    ['a send with a numeric message', { action: 'send', runId: 'run-1', message: 3 }, HARNESS_ERROR.message],
    ['a result with a string waitMs', { action: 'result', runId: 'run-1', waitMs: '5' }, HARNESS_ERROR.waitMs],
  ])('refuses %s as invalid_request through the advertised schema', async (_label, args, reason) => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const reply = await sendToolCall({ ...launch, token: scope }, 27, 'harness', args, new AbortController().signal);
    expect(reply).toMatchObject(expectedError(27, `${REFUSAL_MESSAGES.invalid_request} ${reason}`));
  });

  it('leaves a harness call with no action to the MCP layer input validation', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const reply = await sendToolCall({ ...launch, token: scope }, 28, 'harness', {}, new AbortController().signal);
    const text = (reply as { result: { content: { text: string }[] } }).result.content[0]?.text ?? '';
    expect(reply).toMatchObject({ result: { isError: true } });
    expect(text).toMatch(/^Input validation error: Invalid arguments for tool harness:/);
  });

  it('keeps a caller run reachable after its tab is renamed', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 30, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;
    tab.title = 'renamed-build';

    const listed = (await sendToolCall(
      { ...launch, token: scope }, 31, 'harness', { action: 'list' }, new AbortController().signal,
    ) as HarnessReply).result;
    expect((listed.structuredContent as { runs: { runId: string }[] }).runs.map((run) => run.runId))
      .toEqual([runId]);

    const status = (await sendToolCall(
      { ...launch, token: scope }, 32, 'harness', { action: 'status', runId }, new AbortController().signal,
    ) as HarnessReply).result;
    expect(status.isError).toBe(false);
    expect(status.structuredContent).toMatchObject({ runId });
  });

  it('reaches the ordinary tools with the shared token but refuses every delegation action', async () => {
    const ordinary = await sendToolCall(
      launch, 33, 'web',
      { action: 'search', query: 'IANA example domains', provider: 'local' },
      new AbortController().signal,
    );
    expect(ordinary).toMatchObject(
      expectedError(33, 'Web search: unknown provider "local" (available: auto, tavily, tinyfish).'),
    );

    const actions: [number, Record<string, unknown>, string][] = [
      [34, { action: 'list' }, REFUSAL_MESSAGES.invalid_state],
      [35, { action: 'launch', harness: 'claude', command: 'go' }, REFUSAL_MESSAGES.invalid_state],
      [36, { action: 'status', runId: 'run-1' }, REFUSAL_MESSAGES.run_not_found],
      [37, { action: 'result', runId: 'run-1' }, REFUSAL_MESSAGES.run_not_found],
      [38, { action: 'send', runId: 'run-1', message: 'more' }, REFUSAL_MESSAGES.run_not_found],
      [39, { action: 'answer', runId: 'run-1', questionId: 'q-1', answer: 'yes' }, REFUSAL_MESSAGES.run_not_found],
      [40, { action: 'cancel', runId: 'run-1' }, REFUSAL_MESSAGES.run_not_found],
      [41, { action: 'progress', runId: 'run-1', message: 'halfway' }, REFUSAL_MESSAGES.run_not_found],
      [42, { action: 'complete', runId: 'run-1', answer: 'done' }, REFUSAL_MESSAGES.run_not_found],
    ];
    for (const [id, args, message] of actions) {
      expect(await sendToolCall(launch, id, 'harness', args, new AbortController().signal))
        .toMatchObject(expectedError(id, message));
    }
  });

  it('refuses a revoked scoped bearer before dispatch and leaves another harness bearer working', async () => {
    const scope = makeToken();
    const other = makeToken();
    manager.registerScope(TAB, scope);
    manager.registerScope('review', other);
    manager.closeTab(TAB);

    expect(await bearerStatus(launch.url, { authorization: `Bearer ${scope}` })).toBe(401);
    expect(await bearerStatus(launch.url, { authorization: `Bearer ${other}` })).toBe(200);
  });

  it('starts a reused label with no runs and hides the old run from it', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 43, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;

    manager.closeTab(TAB);
    const replacement = { ...tab, runtime: { incarnation: 'build-again' } } as Tab;
    managers.tab.tabs[0] = replacement;
    const next = makeToken();
    manager.registerScope(TAB, next);

    const status = (await sendToolCall(
      { ...launch, token: next }, 44, 'harness', { action: 'status', runId }, new AbortController().signal,
    ) as HarnessReply).result;
    expect(status).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }],
    });

    const listed = (await sendToolCall(
      { ...launch, token: next }, 45, 'harness', { action: 'list' }, new AbortController().signal,
    ) as HarnessReply).result;
    expect(listed.structuredContent).toEqual({ runs: [] });
  });

  it('applies the existing bearer and origin rules to harness calls', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    expect(await bearerStatus(launch.url, {})).toBe(401);
    expect(await bearerStatus(launch.url, { authorization: 'Bearer wrong' })).toBe(401);
    expect(await bearerStatus(launch.url, {
      authorization: `Bearer ${scope}`,
      origin: 'https://evil.com',
    })).toBe(403);
    expect(await bearerStatus(launch.url, { authorization: `Bearer ${scope}` })).toBe(200);
  });

  it('serves the run resource with exactly the result action JSON for a settled run', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 50, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;
    await sendToolCall(
      { ...launch, token: scope }, 51, 'harness', { action: 'cancel', runId }, new AbortController().signal,
    );
    const result = (await sendToolCall(
      { ...launch, token: scope }, 52, 'harness', { action: 'result', runId }, new AbortController().signal,
    ) as HarnessReply).result;

    const resource = (await readResource(
      { ...launch, token: scope }, 53, runLink(runId), new AbortController().signal,
    )) as ResourceReply;

    expect(resource.result.contents).toHaveLength(1);
    expect(resource.result.contents[0]).toMatchObject({ uri: runLink(runId), mimeType: 'application/json' });
    expect(resource.result.contents[0]?.text).toBe(result.content[0]?.text);
    expect(JSON.parse(resource.result.contents[0]!.text)).toMatchObject({
      runId, status: 'cancelled', runLink: runLink(runId),
    });
  });

  it('serves the same run resource shape for an opted-out run', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 54, 'harness',
      { action: 'launch', harness: 'claude', command: 'go', events: false }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;
    await sendToolCall(
      { ...launch, token: scope }, 55, 'harness', { action: 'cancel', runId }, new AbortController().signal,
    );
    const result = (await sendToolCall(
      { ...launch, token: scope }, 56, 'harness', { action: 'result', runId }, new AbortController().signal,
    ) as HarnessReply).result;
    const resource = (await readResource(
      { ...launch, token: scope }, 57, runLink(runId), new AbortController().signal,
    )) as ResourceReply;

    expect(resource.result.contents).toHaveLength(1);
    expect(resource.result.contents[0]?.text).toBe(result.content[0]?.text);
    const keys = Object.keys(JSON.parse(resource.result.contents[0]!.text));
    expect(keys).toEqual(Object.keys(JSON.parse(result.content[0]!.text)));
    expect(keys).not.toContain('events');
    expect(keys).not.toContain('eventsOff');
  });

  it('keeps the run resource readable after the child tab closes', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const child = {
      label: 'child',
      dotColor: '#fff',
      workspaceDir: root,
      runtime: { incarnation: 'child-incarnation' },
    } as Tab;
    managers.tab.tabs.push(child);
    let background: BackgroundLaunch | undefined;
    vi.mocked(managers.harness.openDelegated).mockImplementation((_launch, _invocation, report) => {
      background = report;
      report.report({ type: 'tab', label: 'child' });
      report.report({ type: 'started', label: 'child', ptyId: 'child-pty' });
    });

    const launched = (await sendToolCall(
      { ...launch, token: scope }, 54, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;
    await vi.waitFor(() => { expect(background).toBeDefined(); });

    background!.report({ type: 'closed', label: 'child' });
    managers.tab.tabs.splice(managers.tab.tabs.indexOf(child), 1);

    const resource = (await readResource(
      { ...launch, token: scope }, 55, runLink(runId), new AbortController().signal,
    )) as ResourceReply;
    expect(JSON.parse(resource.result.contents[0]!.text)).toMatchObject({
      runId, status: 'cancelled', reason: 'Child tab closed.',
    });
  });

  it('refuses the run resource after the caller session ends', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 56, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;
    await sendToolCall(
      { ...launch, token: scope }, 57, 'harness', { action: 'cancel', runId }, new AbortController().signal,
    );

    manager.closeTab(TAB);
    await Promise.resolve();
    managers.tab.tabs[0] = { ...tab, runtime: { incarnation: 'build-again' } } as Tab;
    const next = makeToken();
    manager.registerScope(TAB, next);

    const resource = (await readResource(
      { ...launch, token: next }, 58, runLink(runId), new AbortController().signal,
    )) as ResourceReply;
    expect(resource.result.contents[0]).toMatchObject({
      text: REFUSAL_MESSAGES.run_not_found, mimeType: 'text/plain',
    });
  });

  it('returns the same run_not_found text for another session as for a missing run', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 59, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;
    managers.tab.tabs.push({
      label: 'review',
      dotColor: '#fff',
      workspaceDir: root,
      runtime: { incarnation: 'review-incarnation' },
    } as Tab);
    const other = makeToken();
    manager.registerScope('review', other);

    const foreign = (await readResource(
      { ...launch, token: other }, 60, runLink(runId), new AbortController().signal,
    )) as ResourceReply;
    const missing = (await readResource(
      { ...launch, token: other }, 61, runLink('missing'), new AbortController().signal,
    )) as ResourceReply;

    expect(foreign.result.contents[0]?.text).toBe(REFUSAL_MESSAGES.run_not_found);
    expect(foreign.result.contents[0]?.text).toBe(missing.result.contents[0]?.text);
    expect(foreign.result.contents[0]?.mimeType).toBe('text/plain');
    expect(missing.result.contents[0]?.mimeType).toBe('text/plain');
  });

  it('refuses an existing run resource when no caller identity resolves', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 62, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;

    const owner = (await readResource(
      { ...launch, token: scope }, 63, runLink(runId), new AbortController().signal,
    )) as ResourceReply;
    expect(owner.result.contents[0]).toMatchObject({ mimeType: 'application/json' });
    expect(JSON.parse(owner.result.contents[0]!.text)).toMatchObject({ runId });

    const ghost = makeToken();
    manager.registerScope('ghost', ghost);
    const serverWide = (await readResource(
      launch, 64, runLink(runId), new AbortController().signal,
    )) as ResourceReply;
    const noLiveTab = (await readResource(
      { ...launch, token: ghost }, 65, runLink(runId), new AbortController().signal,
    )) as ResourceReply;

    expect(serverWide.result.contents[0]).toMatchObject({
      text: REFUSAL_MESSAGES.run_not_found, mimeType: 'text/plain',
    });
    expect(noLiveTab.result.contents[0]).toMatchObject({
      text: REFUSAL_MESSAGES.run_not_found, mimeType: 'text/plain',
    });
  });

  it('applies the existing bearer and origin rules to the run resource', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const uri = runLink('run-1');

    expect(await resourceStatus(launch.url, {}, uri)).toBe(401);
    expect(await resourceStatus(launch.url, { authorization: 'Bearer wrong' }, uri)).toBe(401);
    expect(await resourceStatus(launch.url, {
      authorization: `Bearer ${scope}`,
      origin: 'https://evil.com',
    }, uri)).toBe(403);
    expect(await resourceStatus(launch.url, { authorization: `Bearer ${scope}` }, uri)).toBe(200);
  });

  it('applies the existing bearer and origin rules to the catalog resource', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const snapshot = managers.models.snapshot();
    const views = [
      { uri: CATALOG_RESOURCE_URI, catalog: snapshot },
      { uri: harnessCatalogUri('claude'), catalog: { claude: snapshot.claude ?? [] } },
    ];

    for (const { uri, catalog } of views) {
      expect(await resourceStatus(launch.url, {}, uri)).toBe(401);
      expect(await resourceStatus(launch.url, { authorization: 'Bearer wrong' }, uri)).toBe(401);
      expect(await resourceStatus(launch.url, {
        authorization: `Bearer ${scope}`,
        origin: 'https://evil.com',
      }, uri)).toBe(403);
      expect(await resourceStatus(launch.url, { authorization: `Bearer ${scope}` }, uri)).toBe(200);

      for (const [index, bearer] of [launch, { ...launch, token: scope }].entries()) {
        const reply = await readResource(bearer, 70 + index, uri, new AbortController().signal) as ResourceReply;
        expect(reply.result.contents).toEqual([{
          uri, mimeType: 'application/json', text: encodeModelCatalog(catalog),
        }]);
      }
    }
  });

  it('applies the existing bearer and origin rules to the roles resources', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    writeProjectRoles(root, {
      review: { description: 'Second pair of eyes.', entries: [], commands: ['file read'] },
    });
    const expected = readRolesListing(managers);
    const [role] = parseRolesListing(expected);
    const [entry] = roleListEntries(parseRolesListing(expected));
    expect(role).toBeDefined();
    expect(entry).toBeDefined();

    expect(await resourceStatus(launch.url, {}, ROLES_RESOURCE_URI)).toBe(401);
    expect(await resourceStatus(launch.url, { authorization: 'Bearer wrong' }, ROLES_RESOURCE_URI)).toBe(401);
    expect(await resourceStatus(launch.url, {
      authorization: `Bearer ${scope}`,
      origin: 'https://evil.com',
    }, ROLES_RESOURCE_URI)).toBe(403);

    for (const [index, bearer] of [launch, { ...launch, token: scope }].entries()) {
      const reply = await readResource(bearer, 76 + index, ROLES_RESOURCE_URI, new AbortController().signal) as ResourceReply;
      expect(reply.result.contents).toEqual([{
        uri: ROLES_RESOURCE_URI, mimeType: 'application/json', text: expected,
      }]);

      const listed = await listResources(bearer, 78 + index, new AbortController().signal) as ResourcesReply;
      expect(listed.result.resources).toContainEqual(expect.objectContaining({
        uri: ROLES_RESOURCE_URI, name: 'roles',
      }));
      expect(listed.result.resources).toContainEqual(expect.objectContaining({
        uri: entry!.uri, name: role!.name, description: role!.description,
      }));
    }

    const perRole = await readResource(
      launch, 80, entry!.uri, new AbortController().signal,
    ) as ResourceReply;
    expect(perRole.result.contents).toEqual([{
      uri: entry!.uri,
      mimeType: 'application/json',
      text: JSON.stringify({ roles: [role] }, null, 2),
    }]);
  });

  it('serves a fresh roles listing after the project roles file changes, and an empty listing for an empty file', async () => {
    writeProjectRoles(root, {
      reviewer: { description: 'First description.', entries: [], commands: ['file read'] },
    });

    const first = await readResource(
      launch, 81, ROLES_RESOURCE_URI, new AbortController().signal,
    ) as ResourceReply;
    expect(first.result.contents).toEqual([{
      uri: ROLES_RESOURCE_URI,
      mimeType: 'application/json',
      text: readRolesListing(managers),
    }]);
    expect(JSON.parse(first.result.contents[0]!.text)).toEqual({
      roles: [{
        name: 'reviewer', description: 'First description.', models: [], commands: ['file read'],
      }],
    });

    const listed = await listResources(launch, 82, new AbortController().signal) as ResourcesReply;
    expect(listed.result.resources).toContainEqual(expect.objectContaining({
      uri: `${ROLES_RESOURCE_URI}/reviewer`, name: 'reviewer', description: 'First description.',
    }));

    writeProjectRoles(root, {});

    const empty = await readResource(
      launch, 83, ROLES_RESOURCE_URI, new AbortController().signal,
    ) as ResourceReply;
    expect(empty.result.contents[0]!.text).toBe(JSON.stringify({ roles: [] }, null, 2));
    expect(JSON.parse(empty.result.contents[0]!.text)).toEqual({ roles: [] });

    const emptyListed = await listResources(launch, 84, new AbortController().signal) as ResourcesReply;
    expect(emptyListed.result.resources.filter((resource) => resource.uri.startsWith(`${ROLES_RESOURCE_URI}/`)))
      .toEqual([]);

    writeProjectRoles(root, {
      reviewer: { description: 'Changed description.', entries: [], commands: ['file read'] },
    });

    const changed = await readResource(
      launch, 85, ROLES_RESOURCE_URI, new AbortController().signal,
    ) as ResourceReply;
    expect(JSON.parse(changed.result.contents[0]!.text)).toEqual({
      roles: [{
        name: 'reviewer', description: 'Changed description.', models: [], commands: ['file read'],
      }],
    });
  });

  it('serves a Delete through the catalog resource and refuses the deleted model at launch', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    const uri = harnessCatalogUri('claude');
    const original: ModelCatalog = { claude: [{ id: 'kept' }, { id: 'gone' }] };
    seedCatalog(root, original);
    managers.models.reload();

    const before = await readResource(
      { ...launch, token: scope }, 72, uri, new AbortController().signal,
    ) as ResourceReply;
    expect(JSON.parse(before.result.contents[0]!.text)).toEqual(original);

    expect(await managers.models.delete('claude', 'gone')).toBeUndefined();

    const after = await readResource(
      { ...launch, token: scope }, 73, uri, new AbortController().signal,
    ) as ResourceReply;
    expect(JSON.parse(after.result.contents[0]!.text)).toEqual({
      claude: [{ id: 'kept' }, { id: 'gone', disabled: true, hidden: true }],
    });

    const refused = await sendToolCall(
      { ...launch, token: scope }, 74, 'harness',
      { action: 'launch', harness: 'claude', command: 'go', model: 'gone' },
      new AbortController().signal,
    );
    expect(refused).toMatchObject(
      expectedError(74, 'Invalid harness request. Unknown model for harness "claude".'),
    );

    const admitted = await sendToolCall(
      { ...launch, token: scope }, 75, 'harness',
      { action: 'launch', harness: 'claude', command: 'go', model: 'kept' },
      new AbortController().signal,
    );
    expect(admitted).toMatchObject({ result: { isError: false, structuredContent: { status: 'provisioning' } } });
  }, 30_000);

  it('streams catalog resource updates from the running local listener', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);

    const fullUri = CATALOG_RESOURCE_URI;
    const changingUri = harnessCatalogUri('claude');
    const unchangedUri = harnessCatalogUri('codex');
    seedCatalog(root, { claude: [{ id: 'kept' }, { id: 'changing' }], codex: [{ id: 'other' }] });
    managers.models.reload();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await fetch(launch.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
          authorization: `Bearer ${scope}`,
          'mcp-protocol-version': MODERN_PROTOCOL_VERSION,
          'mcp-method': 'subscriptions/listen',
        },
        body: JSON.stringify({
          jsonrpc: '2.0', id: 80, method: 'subscriptions/listen',
          params: {
            _meta: modernMeta('catalog-listener-test'),
            notifications: {
              resourceSubscriptions: [fullUri, changingUri, unchangedUri],
              resourcesListChanged: true,
            },
          },
        }),
        signal: controller.signal,
      });
      expect(response.status).toBe(200);
      if (response.body === null) throw new Error('expected a subscription stream');
      reader = response.body.getReader();
      const decoder = new TextDecoder();
      const ackFrames = await readFrames(reader, decoder, 1);
      const ack = ackFrames[0];
      expect(ack).toMatchObject({
        method: 'notifications/subscriptions/acknowledged',
        params: {
          notifications: {
            resourceSubscriptions: [fullUri, changingUri, unchangedUri],
            resourcesListChanged: true,
          },
        },
      });

      seedCatalog(root, { claude: [{ id: 'kept' }, { id: 'changed' }], codex: [{ id: 'other' }] });
      managers.models.reload();
      const first = await readFrames(reader, decoder, 2);
      expect(first.map((frame) => [frame.method, frame.params?.uri])).toEqual([
        ['notifications/resources/updated', fullUri],
        ['notifications/resources/updated', changingUri],
      ]);

      seedCatalog(root, {
        claude: [{ id: 'kept' }, { id: 'changed' }],
        codex: [{ id: 'other' }],
        gemini: [{ id: 'new' }],
      });
      managers.models.reload();
      const second = await readFrames(reader, decoder, 2);
      expect(second.map((frame) => frame.method)).toEqual([
        'notifications/resources/updated',
        'notifications/resources/list_changed',
      ]);
      expect(second[0]?.params?.uri).toBe(fullUri);
    } finally {
      clearTimeout(timeout);
      controller.abort();
      await cancelReader(reader);
    }
  });

  it('publishes no update to a subscribed run link when the run settles', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    seedCatalog(root, { claude: [{ id: 'kept' }] });
    managers.models.reload();
    const launched = (await sendToolCall(
      { ...launch, token: scope }, 90, 'harness',
      { action: 'launch', harness: 'claude', command: 'go' }, new AbortController().signal,
    ) as HarnessReply).result;
    const runId = (launched.structuredContent as { runId: string }).runId;
    const subscriptions = [runLink(runId), CATALOG_RESOURCE_URI];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await fetch(launch.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
          authorization: `Bearer ${scope}`,
          'mcp-protocol-version': MODERN_PROTOCOL_VERSION,
          'mcp-method': 'subscriptions/listen',
        },
        body: JSON.stringify({
          jsonrpc: '2.0', id: 91, method: 'subscriptions/listen',
          params: {
            _meta: modernMeta('run-subscription-test'),
            notifications: { resourceSubscriptions: subscriptions },
          },
        }),
        signal: controller.signal,
      });
      expect(response.status).toBe(200);
      if (response.body === null) throw new Error('expected a subscription stream');
      reader = response.body.getReader();
      const decoder = new TextDecoder();
      const [ack] = await readFrames(reader, decoder, 1);
      expect(ack).toMatchObject({
        method: 'notifications/subscriptions/acknowledged',
        params: { notifications: { resourceSubscriptions: subscriptions } },
      });

      const cancelled = (await sendToolCall(
        { ...launch, token: scope }, 92, 'harness', { action: 'cancel', runId }, new AbortController().signal,
      ) as HarnessReply).result;
      expect(cancelled.structuredContent).toMatchObject({ runId, status: 'cancelled' });

      seedCatalog(root, { claude: [{ id: 'kept' }, { id: 'added' }] });
      managers.models.reload();
      const [next] = await readFrames(reader, decoder, 1);
      expect([next?.method, next?.params?.uri]).toEqual(['notifications/resources/updated', CATALOG_RESOURCE_URI]);
    } finally {
      clearTimeout(timeout);
      controller.abort();
      await cancelReader(reader);
    }
  });

  it('reads a refreshed catalog through the existing listener', async () => {
    const scope = makeToken();
    manager.registerScope(TAB, scope);
    replaceModels({
      providers: {
        claude: async () => ({ status: 'ok', records: [{ id: 'refreshed-claude' }] }),
        codex: async () => ({ status: 'skipped', reason: 'not installed' }),
        opencode: async () => ({ status: 'skipped', reason: 'not installed' }),
      },
    });
    expect(managers.models.isKnownModel('claude', 'refreshed-claude')).toBe(false);

    await managers.models.refresh();

    const reply = await readResource(
      { ...launch, token: scope }, 76, harnessCatalogUri('claude'), new AbortController().signal,
    ) as ResourceReply;
    expect(JSON.parse(reply.result.contents[0]!.text)).toEqual({ claude: [{ id: 'refreshed-claude' }] });
    expect(managers.models.isKnownModel('claude', 'refreshed-claude')).toBe(true);
  });
});

describe('the local listener catalog reader', () => {
  it('serves the live local catalog without a socket', async () => {
    let captured: McpHttpHandler | undefined;
    const fakeServer = {
      once: vi.fn(),
      off: vi.fn(),
      listen: (_port: number, _host: string, callback?: () => void) => { callback?.(); },
      address: () => ({ port: 51_681 }),
      close: vi.fn(),
      listening: true,
    } as unknown as Server;
    vi.resetModules();
    vi.doMock('./listener.js', async (importOriginal) => {
      const original = await importOriginal<typeof ListenerModule>();
      return {
        ...original,
        createMcpServer: (handler: McpHttpHandler) => { captured = handler; return fakeServer; },
      };
    });

    const root = mkdtempSync(path.join(tmpdir(), 'janus-mcp-catalog-reader-'));
    try {
      const { McpManager: freshManager } = await import('./manager.js');
      const { managers } = fixtureManagers(new Questions(), root);
      seedCatalog(root, { claude: [{ id: 'first-model' }] });
      managers.models.reload();
      const manager = new freshManager(managers, root);
      await manager.ready;
      if (captured === undefined) throw new Error('expected the listener handler');

      const read = async (): Promise<unknown> => {
        const response = await captured!.fetch(new Request('http://localhost/mcp', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            'mcp-protocol-version': '2025-11-25',
          },
          body: JSON.stringify({
            jsonrpc: '2.0', id: 1, method: 'resources/read',
            params: { uri: harnessCatalogUri('claude') },
          }),
        }));
        expect(response.status).toBe(200);
        const body = await response.text();
        const data = body.split('\n').find((line) => line.startsWith('data: '));
        if (data === undefined) throw new Error('expected a JSON-RPC response');
        return JSON.parse(data.slice('data: '.length));
      };

      const expectedUri = harnessCatalogUri('claude');
      expect(await read()).toEqual({
        jsonrpc: '2.0', id: 1,
        result: { contents: [{
          uri: expectedUri, mimeType: 'application/json',
          text: encodeModelCatalog({ claude: [{ id: 'first-model' }] }),
        }] },
      });

      seedCatalog(root, { claude: [{ id: 'second-model' }] });
      managers.models.reload();
      expect(await read()).toEqual({
        jsonrpc: '2.0', id: 1,
        result: { contents: [{
          uri: expectedUri, mimeType: 'application/json',
          text: encodeModelCatalog({ claude: [{ id: 'second-model' }] }),
        }] },
      });

      managers.models.dispose();
      manager.dispose();
    } finally {
      vi.doUnmock('./listener.js');
      rmSync(root, { recursive: true, force: true });
    }
  });
});
