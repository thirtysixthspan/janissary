import type * as Crypto from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type * as Http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allocateBrowserPorts, reserveReachablePort } from '../../browser/e2e/ports.js';
import { messageBus } from '../../bus.js';
import type { OpenCodeApiResult, OpenCodeApiRunner } from '../../harness/delegation/opencode-api.js';
import { initMemoryDirectory } from '../../memory/directory.js';
import { FILE_UNAUTHORIZED } from '../../mcp/file/executor.js';
import { EDIT_TOOL, OPEN_TOOL } from '../../mcp/file/tools.js';
import type * as HandlerModule from '../../mcp/handler.js';
import { validateQuestionArgs } from '../../mcp/question-tool.js';
import type { RolesSource } from '../../mcp/roles-resource.js';
import type { ToolExecutor } from '../../mcp/tools.js';
import { BUNDLED_MODEL_CATALOG, encodeModelCatalog, type ModelCatalog } from '../../models/catalog-file.js';
import { rpc } from '../../mcp/http.test.fixture.js';
import { WEB_CANCELLED } from '../../mcp/web-executor.js';
import type { ProjectTokens } from '../../project/tokens.js';
import { spawnPty } from '../../pty.js';
import { BROWSER_PORT_BAND_FIRST, isBrowserBandPort } from '../../sandbox/browser/ports.js';
import type { WebFetchCommand } from '../../web/fetch/command.js';
import { webProviderRegistry } from '../../web/providers/default-registry.js';
import type { WebSearchCommand } from '../../web/search/command.js';
import type { WebSearchDeps } from '../../web/search/search.js';
import type * as FetchModule from '../../web/fetch/fetch.js';
import type * as SearchModule from '../../web/search/search.js';
import { decodeFrame, encodeFrame } from '../protocol.js';
import type { ClientFrame, ServerFrame } from '../protocol-frames.js';
import { FarSideMcp } from './mcp.js';
import { RemoteProcesses } from './processes/index.js';
import type { HarnessDetection } from './processes/detect.js';
import { RemoteDelegation } from './delegation/index.js';

// The far side's endpoint is exercised through the executor the real handler factory is handed.
// Only the HTTP listener and the PTY are faked: guard, token minting, the relay and the pending map
// are the ones production uses, with a fake `send` standing in for the session's framed transport.
const mcpMock = vi.hoisted(() => ({
  executor: undefined as ToolExecutor | undefined,
  readRun: undefined as ((runId: string, identity?: { sourceId: string; incarnation?: string }) => { text: string; isError: boolean }) | undefined,
  readCatalog: undefined as (() => ModelCatalog) | undefined,
  roles: undefined as RolesSource | undefined,
  fetch: undefined as ((request: Request, options?: { authInfo?: { sourceId?: string } }) => Promise<Response>) | undefined,
  close: vi.fn(async () => {}),
  notify: { resourceUpdated: vi.fn(), resourcesChanged: vi.fn() },
}));
const httpMock = vi.hoisted(() => ({
  server: {
    listening: true,
    listen: vi.fn(),
    close: vi.fn(),
    on: vi.fn((event: string, handler: () => void) => { if (event === 'listening') handler(); }),
  },
  createServer: vi.fn(),
}));

const cryptoMock = vi.hoisted(() => ({
  randomInt: undefined as ((min: number, max: number) => number) | undefined,
}));
vi.mock('node:http', async (importOriginal) => {
  const actual = await importOriginal<typeof Http>();
  httpMock.createServer.mockImplementation(() => httpMock.server);
  return { ...actual, createServer: httpMock.createServer };
});
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof Crypto>();
  return {
    ...actual,
    randomInt: (min: number, max: number) => cryptoMock.randomInt?.(min, max) ?? actual.randomInt(min, max),
  };
});
vi.mock('../../mcp/handler.js', () => ({
  createHandler: (
    executor: ToolExecutor,
    _incarnationOf?: unknown,
    readRun?: typeof mcpMock.readRun,
    readCatalog?: typeof mcpMock.readCatalog,
    roles?: typeof mcpMock.roles,
  ) => {
    mcpMock.executor = executor;
    mcpMock.readRun = readRun;
    mcpMock.readCatalog = readCatalog;
    mcpMock.roles = roles;
    return { fetch: mcpMock.fetch, close: mcpMock.close, notify: mcpMock.notify };
  },
}));
vi.mock('../../pty.js');

const webMocks = vi.hoisted(() => ({
  runWebFetch: vi.fn(),
  runWebSearch: vi.fn(),
}));
vi.mock('../../web/fetch/fetch.js', async (importOriginal) => {
  const original = await importOriginal<typeof FetchModule>();
  return { ...original, runWebFetch: webMocks.runWebFetch };
});
vi.mock('../../web/search/search.js', async (importOriginal) => {
  const original = await importOriginal<typeof SearchModule>();
  return { ...original, runWebSearch: webMocks.runWebSearch };
});
const ttsMocks = vi.hoisted(() => ({ runTts: vi.fn() }));
vi.mock('../../tts/run.js', () => ({ runTts: ttsMocks.runTts }));

const ARGS = { tab: 'build', kind: 'ask', question: 'Ship it?' };
const WORKSPACE = '/remote/workspace';
const LOCAL_TOKEN = 'local-persisted-token';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let send: ReturnType<typeof vi.fn>;

function relayedCalls(): Array<Extract<ServerFrame, { type: 'mcp-call' }>> {
  return send.mock.calls.map(([sent]) => sent).filter(
    (frame): frame is Extract<ServerFrame, { type: 'mcp-call' }> => frame.type === 'mcp-call',
  );
}

function cancelFrames(): Array<Extract<ServerFrame, { type: 'mcp-cancel' }>> {
  return send.mock.calls.map(([sent]) => sent).filter(
    (sent): sent is Extract<ServerFrame, { type: 'mcp-cancel' }> => sent.type === 'mcp-cancel',
  );
}

function spawnHarness(mcp: boolean, env?: Record<string, string>, memory?: boolean): RemoteProcesses {
  const processes = new RemoteProcesses(send, '/remote/workspace', 'build');
  processes.spawn({
    type: 'spawn', id: 'r1', program: 'opencode', command: 'opencode', mode: 'pty',
    harness: 'opencode', cols: 80, rows: 24, ...(mcp && { mcp: true }), ...(env && { env }),
    ...(memory !== undefined && { memory }),
  });
  return processes;
}

function relayedCall() {
  const frame = send.mock.calls.map(([sent]) => sent).find((sent) => sent.type === 'mcp-call');
  if (frame === undefined || frame.type !== 'mcp-call') throw new Error('expected an mcp-call');
  return frame;
}

function relayedRoles(): RolesSource {
  const roles = mcpMock.roles;
  if (roles === undefined) throw new Error('expected a relayed roles source');
  return roles;
}

function endpointListener(): Http.RequestListener {
  const listener = httpMock.createServer.mock.calls[0]?.[0];
  if (listener === undefined) throw new Error('expected an MCP listener');
  return listener as Http.RequestListener;
}

async function callEndpoint(listener: Http.RequestListener, token: string): Promise<number> {
  let status = 0;
  const req = {
    method: 'POST', url: '/mcp',
    headers: { host: '127.0.0.1:1234', 'content-type': 'application/json', authorization: `Bearer ${token}` },
    async *[Symbol.asyncIterator]() {},
  } as never;
  const res = {
    writeHead(code: number) { status = code; },
    write: vi.fn(),
    end: vi.fn(),
    on: vi.fn(),
    destroyed: false,
  } as never;

  listener(req, res);
  await vi.advanceTimersByTimeAsync(0);
  return status;
}

function spawnFrame(id: string): Extract<ClientFrame, { type: 'spawn' }> {
  return {
    type: 'spawn', id, program: 'opencode', command: 'opencode', mode: 'pty',
    harness: 'opencode', cols: 80, rows: 24, mcp: true,
  };
}

function harnessToken(index: number): string {
  const env = vi.mocked(spawnPty).mock.calls[index]?.[7] as Record<string, string> | undefined;
  const token = env?.JANISSARY_MCP_TOKEN;
  if (token === undefined) throw new Error('expected a minted MCP token');
  return token;
}

beforeEach(() => {
  vi.useFakeTimers();
  send = vi.fn();
  mcpMock.executor = undefined;
  mcpMock.readRun = undefined;
  mcpMock.readCatalog = undefined;
  mcpMock.roles = undefined;
  mcpMock.fetch = vi.fn(async () => new Response('ok', { status: 200 }));
  mcpMock.notify.resourceUpdated.mockClear();
  mcpMock.notify.resourcesChanged.mockClear();
  httpMock.createServer.mockClear();
  httpMock.server.listen.mockClear();
  httpMock.server.close.mockClear();
  httpMock.server.on.mockClear();
  vi.mocked(spawnPty).mockReset().mockReturnValue({
    id: 'pty1', program: 'opencode', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
  });
  webMocks.runWebFetch.mockReset().mockResolvedValue({ kind: 'ok', text: 'fetch text' });
  webMocks.runWebSearch.mockReset().mockResolvedValue({ kind: 'ok', text: 'search text' });
  ttsMocks.runTts.mockReset().mockResolvedValue({ kind: 'ok', text: 'Wrote /remote/workspace/.janissary/tts/clip.wav (0.72 s).' });
});

afterEach(() => { vi.useRealTimers(); });

describe('the far-side MCP endpoint', () => {
  it('relays a question as mcp-call and settles it when mcp-result arrives', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');

    const answer = executor('question', ARGS, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);

    const frame = relayedCall();
    expect(frame.tool).toBe('question');
    const wire = decodeFrame(encodeFrame(frame));
    assert(wire.type === 'mcp-call', 'expected an mcp-call');
    expect(JSON.parse(wire.args)).toEqual(ARGS);
    expect(httpMock.server.listen).toHaveBeenCalledWith(expect.any(Number), '127.0.0.1');
    expect(processes.mcpPendingCalls()).toEqual([frame.call]);

    processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'yes', isError: false });
    await expect(answer).resolves.toEqual({ text: 'yes', isError: false });
    expect(processes.mcpPendingCalls()).toEqual([]);
    expect(cancelFrames()).toEqual([{ type: 'mcp-cancel', call: frame.call, received: true }]);
  });

  it.each([
    { tool: OPEN_TOOL, args: { path: 'notes.md' } },
    { tool: EDIT_TOOL, args: { path: 'notes.md', line: 2 } },
  ])('relays a $tool call with the matched launch identity', async ({ tool, args }) => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    await vi.advanceTimersByTimeAsync(0);

    const answered = executor(tool, args, new AbortController().signal, { sourceId: 'r1' });
    await vi.advanceTimersByTimeAsync(0);

    const frame = relayedCall();
    expect(frame.tool).toBe(tool);
    expect(frame.sourceId).toBe('r1');
    expect(frame.fileTool).toBe(true);
    const wire = decodeFrame(encodeFrame(frame));
    assert(wire.type === 'mcp-call', 'expected an mcp-call');
    expect(JSON.parse(wire.args)).toEqual(args);
    expect(processes.mcpPendingCalls()).toEqual([frame.call]);

    processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'Opened notes.md in Janissary.', isError: false });
    await expect(answered).resolves.toEqual({ text: 'Opened notes.md in Janissary.', isError: false });
  });

  it.each([
    ['the shared endpoint bearer', undefined],
    ['an unregistered launch identity', { sourceId: 'other' }],
  ])('refuses a file call made with %s without relaying it', async (_label, identity) => {
    spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    await vi.advanceTimersByTimeAsync(0);

    await expect(executor(OPEN_TOOL, { path: 'notes.md' }, new AbortController().signal, identity))
      .rejects.toThrow(FILE_UNAUTHORIZED);
    expect(relayedCalls()).toEqual([]);
  });

  it.each([
    {
      tab: 'build', kind: 'choose', question: 'Which approach should we take?',
      options: [
        { label: 'Incremental rollout', description: 'Ship in small steps' },
        { label: 'Full rewrite', description: 'Replace in one pass' },
      ],
      defaultOption: 'Incremental rollout',
    },
    {
      tab: 'build', kind: 'pick', question: 'Which sections should the plan cover?',
      options: [{ label: 'Intro' }, { label: 'Conclusion' }, { label: 'Tests' }],
      defaultOptions: ['Intro'],
      max: 2,
    },
  ])('relays a validated $kind question in the tool argument shape the local side accepts', async (example) => {
    spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    const validated = validateQuestionArgs(example);
    assert(!('error' in validated), JSON.stringify(validated));

    void executor('question', example, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);

    const wire = decodeFrame(encodeFrame(relayedCall()));
    assert(wire.type === 'mcp-call', 'expected an mcp-call');
    const relayed = JSON.parse(wire.args) as Record<string, unknown>;
    expect(relayed).toEqual(example);
    expect(validateQuestionArgs(relayed)).toEqual(validated);
  });

  it('withholds the MCP address until the endpoint is listening', async () => {
    let listening!: () => void;
    httpMock.server.on.mockImplementationOnce(() => {});
    httpMock.server.on.mockImplementationOnce((_event: string, handler: () => void) => { listening = handler; });

    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    let published: string | undefined;
    const launching = (async () => { const launched = await mcp.launch(); published = launched.url; })();
    await Promise.resolve();

    expect(published).toBeUndefined();
    listening();
    await launching;
    expect(published).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    mcp.dispose();
  });

  it('mints its own token that matches nothing the spawn frame carried', async () => {
    spawnHarness(true, {
      JANISSARY_MCP_TOKEN: LOCAL_TOKEN,
      JANISSARY_MCP_URL: 'http://127.0.0.1:1/mcp',
      LOCAL_SECRET: LOCAL_TOKEN,
    });
    await vi.advanceTimersByTimeAsync(0);
    const env = vi.mocked(spawnPty).mock.calls[0]?.[7] as Record<string, string>;

    expect(env.JANISSARY_MCP_TOKEN).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(env.JANISSARY_MCP_TOKEN).not.toBe(LOCAL_TOKEN);
    expect(env.JANISSARY_MCP_URL).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    expect(env.JANISSARY_MCP_URL).not.toBe('http://127.0.0.1:1/mcp');
    expect(env.JANISSARY_TAB).toBe('build');
  });

  it('mints a distinct scoped bearer for every launch and keeps the endpoint token', async () => {
    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    try {
      const first = await mcp.launch('r1');
      const second = await mcp.launch('r2');

      expect(first.scope).toMatch(/^[A-Za-z0-9_-]{32}$/);
      expect(second.scope).toMatch(/^[A-Za-z0-9_-]{32}$/);
      expect(first.scope).not.toBe(second.scope);
      expect(first.token).toBe(second.token);
      expect(first.token).not.toBe(first.scope);
      expect(await callEndpoint(endpointListener(), first.token)).toBe(200);
    } finally {
      mcp.dispose();
    }
  });

  it('registers a supplied scoped credential and revokes it with its process', async () => {
    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    try {
      const launch = await mcp.launch('r1', false, 'recorded-scope');
      expect(launch.scope).toBe('recorded-scope');
      expect(await callEndpoint(endpointListener(), 'recorded-scope')).toBe(200);

      mcp.revoke('r1');
      expect(await callEndpoint(endpointListener(), 'recorded-scope')).toBe(401);
      expect(await callEndpoint(endpointListener(), launch.token)).toBe(200);
    } finally {
      mcp.dispose();
    }
  });

  it('gives each harness in one session its own scoped credential in the spawn environment', async () => {
    const processes = new RemoteProcesses(send, '/remote/workspace', 'build');
    processes.spawn(spawnFrame('r1'));
    processes.spawn(spawnFrame('r2'));
    await vi.advanceTimersByTimeAsync(0);

    expect(harnessToken(0)).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(harnessToken(1)).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(harnessToken(0)).not.toBe(harnessToken(1));
  });

  it('refuses a released credential while the endpoint and a sibling still work', async () => {
    const processes = new RemoteProcesses(send, '/remote/workspace', 'build');
    processes.spawn(spawnFrame('r1'));
    processes.spawn(spawnFrame('r2'));
    await vi.advanceTimersByTimeAsync(0);
    const first = harnessToken(0);
    const second = harnessToken(1);
    const listener = endpointListener();

    expect(await callEndpoint(listener, first)).toBe(200);
    expect(await callEndpoint(listener, second)).toBe(200);

    const handlers = vi.mocked(spawnPty).mock.calls[0]?.[3] as { onExit: (id: string, code: number) => void };
    handlers.onExit('r1', 0);

    expect(await callEndpoint(listener, first)).toBe(401);
    expect(await callEndpoint(listener, second)).toBe(200);

    processes.killAll();
    expect(await callEndpoint(listener, second)).toBe(401);
  });

  it('creates no endpoint and relays nothing for a spawn without mcp', () => {
    const processes = spawnHarness(false);

    expect(httpMock.createServer).not.toHaveBeenCalled();
    expect(mcpMock.executor).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(processes.states()).toHaveLength(1);
  });

  it('returns a launch with no memory key unless memory is requested', async () => {
    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    try {
      expect(Object.hasOwn(await mcp.launch(), 'memory')).toBe(false);
      expect(Object.hasOwn(await mcp.launch('r1', false), 'memory')).toBe(false);
    } finally {
      mcp.dispose();
    }
  });

  it('mints a fresh store id for each launch that asks for memory', async () => {
    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    try {
      const first = await mcp.launch('r1', true);
      const second = await mcp.launch('r2', true);
      expect(first.memory).toMatch(UUID);
      expect(second.memory).toMatch(UUID);
      expect(first.memory).not.toBe(second.memory);
    } finally {
      mcp.dispose();
    }
  });

  it('puts the minted store id in the harness environment only when mcp and memory are both set', async () => {
    spawnHarness(true, undefined, true);
    await vi.advanceTimersByTimeAsync(0);
    const env = vi.mocked(spawnPty).mock.calls[0]?.[7] as Record<string, string>;
    expect(env.JANISSARY_MEMORY).toMatch(UUID);

    vi.mocked(spawnPty).mockClear();
    spawnHarness(true, undefined, false);
    await vi.advanceTimersByTimeAsync(0);
    const without = vi.mocked(spawnPty).mock.calls[0]?.[7] as Record<string, string>;
    expect(Object.hasOwn(without, 'JANISSARY_MEMORY')).toBe(false);
  });

  it('starts no endpoint and mints no id for a spawn with memory but no mcp', () => {
    spawnHarness(false, undefined, true);

    expect(httpMock.createServer).not.toHaveBeenCalled();
    const env = vi.mocked(spawnPty).mock.calls[0]?.[7] as Record<string, string> | undefined;
    expect(env === undefined || !Object.hasOwn(env, 'JANISSARY_MEMORY')).toBe(true);
  });

  describe('memory calls', () => {
    let project: string;
    const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
    const RECORD = { memory: STORE, action: 'record', content: 'handlers live in src/mcp' };

    beforeEach(() => {
      project = mkdtempSync(path.join(tmpdir(), 'serve-mcp-memory-'));
      initMemoryDirectory(project);
    });

    afterEach(() => { rmSync(project, { recursive: true, force: true }); });

    it('answers a memory call on this host and sends no frame', async () => {
      spawnHarness(true);
      const result = await mcpMock.executor?.('memory', RECORD, new AbortController().signal);

      expect(result?.isError).toBe(false);
      expect(existsSync(path.join(project, '.janissary', 'memory', `${STORE}.sqlite`))).toBe(true);
      expect(send).not.toHaveBeenCalled();
    }, 30_000);

    it('answers a memory call while the link is down and sends no frame', async () => {
      const processes = spawnHarness(true);
      processes.linkChanged(performance.now());
      const result = await mcpMock.executor?.('memory', RECORD, new AbortController().signal);

      expect(result?.isError).toBe(false);
      expect(existsSync(path.join(project, '.janissary', 'memory', `${STORE}.sqlite`))).toBe(true);
      expect(send).not.toHaveBeenCalled();
    }, 30_000);

    it('answers a filtered export from the far-side store and sends no frame', async () => {
      spawnHarness(true);
      const execute = mcpMock.executor;
      assert(execute !== undefined, 'expected a local memory executor');
      await execute('memory', RECORD, new AbortController().signal);

      const result = await execute('memory', { memory: STORE, action: 'export', query: 'handlers' }, new AbortController().signal);

      expect(result?.isError).toBe(false);
      expect(JSON.parse(result?.text ?? '[]')).toMatchObject([
        { id: 1, content: 'handlers live in src/mcp', refs: [] },
      ]);
      expect(send).not.toHaveBeenCalled();
    }, 30_000);

    it('answers a whole-store export while the link is down and sends no frame', async () => {
      const processes = spawnHarness(true);
      processes.linkChanged(performance.now());
      const execute = mcpMock.executor;
      assert(execute !== undefined, 'expected a local memory executor');
      await execute('memory', RECORD, new AbortController().signal);

      const result = await execute('memory', { memory: STORE, action: 'export' }, new AbortController().signal);

      expect(result?.isError).toBe(false);
      expect(JSON.parse(result?.text ?? '[]')).toHaveLength(1);
      expect(send).not.toHaveBeenCalled();
      expect(processes.mcpPendingCalls()).toEqual([]);
    }, 30_000);

    it('answers a name with no handler as an unknown tool', async () => {
      spawnHarness(true);
      const result = await mcpMock.executor?.('constructor', {}, new AbortController().signal);

      expect(result).toEqual({ text: 'Unknown MCP tool "constructor".', isError: true });
      expect(send).not.toHaveBeenCalled();
    });
  });

  it('acknowledges a late result without restoring an aborted call', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    const controller = new AbortController();

    const answer = executor('question', ARGS, controller.signal);
    await vi.advanceTimersByTimeAsync(0);
    const frame = relayedCall();
    controller.abort();

    await expect(answer).rejects.toThrow('MCP call cancelled.');
    processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'late', isError: false });
    expect(send.mock.calls.filter(([sent]) => sent.type === 'mcp-call')).toHaveLength(1);
    expect(processes.mcpPendingCalls()).toEqual([]);
    expect(cancelFrames()).toEqual([
      { type: 'mcp-cancel', call: frame.call },
      { type: 'mcp-cancel', call: frame.call, received: true },
    ]);
  });

  it('sends a cancel frame for a call the caller aborts', async () => {
    spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    const controller = new AbortController();

    const answer = executor('question', ARGS, controller.signal);
    await vi.advanceTimersByTimeAsync(0);
    const frame = relayedCall();
    controller.abort();

    await expect(answer).rejects.toThrow('MCP call cancelled.');
    expect(cancelFrames()).toEqual([{ type: 'mcp-cancel', call: frame.call }]);
  });

  it('reports a real port collision without crashing the session', async () => {
    vi.useRealTimers();
    const actual = await vi.importActual<typeof Http>('node:http');

    const probe = new FarSideMcp(vi.fn(), 'probe', WORKSPACE);
    const probeLaunch = await probe.launch();
    const port = Number(new URL(probeLaunch.url).port);
    probe.dispose();
    cryptoMock.randomInt = () => port;

    const blocker = actual.createServer();
    await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', () => resolve()));

    const collisionSend = vi.fn();
    httpMock.createServer.mockImplementationOnce((handler: Http.RequestListener) => actual.createServer(handler));

    const mcp = new FarSideMcp(collisionSend, 'r1', WORKSPACE);
    try {
      await expect(mcp.launch()).rejects.toThrow(/MCP endpoint could not bind/);
      expect(collisionSend.mock.calls).toEqual([
        [{ type: 'output', id: 'r1', data: expect.stringContaining('EADDRINUSE') }],
      ]);

      const reclaimed = reserveReachablePort();
      try {
        expect(reclaimed.port).toBe(port);
        mcp.dispose();
        const later = reserveReachablePort();
        try {
          expect(later.port).not.toBe(port);
        } finally {
          later.release();
        }
      } finally {
        reclaimed.release();
      }

      const after = new FarSideMcp(vi.fn(), 'after', WORKSPACE);
      try {
        const launch = await after.launch();
        expect(Number(new URL(launch.url).port)).toBe(port);
      } finally {
        after.dispose();
      }
    } finally {
      mcp.dispose();
      cryptoMock.randomInt = undefined;
      blocker.close();
    }
  });

  it('reports the stored bind failure to a later harness that asks for the failed endpoint', async () => {
    vi.useRealTimers();
    const actual = await vi.importActual<typeof Http>('node:http');

    const probe = new FarSideMcp(vi.fn(), 'probe', WORKSPACE);
    const probeLaunch = await probe.launch();
    const port = Number(new URL(probeLaunch.url).port);
    probe.dispose();
    cryptoMock.randomInt = () => port;

    const blocker = actual.createServer();
    await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', () => resolve()));

    const frames: ServerFrame[] = [];
    const collisionSend = vi.fn((frame: ServerFrame) => { frames.push(frame); });
    httpMock.createServer.mockImplementationOnce((handler: Http.RequestListener) => actual.createServer(handler));

    const mcp = new FarSideMcp(collisionSend, 'r1', WORKSPACE);
    await expect(mcp.launch('r1')).rejects.toThrow(/MCP endpoint could not bind/);
    await expect(mcp.launch('r2')).rejects.toThrow(/MCP endpoint could not bind/);
    expect(frames).toEqual([
      { type: 'output', id: 'r1', data: expect.stringContaining('EADDRINUSE') },
      { type: 'output', id: 'r2', data: expect.stringContaining('MCP endpoint could not bind') },
    ]);

    mcp.dispose();
    cryptoMock.randomInt = undefined;
    blocker.close();
  });

  it('rejects a launch that asks for memory when the bind failed, and mints no id', async () => {
    vi.useRealTimers();
    const actual = await vi.importActual<typeof Http>('node:http');

    const probe = new FarSideMcp(vi.fn(), 'probe', WORKSPACE);
    const probeLaunch = await probe.launch();
    const port = Number(new URL(probeLaunch.url).port);
    probe.dispose();
    cryptoMock.randomInt = () => port;

    const blocker = actual.createServer();
    await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', () => resolve()));
    httpMock.createServer.mockImplementationOnce((handler: Http.RequestListener) => actual.createServer(handler));

    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    try {
      await expect(mcp.launch('r1', true)).rejects.toThrow(/MCP endpoint could not bind/);
    } finally {
      mcp.dispose();
      cryptoMock.randomInt = undefined;
      blocker.close();
    }
  });

  // Other cases leave endpoints reserved, so each of these reads the port the endpoint actually got
  // rather than assuming the forced draw landed on it.
  async function endpointPort(mcp: FarSideMcp): Promise<number> {
    const launched = await mcp.launch();
    return Number(new URL(launched.url).port);
  }

  it('draws its port from the shared pool so a far-side browser guard cannot take it', async () => {
    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    try {
      const port = await endpointPort(mcp);
      cryptoMock.randomInt = () => port;
      const browser = allocateBrowserPorts();
      try {
        expect(browser.guardPort).not.toBe(port);
      } finally {
        browser.release();
      }
    } finally {
      cryptoMock.randomInt = undefined;
      mcp.dispose();
    }
  });

  it('returns its port to the shared pool when disposed', async () => {
    const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
    const port = await endpointPort(mcp);
    mcp.dispose();
    cryptoMock.randomInt = () => port;
    try {
      const browser = allocateBrowserPorts();
      try {
        expect(browser.guardPort).toBe(port);
      } finally {
        browser.release();
      }
    } finally {
      cryptoMock.randomInt = undefined;
    }
  });

  it('listens outside the denied browser band when the draw lands inside it', async () => {
    cryptoMock.randomInt = () => BROWSER_PORT_BAND_FIRST + 7;
    try {
      const mcp = new FarSideMcp(vi.fn(), 'r1', WORKSPACE);
      const port = await endpointPort(mcp);
      mcp.dispose();
      expect(port).toBeGreaterThanOrEqual(49_152);
      expect(isBrowserBandPort(port)).toBe(false);
    } finally {
      cryptoMock.randomInt = undefined;
    }
  });

  it('holds in-flight and new calls through a link loss and re-sends them when it returns', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    processes.linkChanged(performance.now());
    const first = executor('question', ARGS, new AbortController().signal);
    const second = executor('question', ARGS, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(relayedCalls()).toEqual([]);

    processes.linkChanged(undefined);
    const calls = relayedCalls();
    expect(calls).toHaveLength(2);
    expect(new Set(calls.map((frame) => frame.call)).size).toBe(2);

    for (const frame of calls) {
      processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'yes', isError: false });
    }
    await expect(first).resolves.toEqual({ text: 'yes', isError: false });
    await expect(second).resolves.toEqual({ text: 'yes', isError: false });
  });

  it('relays a far-side roles read and serves the local answer', async () => {
    const processes = spawnHarness(true);
    const roles = relayedRoles();
    const text = '{"roles":[{"name":"planning","description":"Plans the work"}]}';

    const reading = roles.read(new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);

    const frame = relayedCall();
    expect(frame.tool).toBe('roles');
    expect(JSON.parse(frame.args)).toEqual({});
    expect(frame).not.toHaveProperty('sourceId');
    expect(frame.fileTool).toBeUndefined();

    processes.mcpResult({ type: 'mcp-result', call: frame.call, text, isError: false });
    await expect(reading).resolves.toBe(text);
    expect(roles.lastKnown?.()).toBe(text);
  });

  it('rejects a far-side roles read with the relayed error text', async () => {
    const processes = spawnHarness(true);
    const roles = relayedRoles();
    const text = '{"roles":[]}';
    const first = roles.read(new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    processes.mcpResult({ type: 'mcp-result', call: relayedCall().call, text, isError: false });
    await expect(first).resolves.toBe(text);

    const failing = roles.read(new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    const frame = relayedCalls()[1];
    assert(frame !== undefined, 'expected a relayed roles call');
    processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'local roles unavailable', isError: true });

    await expect(failing).rejects.toThrow('local roles unavailable');
    expect(roles.lastKnown?.()).toBe(text);
  });

  it('holds a roles read through a link loss and fails it after the grace window', async () => {
    const processes = spawnHarness(true);
    const roles = relayedRoles();
    processes.linkChanged(performance.now());

    const reading = roles.read(new AbortController().signal);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(relayedCalls()).toEqual([]);

    processes.linkChanged(undefined);
    const frame = relayedCall();
    expect(frame.tool).toBe('roles');
    expect(JSON.parse(frame.args)).toEqual({});
    const text = '{"roles":[]}';
    processes.mcpResult({ type: 'mcp-result', call: frame.call, text, isError: false });
    await expect(reading).resolves.toBe(text);

    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(60_000);
    send.mockClear();
    await expect(roles.read(new AbortController().signal)).rejects.toThrow('Janissary is not connected.');
    expect(relayedCalls()).toEqual([]);
  });

  it('fails every held call with the detach error when the grace window expires', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    processes.linkChanged(performance.now());
    const first = executor('question', ARGS, new AbortController().signal);
    const second = executor('question', ARGS, new AbortController().signal);
    void first.catch(() => {});
    void second.catch(() => {});
    await vi.advanceTimersByTimeAsync(59_000);
    expect(relayedCalls()).toEqual([]);

    await vi.advanceTimersByTimeAsync(1000);
    await expect(first).rejects.toThrow('Janissary is not connected.');
    await expect(second).rejects.toThrow('Janissary is not connected.');
    expect(relayedCalls()).toEqual([]);
    const cancels = cancelFrames();
    expect(cancels).toHaveLength(2);
    expect(new Set(cancels.map((frame) => frame.call)).size).toBe(2);
  });

  it('fails a call made while detached at once with the detach error', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    processes.linkChanged(performance.now());
    const held = executor('question', ARGS, new AbortController().signal);
    void held.catch(() => {});
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(held).rejects.toThrow('Janissary is not connected.');

    send.mockClear();

    const later = executor('question', ARGS, new AbortController().signal);
    void later.catch(() => {});
    await expect(later).rejects.toThrow('Janissary is not connected.');
    expect(send).not.toHaveBeenCalled();
    expect(relayedCalls()).toEqual([]);
  });

  it('allows a first call late in an idle outage only the remaining grace time', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(59_000);

    const answer = executor('question', ARGS, new AbortController().signal);
    const rejected = vi.fn();
    void answer.catch(rejected);
    await vi.advanceTimersByTimeAsync(999);
    expect(rejected).not.toHaveBeenCalled();
    expect(relayedCalls()).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    await expect(answer).rejects.toThrow('Janissary is not connected.');
  });

  it('uses the original disconnect time for an endpoint created during the outage', async () => {
    const disconnectedAt = performance.now();
    await vi.advanceTimersByTimeAsync(60_000);
    const endpoint = new FarSideMcp(send, 'r1', WORKSPACE, disconnectedAt);
    try {
      const executor = mcpMock.executor;
      if (executor === undefined) throw new Error('expected a relaying executor');
      await expect(executor('question', ARGS, new AbortController().signal)).rejects.toThrow('Janissary is not connected.');
      expect(send).not.toHaveBeenCalled();
    } finally {
      endpoint.dispose();
    }
  });

  it('starts a new window after an idle recovery from an expired outage', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(60_000);
    processes.linkChanged(undefined);
    await vi.advanceTimersByTimeAsync(10);
    processes.linkChanged(performance.now());

    const answer = executor('question', ARGS, new AbortController().signal);
    void answer.catch(() => {});
    await vi.advanceTimersByTimeAsync(59_999);
    expect(relayedCalls()).toEqual([]);
    processes.linkChanged(undefined);
    const frame = relayedCall();
    processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'yes', isError: false });
    await expect(answer).resolves.toEqual({ text: 'yes', isError: false });
  });

  it('relays a new call normally once the link is back', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    processes.linkChanged(performance.now());
    const held = executor('question', ARGS, new AbortController().signal);
    void held.catch(() => {});
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(held).rejects.toThrow('Janissary is not connected.');

    processes.linkChanged(undefined);
    const next = executor('question', ARGS, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    const calls = relayedCalls();
    expect(calls).toHaveLength(1);

    processes.mcpResult({ type: 'mcp-result', call: calls[0]!.call, text: 'yes', isError: false });
    await expect(next).resolves.toEqual({ text: 'yes', isError: false });
  });

  it('holds, re-sends and expires calls through repeated link changes', async () => {
    const processes = new RemoteProcesses(send, '/remote/workspace', 'build');
    processes.spawn({
      type: 'spawn', id: 'r1', program: 'opencode', command: 'opencode', mode: 'pty',
      harness: 'opencode', cols: 80, rows: 24, mcp: true,
    });
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    processes.linkChanged(performance.now());
    const first = executor('question', ARGS, new AbortController().signal);
    const second = executor('question', ARGS, new AbortController().signal);
    void first.catch(() => {});
    void second.catch(() => {});
    await vi.advanceTimersByTimeAsync(30_000);
    expect(relayedCalls()).toEqual([]);

    processes.linkChanged(undefined);
    const resent = relayedCalls();
    expect(resent).toHaveLength(2);
    expect(new Set(resent.map((frame) => frame.call)).size).toBe(2);

    for (const frame of resent) {
      processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'yes', isError: false });
    }
    await expect(first).resolves.toEqual({ text: 'yes', isError: false });
    await expect(second).resolves.toEqual({ text: 'yes', isError: false });

    processes.linkChanged(performance.now());
    const held = executor('question', ARGS, new AbortController().signal);
    void held.catch(() => {});
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(held).rejects.toThrow('Janissary is not connected.');
  });

  it('starts the grace window for a call already in flight when the link drops', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    const answer = executor('question', ARGS, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    const original = relayedCall();
    expect(relayedCalls()).toEqual([original]);

    processes.linkChanged(performance.now());
    void answer.catch(() => {});
    await vi.advanceTimersByTimeAsync(59_999);
    expect(processes.mcpPendingCalls()).toEqual([original.call]);
    await vi.advanceTimersByTimeAsync(1);

    await expect(answer).rejects.toThrow('Janissary is not connected.');
    expect(relayedCalls()).toEqual([original]);
    expect(processes.mcpPendingCalls()).toEqual([]);
  });

  it('re-sends an in-flight call once with its original id when the link returns inside the window', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    const answer = executor('question', ARGS, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    const original = relayedCall();

    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(500);
    processes.linkChanged(undefined);

    const calls = relayedCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.call).toBe(original.call);

    processes.mcpResult({ type: 'mcp-result', call: original.call, text: 'yes', isError: false });
    await expect(answer).resolves.toEqual({ text: 'yes', isError: false });
  });

  it('fails a held call when the link drops a second time after an in-window re-send', async () => {
    const processes = spawnHarness(true);
    const executor = mcpMock.executor;
    assert(executor !== undefined, 'expected a relaying executor');
    const answer = executor('question', ARGS, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    const original = relayedCall();
    void answer.catch(() => {});

    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(1000);

    processes.linkChanged(undefined);
    await vi.advanceTimersByTimeAsync(1000);

    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(60_000);

    await expect(answer).rejects.toThrow('Janissary is not connected.');
    expect(relayedCalls().map((frame) => frame.call)).toEqual([original.call, original.call]);
  });
});

// Frames for a harness keep arriving while its spawn waits on the endpoint's bind. Holding the
// `listening` event keeps the spawn in that window for as long as each test needs.
describe('an MCP spawn waiting on its endpoint bind', () => {
  const SPAWN: Extract<ClientFrame, { type: 'spawn' }> = {
    type: 'spawn', id: 'r1', program: 'opencode', command: 'opencode', mode: 'pty',
    harness: 'opencode', cols: 80, rows: 24, mcp: true,
  };
  const CANCELLED = 'Spawn r1 was cancelled before it started.';

  function holdBind(): { processes: RemoteProcesses; release: () => void } {
    let listening: (() => void) | undefined;
    httpMock.server.on.mockImplementationOnce(() => {});
    httpMock.server.on.mockImplementationOnce((_event: string, handler: () => void) => { listening = handler; });
    const processes = new RemoteProcesses(send, '/remote/workspace', 'build');
    return { processes, release: () => listening?.() };
  }

  it('starts no harness for a spawn killed during the wait, and frees its id', async () => {
    const { processes, release } = holdBind();

    const spawned = processes.spawn(SPAWN);
    processes.kill('r1');
    release();

    await expect(spawned).rejects.toThrow(CANCELLED);
    expect(spawnPty).not.toHaveBeenCalled();
    expect(processes.states()).toEqual([]);

    await processes.spawn(SPAWN);
    expect(spawnPty).toHaveBeenCalledTimes(1);
  });

  it('starts no harness for a spawn pending when killAll runs', async () => {
    const { processes, release } = holdBind();

    const spawned = processes.spawn(SPAWN);
    processes.killAll();
    release();

    await expect(spawned).rejects.toThrow(CANCELLED);
    expect(spawnPty).not.toHaveBeenCalled();
    expect(processes.states()).toEqual([]);
  });

  it('applies input in order and the latest resize once the harness starts', async () => {
    const write = vi.fn();
    const resize = vi.fn();
    vi.mocked(spawnPty).mockReturnValue({ id: 'pty1', program: 'opencode', write, resize, kill: vi.fn() });
    const { processes, release } = holdBind();

    const spawned = processes.spawn(SPAWN);
    processes.input('r1', 'he');
    processes.resize('r1', 100, 40);
    processes.input('r1', 'llo');
    processes.resize('r1', 120, 50);
    expect(spawnPty).not.toHaveBeenCalled();
    release();
    await spawned;

    expect(write.mock.calls).toEqual([['he'], ['llo']]);
    expect(resize.mock.calls).toEqual([[120, 50]]);
  });

  it('refuses a second spawn with the same id during the wait', async () => {
    const { processes, release } = holdBind();

    const first = processes.spawn(SPAWN);
    expect(processes.spawn(SPAWN)).toBeUndefined();
    release();
    await first;

    expect(spawnPty).toHaveBeenCalledTimes(1);
    expect(processes.states()).toHaveLength(1);
  });
});

describe('far-side web calls', () => {
  const TOKENS = { tavily: 'tavily-key' };
  const SEARCH = {
    action: 'search', query: 'IANA example domains', numResults: 3, maxChars: 10_000,
    depth: 'basic', provider: 'auto',
  } as WebSearchCommand & { action: 'search' };
  const FETCH = {
    action: 'fetch', url: 'http://8.8.8.8/page', format: 'markdown', timeoutSeconds: 30,
    maxChars: 10_000, offset: 0, provider: 'auto',
  } as WebFetchCommand & { action: 'fetch' };

  function executorFor(tokens: ProjectTokens = {}): ToolExecutor {
    const endpoint = new FarSideMcp(send, 'r1', WORKSPACE, undefined, tokens);
    const executor = mcpMock.executor;
    endpoint.dispose();
    if (executor === undefined) throw new Error('expected a web-capable executor');
    return executor;
  }

  function farSideExecutor(): ToolExecutor {
    const executor = mcpMock.executor;
    if (executor === undefined) throw new Error('expected a web-capable executor');
    return executor;
  }

  it('answers a search on the far side with the endpoint tokens in the runner deps', async () => {
    const result = await executorFor(TOKENS)('web', SEARCH, new AbortController().signal);

    expect(result).toEqual({ text: 'search text', isError: false });
    expect(webMocks.runWebSearch).toHaveBeenCalledTimes(1);
    expect(webMocks.runWebSearch.mock.calls[0]?.[2]).toMatchObject({ tokens: TOKENS });
    expect(relayedCalls()).toEqual([]);
  });

  it('answers a fetch on the far side with the endpoint tokens in the runner deps', async () => {
    const result = await executorFor(TOKENS)('web', FETCH, new AbortController().signal);

    expect(result).toEqual({ text: 'fetch text', isError: false });
    expect(webMocks.runWebFetch).toHaveBeenCalledTimes(1);
    expect(webMocks.runWebFetch.mock.calls[0]?.[3]).toMatchObject({ tokens: TOKENS });
    expect(relayedCalls()).toEqual([]);
  });

  it('passes an empty token record to the runner deps unchanged', async () => {
    await executorFor()('web', SEARCH, new AbortController().signal);

    expect(webMocks.runWebSearch.mock.calls[0]?.[2].tokens).toEqual({});
  });

  it('answers a web call during link loss and sends no mcp-call frame', async () => {
    const processes = spawnHarness(true);
    processes.linkChanged(performance.now());

    const result = await farSideExecutor()('web', SEARCH, new AbortController().signal);

    expect(result).toEqual({ text: 'search text', isError: false });
    expect(relayedCalls()).toEqual([]);
    expect(processes.mcpPendingCalls()).toEqual([]);
  });

  it('answers a web call made after the grace window expired', async () => {
    const processes = spawnHarness(true);
    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(60_000);

    const result = await farSideExecutor()('web', SEARCH, new AbortController().signal);

    expect(result).toEqual({ text: 'search text', isError: false });
    expect(relayedCalls()).toEqual([]);
  });

  it('keeps mcpPendingCalls empty across a web call', async () => {
    const processes = spawnHarness(true);

    expect(processes.mcpPendingCalls()).toEqual([]);
    await farSideExecutor()('web', SEARCH, new AbortController().signal);
    expect(processes.mcpPendingCalls()).toEqual([]);
  });

  it('no longer answers Unknown MCP tool "web"', async () => {
    const result = await executorFor()('web', SEARCH, new AbortController().signal);

    expect(result).toEqual({ text: 'search text', isError: false });
  });

  it('gives the fetch runner the guarded registry while search receives the process registry', async () => {
    const execute = executorFor(TOKENS);

    await execute('web', SEARCH, new AbortController().signal);
    await execute('web', FETCH, new AbortController().signal);

    expect(webMocks.runWebSearch.mock.calls[0]?.[0]).toBe(webProviderRegistry);
    expect(webMocks.runWebFetch.mock.calls[0]?.[0]).not.toBe(webProviderRegistry);
  });

  it('returns the cancelled text for an already-aborted signal without calling a runner', async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await executorFor(TOKENS)('web', SEARCH, controller.signal);

    expect(result).toEqual({ text: WEB_CANCELLED, isError: true });
    expect(webMocks.runWebSearch).not.toHaveBeenCalled();
    expect(webMocks.runWebFetch).not.toHaveBeenCalled();
  });

  it('returns the cancelled text when a runner rejects while the signal is aborted', async () => {
    const controller = new AbortController();
    const execute = executorFor(TOKENS);
    webMocks.runWebSearch.mockImplementation(async (_registry: unknown, _request: unknown, deps: WebSearchDeps) => {
      controller.abort();
      throw deps.signal?.reason;
    });

    const result = await execute('web', SEARCH, controller.signal);

    expect(result).toEqual({ text: WEB_CANCELLED, isError: true });
  });

  it('lets a runner rejection for another reason through', async () => {
    const failure = new Error('provider exploded');
    webMocks.runWebFetch.mockRejectedValue(failure);

    await expect(executorFor(TOKENS)('web', FETCH, new AbortController().signal)).rejects.toBe(failure);
  });

  it('shares one fetch cache across calls on one endpoint and gives a second endpoint its own', async () => {
    const first = executorFor(TOKENS);
    await first('web', FETCH, new AbortController().signal);
    await first('web', FETCH, new AbortController().signal);
    const second = executorFor(TOKENS);
    await second('web', FETCH, new AbortController().signal);

    expect(webMocks.runWebFetch.mock.calls[1]?.[1]).toBe(webMocks.runWebFetch.mock.calls[0]?.[1]);
    expect(webMocks.runWebFetch.mock.calls[2]?.[1]).not.toBe(webMocks.runWebFetch.mock.calls[0]?.[1]);
  });

  it('returns the fetch continuation note verbatim', async () => {
    const note = 'Fetched https://example.com/ (local).\n\npage text\n(showing characters 1-100 of 5000; continue with --offset 100)';
    webMocks.runWebFetch.mockResolvedValueOnce({ kind: 'ok', text: note });

    const result = await executorFor(TOKENS)('web', FETCH, new AbortController().signal);

    expect(result).toEqual({ text: note, isError: false });
  });
});

describe('far-side tts calls', () => {
  const TOKENS = { elevenlabs: 'eleven-key' };
  const SPEAK = { action: 'text', text: 'Hello from the remote' };
  const WROTE = { text: 'Wrote /remote/workspace/.janissary/tts/clip.wav (0.72 s).', isError: false };

  function farSideExecutor(): ToolExecutor {
    const executor = mcpMock.executor;
    if (executor === undefined) throw new Error('expected a tts-capable executor');
    return executor;
  }

  it('runs a scoped call at the endpoint workspace with its tokens and relays nothing', async () => {
    const endpoint = new FarSideMcp(send, 'r1', WORKSPACE, undefined, TOKENS);
    const execute = farSideExecutor();
    endpoint.dispose();

    const result = await execute('tts', SPEAK, new AbortController().signal, { sourceId: 'build' });

    expect(result).toEqual(WROTE);
    expect(ttsMocks.runTts).toHaveBeenCalledOnce();
    expect(ttsMocks.runTts.mock.calls[0]?.[0]).toBe(WORKSPACE);
    expect(ttsMocks.runTts.mock.calls[0]?.[1]).toMatchObject({ kind: 'text', text: 'Hello from the remote', play: false });
    expect(ttsMocks.runTts.mock.calls[0]?.[2]).toMatchObject({ tokens: TOKENS });
    expect(relayedCalls()).toEqual([]);
  });

  it('answers a tts call during link loss and sends no mcp-call frame', async () => {
    const processes = spawnHarness(true);
    processes.linkChanged(performance.now());

    const result = await farSideExecutor()('tts', SPEAK, new AbortController().signal);

    expect(result).toEqual(WROTE);
    expect(ttsMocks.runTts.mock.calls[0]?.[0]).toBe(WORKSPACE);
    expect(relayedCalls()).toEqual([]);
    expect(processes.mcpPendingCalls()).toEqual([]);
  });

  it('answers a tts call made after the grace window expired', async () => {
    const processes = spawnHarness(true);
    processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(60_000);

    const result = await farSideExecutor()('tts', SPEAK, new AbortController().signal);

    expect(result).toEqual(WROTE);
    expect(relayedCalls()).toEqual([]);
  });
});

// What the far side sends when a delegated child appears, changes state, or settles. The frames
// cross the same wire boundary as every other server frame, so they are written here as the far
// side would and read back as the near side does.
describe('delegated child projection frames', () => {
  const created: ServerFrame = {
    type: 'child-created', id: 'r1', runId: 'run-1', title: 'Delegated child', harness: 'opencode', caller: 'build',
  };
  const state: ServerFrame = { type: 'child-state', id: 'r1', runId: 'run-1', state: 'blocked' };
  const closed: ServerFrame = { type: 'child-closed', id: 'r1', runId: 'run-1', status: 'completed' };

  it('decodes a child-created frame with its identity fields', () => {
    expect(decodeFrame(encodeFrame(created))).toEqual(created);
    expect(decodeFrame(encodeFrame(state))).toEqual(state);
    expect(decodeFrame(encodeFrame(closed))).toEqual(closed);
  });

  it.each([
    ['an empty run id', { type: 'child-state', id: 'r1', runId: '', state: 'started' }],
    ['an unknown lifecycle edge', { type: 'child-state', id: 'r1', runId: 'run-1', state: 'progress' }],
    ['a missing process id', { type: 'child-closed', runId: 'run-1', status: 'completed' }],
    ['an unknown terminal status', { type: 'child-closed', id: 'r1', runId: 'run-1', status: 'running' }],
  ])('refuses a projection frame with %s', (_name, record) => {
    expect(decodeFrame(JSON.stringify(record))).toEqual({ error: expect.stringContaining('Malformed remote frame') });
  });

  it.each([created, state, closed])('carries no progress, question, or answer text: $type', (frame) => {
    const wire = JSON.parse(encodeFrame(frame)) as Record<string, unknown>;
    expect(Object.keys(wire)).not.toContain('progress');
    expect(Object.keys(wire)).not.toContain('question');
    expect(Object.keys(wire)).not.toContain('answer');
  });
});

// The far host runs the same run service as the local server: `harness` is dispatched here, the
// child launches in a leased clone through the same process table, and status, result, progress,
// completion and caller-targeted questions never leave this host.
describe('delegation on the far host', () => {
  const CALLER = { sourceId: 'r1', incarnation: 'r1' };
  const CHILD = { sourceId: 'run-1', incarnation: 'run-1' };
  const signal = (): AbortSignal => new AbortController().signal;
  const roots: string[] = [];
  const CALLER_PTY = 0;
  const CHILD_PTY = 1;
  const GRANDCHILD_PTY = 2;

  // Every spawn gets its own terminal mock, so a test can tell which process a write or kill reached.
  beforeEach(() => {
    let spawned = 0;
    vi.mocked(spawnPty).mockImplementation(() => ({
      id: `pty${++spawned}`, program: 'opencode', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    }));
  });

  function ptyAt(index: number): { write: ReturnType<typeof vi.fn>; kill: ReturnType<typeof vi.fn> } {
    const pty = vi.mocked(spawnPty).mock.results[index]?.value as { write: ReturnType<typeof vi.fn>; kill: ReturnType<typeof vi.fn> } | undefined;
    if (pty === undefined) throw new Error(`expected spawn ${index}`);
    return pty;
  }

  afterEach(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function fixture(
    catalog?: ModelCatalog, openCodeApi?: OpenCodeApiRunner, runId?: string, rolesRelay?: ToolExecutor,
    transcripts?: {
      followTranscript?: (id: string, harness: string, dir: string, sessionId?: string) => void;
      forgetTranscript?: (id: string) => void;
    },
  ): {
    processes: RemoteProcesses;
    clones: { create: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn>; tracked: Set<string> };
    delegation: RemoteDelegation;
    root: string;
  } {
    const tracked = new Set<string>();
    const root = mkdtempSync(path.join(tmpdir(), 'serve-mcp-delegation-'));
    roots.push(root);
    const clones = {
      tracked,
      create: vi.fn(async (label: string) => {
        const dir = path.join(root, label);
        mkdirSync(dir, { recursive: true });
        tracked.add(label);
        return { dir };
      }),
      release: vi.fn(async (label: string) => { tracked.delete(label); return {}; }),
    };
    let next = 0;
    const processes = new RemoteProcesses(send, '/remote/workspace', 'build');
    const delegation = new RemoteDelegation({
      processes, runClones: clones, send, catalog: catalog ?? BUNDLED_MODEL_CATALOG,
      newRunId: () => runId ?? `run-${++next}`,
      now: () => '2026-12-07T00:00:00.000Z',
      ...(openCodeApi !== undefined && { openCodeApi }),
      ...(rolesRelay !== undefined && { rolesRelay }),
      ...(transcripts?.followTranscript !== undefined && { followTranscript: transcripts.followTranscript }),
      ...(transcripts?.forgetTranscript !== undefined && { forgetTranscript: transcripts.forgetTranscript }),
    });
    processes.attachDelegation(delegation);
    return { processes, clones, delegation, root };
  }

  async function spawnCaller(processes: RemoteProcesses): Promise<void> {
    await processes.spawn({
      type: 'spawn', id: 'r1', program: 'opencode', command: 'opencode', mode: 'pty',
      harness: 'opencode', cols: 80, rows: 24, mcp: true,
    });
  }

  function mockTerminalBusy(processes: RemoteProcesses, busy: (id: string) => boolean): void {
    const detectionFor = processes.detectionFor.bind(processes);
    const mockedDetections = new WeakSet<HarnessDetection>();
    vi.spyOn(processes, 'detectionFor').mockImplementation((id) => {
      const detection = detectionFor(id);
      if (detection !== undefined && !mockedDetections.has(detection)) {
        vi.spyOn(detection, 'currentBusy').mockImplementation(() => busy(id));
        mockedDetections.add(detection);
      }
      return detection;
    });
  }

  it('rechecks the live caller detector with terminal readiness mocked', async () => {
    const { processes } = fixture();
    try {
      await spawnCaller(processes);
      const detection = processes.detectionFor(CALLER.incarnation);
      if (detection === undefined) throw new Error('expected the caller detection');
      const recheck = vi.spyOn(detection, 'recheck');
      mockTerminalBusy(processes, (id) => id !== CALLER.incarnation);

      messageBus.emit('delegation', {
        type: 'outstanding-changed', callerIncarnation: CALLER.incarnation, delivered: true,
      });
      await Promise.resolve();

      expect(recheck.mock.calls).toEqual([[true]]);
      expect(detection.currentBusy()).toBe(false);
    } finally {
      processes.killAll();
    }
  });

  function farSideExecutor(): ToolExecutor {
    const executor = mcpMock.executor;
    if (executor === undefined) throw new Error('expected the far-side executor');
    return executor;
  }

  async function launched(
    f: ReturnType<typeof fixture>,
    harness = 'claude',
    extra: { events?: boolean } = {},
  ): Promise<void> {
    await spawnCaller(f.processes);
    await farSideExecutor()('harness', {
      action: 'launch', harness, command: 'fix it', context: 'red', ...extra,
    }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);
  }

  type RoleEntrySpec = { harness: string; model: string; effort?: string };

  function roleListing(roles: Array<{ name: string; models: RoleEntrySpec[] }>): string {
    return JSON.stringify({
      roles: roles.map((role) => ({ name: role.name, description: '', models: role.models, commands: [] })),
    });
  }

  function fakeRolesRelay(answer: () => string): { relay: ToolExecutor; calls: string[] } {
    const calls: string[] = [];
    const relay: ToolExecutor = async (tool) => {
      calls.push(tool);
      return { text: answer(), isError: false };
    };
    return { relay, calls };
  }

  async function launchedRole(
    f: ReturnType<typeof fixture>,
    role = 'Planning',
    extra: Record<string, unknown> = {},
  ): Promise<{ text: string; isError: boolean }> {
    await spawnCaller(f.processes);
    const result = await farSideExecutor()('harness', {
      action: 'launch', role, command: 'fix it', context: 'red', ...extra,
    }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);
    return result;
  }

  async function runView(f: ReturnType<typeof fixture>, runId = 'run-1'): Promise<Record<string, unknown>> {
    const status = await farSideExecutor()('harness', { action: 'status', runId }, signal(), CALLER);
    expect(status.isError).toBe(false);
    return JSON.parse(status.text) as Record<string, unknown>;
  }

  function exitChildAt(index: number): void {
    const host = vi.mocked(spawnPty).mock.calls[index]?.[3] as
      { onExit: (id: string, code: number) => void } | undefined;
    if (host === undefined) throw new Error(`expected spawn ${index}`);
    host.onExit('run-1', 0);
  }

  const ROLE_CATALOG: ModelCatalog = {
    claude: [{ id: 'claude-model' }],
    codex: [{ id: 'codex-model' }],
  };
  const SIGN_IN_SCREEN = 'Welcome to Codex\r\n> 1. Sign in with ChatGPT\r\nPress enter to continue';
  const SIGN_IN_ERROR = 'Codex requires sign-in on the host running this harness.';

  it('launches a child here in a fresh run clone with this host\'s memory id', async () => {
    const runId = '3f104f01-327c-4a5b-82dd-0123456789ab';
    const label = '0123456789ab';
    const f = fixture(undefined, undefined, runId);
    await launched(f);

    expect(f.clones.create).toHaveBeenCalledWith(label);
    const childSpawn = vi.mocked(spawnPty).mock.calls.find(([program]) => program === 'claude');
    expect(childSpawn?.[1]).not.toContain('check_for_update_on_startup');
    expect(childSpawn?.[2]).toBe(path.join(f.root, label));
    const env = childSpawn?.[7] as Record<string, string>;
    expect(env.JANISSARY_TAB).toBe(label);
    expect(env.JANISSARY_MEMORY).toMatch(UUID);
    expect(f.processes.storeFor(runId)).toBe(env.JANISSARY_MEMORY);
    expect(f.processes.states()).toContainEqual(expect.objectContaining({
      id: runId, runId, title: label, caller: 'r1',
    }));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'child-created', id: runId, runId, title: label, harness: 'claude', caller: 'r1',
      directory: path.join(f.root, label),
    }));

    const onExit = vi.mocked(spawnPty).mock.calls[1]?.[3] as { onExit: (id: string, code: number) => void };
    onExit.onExit(runId, 0);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.release).toHaveBeenCalledWith(label);
    expect(f.clones.tracked.size).toBe(0);
    f.processes.killAll();
  });

  it('skips the Codex startup update check for a child it launches here', async () => {
    const f = fixture();
    await launched(f, 'codex');

    const childSpawn = vi.mocked(spawnPty).mock.calls.find(([program]) => program === 'codex');
    expect(childSpawn?.[1]).toContain('-c check_for_update_on_startup=false');
    f.processes.killAll();
  });

  it('uses the caller-supplied memory id for a child it launches here', async () => {
    const f = fixture();
    const memoryId = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
    await spawnCaller(f.processes);
    await farSideExecutor()('harness', { action: 'launch', harness: 'claude', command: 'fix it', memoryId }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);

    const childSpawn = vi.mocked(spawnPty).mock.calls.find(([program]) => program === 'claude');
    const env = childSpawn?.[7] as Record<string, string>;
    expect(env.JANISSARY_MEMORY).toBe(memoryId);
    expect(f.processes.storeFor('run-1')).toBe(memoryId);
    f.processes.killAll();
  });

  it('describes the delegated child\'s run clone as its process cwd', async () => {
    const f = fixture();
    await launched(f);

    const states = f.processes.states();
    const child = states.find((process) => process.id === 'run-1');
    expect(child?.cwd).toBe(path.join(f.root, 'run-1'));
    expect(child?.cwd).not.toBe('/remote/workspace');
    f.processes.killAll();
  });

  it('checks a delegated model against the provisioned local catalog', async () => {
    const f = fixture({ claude: [{ id: 'known-model' }, { id: 'disabled-model', disabled: true }] });
    mkdirSync(path.join(f.root, '.janissary'), { recursive: true });
    writeFileSync(
      path.join(f.root, '.janissary', 'known-models.json'),
      encodeModelCatalog({ claude: [{ id: 'far-only' }] }),
    );
    await spawnCaller(f.processes);
    const execute = farSideExecutor();
    const launch = (model: string) => execute(
      'harness', { action: 'launch', harness: 'claude', command: 'fix it', model }, signal(), CALLER,
    );

    for (const model of ['unknown-model', 'disabled-model', 'far-only']) {
      const refused = await launch(model);
      expect(refused.isError).toBe(true);
      expect(refused.text).toBe('Invalid harness request. Unknown model for harness "claude".');
    }
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).not.toHaveBeenCalled();
    expect(vi.mocked(spawnPty).mock.calls.some(([program]) => program === 'claude')).toBe(false);

    const admitted = await launch('known-model');
    expect(admitted.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).toHaveBeenCalledWith('run-1');
    const childSpawn = vi.mocked(spawnPty).mock.calls.find(([program]) => program === 'claude');
    expect(childSpawn?.[1]).toContain('--model');
    expect(childSpawn?.[1]).toContain('known-model');
    f.processes.killAll();
  });

  it('announces a delegated child with its launch model and effort', async () => {
    const f = fixture({ claude: [{ id: 'known-model' }] });
    await spawnCaller(f.processes);
    const admitted = await farSideExecutor()(
      'harness', { action: 'launch', harness: 'claude', command: 'fix it', model: 'known-model', effort: 'high' }, signal(), CALLER,
    );
    expect(admitted.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'child-created', id: 'run-1', runId: 'run-1', harness: 'claude', caller: 'r1', model: 'known-model', effort: 'high',
    }));
    expect(f.processes.states()).toContainEqual(expect.objectContaining({
      id: 'run-1', runId: 'run-1', model: 'known-model', effort: 'high',
    }));
    f.processes.killAll();
  });

  it('announces a delegated child launched with a keep-alive setting on its spawn state and child-created frame', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    const admitted = await farSideExecutor()(
      'harness', { action: 'launch', harness: 'claude', command: 'fix it', keepAlive: 5, keepAliveLimit: 20 }, signal(), CALLER,
    );
    expect(admitted.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'child-created', id: 'run-1', runId: 'run-1', harness: 'claude', caller: 'r1',
      keepAlive: { minutes: 5, limitMinutes: 20 },
    }));
    expect(f.processes.states()).toContainEqual(expect.objectContaining({
      id: 'run-1', runId: 'run-1', keepAlive: { minutes: 5, limitMinutes: 20 },
    }));
    f.processes.killAll();
  });

  it('announces a delegated child with its five launch flags', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    const admitted = await farSideExecutor()(
      'harness', { action: 'launch', harness: 'claude', command: 'fix it' }, signal(), CALLER,
    );
    expect(admitted.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'child-created', id: 'run-1', runId: 'run-1', harness: 'claude', caller: 'r1',
      autoApprove: true, autoResume: false, browser: true, mcp: true, memory: true,
    }));
    expect(f.processes.states()).toContainEqual(expect.objectContaining({
      id: 'run-1', autoApprove: true, autoResume: false, browser: true, mcp: true, memory: true,
    }));
    const created = vi.mocked(send).mock.calls.map(([frame]) => frame)
      .find((frame) => frame.type === 'child-created');
    expect(created).toBeDefined();
    expect(Object.hasOwn(created!, 'keepAlive')).toBe(false);
    const state = f.processes.states().find((process) => process.id === 'run-1');
    expect(state).toBeDefined();
    expect(Object.hasOwn(state!, 'keepAlive')).toBe(false);
    f.processes.killAll();
  });

  it('announces a role-launched delegated child with its role beside the entry model and effort', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model', effort: 'high' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    const admitted = await launchedRole(f);
    expect(admitted.isError).toBe(false);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'child-created', id: 'run-1', runId: 'run-1', harness: 'claude', caller: 'r1',
      model: 'claude-model', effort: 'high', role: 'Planning',
    }));
    expect(f.processes.states()).toContainEqual(expect.objectContaining({
      id: 'run-1', runId: 'run-1', model: 'claude-model', effort: 'high', role: 'Planning',
    }));
    f.processes.killAll();
  });

  it('spawns a role-launched delegated child with a keep-alive setting on both frames', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model', effort: 'high' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    const admitted = await launchedRole(f, 'Planning', { keepAlive: 5, keepAliveLimit: 20 });
    expect(admitted.isError).toBe(false);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'child-created', id: 'run-1', runId: 'run-1', harness: 'claude', caller: 'r1',
      model: 'claude-model', effort: 'high', role: 'Planning', keepAlive: { minutes: 5, limitMinutes: 20 },
    }));
    expect(f.processes.states()).toContainEqual(expect.objectContaining({
      id: 'run-1', runId: 'run-1', model: 'claude-model', effort: 'high', role: 'Planning',
      keepAlive: { minutes: 5, limitMinutes: 20 },
    }));
    f.processes.killAll();
  });

  it('serves the provisioned catalog and follows updateCatalog', async () => {
    const catalog: ModelCatalog = {
      claude: [
        { id: 'mixed', disabled: true },
        { id: 'mixed', hidden: true },
        { id: 'disabled-only', disabled: true },
      ],
    };
    const fixed = 'models://catalog';
    const perHarness = `${fixed}/claude`;
    const f = fixture(catalog);
    await spawnCaller(f.processes);
    const readCatalog = mcpMock.readCatalog;
    assert(readCatalog !== undefined, 'expected the far-side catalog reader');
    const executor = farSideExecutor();
    const actual = await vi.importActual<typeof HandlerModule>('../../mcp/handler.js');
    const handler = actual.createHandler(executor, undefined, mcpMock.readRun, readCatalog);
    try {
      for (const [uri, expected] of [
        [fixed, catalog],
        [perHarness, { claude: catalog.claude }],
      ] as const) {
        expect(await rpc(handler, 'resources/read', { uri })).toEqual({ contents: [{
          uri, mimeType: 'application/json', text: encodeModelCatalog(expected),
        }] });
      }

      const changed = { claude: [{ id: 'new-id' }] };
      mkdirSync(path.join(f.root, '.janissary'), { recursive: true });
      writeFileSync(path.join(f.root, '.janissary', 'known-models.json'), encodeModelCatalog(changed));
      for (const [uri, expected] of [
        [fixed, catalog],
        [perHarness, { claude: catalog.claude }],
      ] as const) {
        expect(await rpc(handler, 'resources/read', { uri })).toEqual({ contents: [{
          uri, mimeType: 'application/json', text: encodeModelCatalog(expected),
        }] });
      }

      const launch = (model: string) => executor(
        'harness', { action: 'launch', harness: 'claude', command: 'fix it', model }, signal(), CALLER,
      );
      for (const model of ['disabled-only', 'new-id']) {
        expect(await launch(model)).toEqual({
          text: 'Invalid harness request. Unknown model for harness "claude".', isError: true,
        });
      }
      const admitted = await launch('mixed');
      expect(admitted.isError).toBe(false);
      await vi.advanceTimersByTimeAsync(0);
      expect(f.clones.create).toHaveBeenCalledWith('run-1');

      const updated: ModelCatalog = { claude: [{ id: 'updated-id' }] };
      f.delegation.updateCatalog(updated);
      for (const [uri, expected] of [
        [fixed, updated],
        [perHarness, { claude: updated.claude }],
      ] as const) {
        expect(await rpc(handler, 'resources/read', { uri })).toEqual({ contents: [{
          uri, mimeType: 'application/json', text: encodeModelCatalog(expected),
        }] });
      }
      for (const model of ['mixed', 'new-id']) {
        expect(await launch(model)).toEqual({
          text: 'Invalid harness request. Unknown model for harness "claude".', isError: true,
        });
      }
      const admittedUpdated = await launch('updated-id');
      expect(admittedUpdated.isError).toBe(false);
      await vi.advanceTimersByTimeAsync(0);
      expect(f.clones.create).toHaveBeenCalledWith('run-2');
    } finally {
      await handler.close();
      f.processes.killAll();
    }
  });

  it('publishes far catalog changes and nothing for an equal copy', async () => {
    const f = fixture({ claude: [{ id: 'one' }] });
    await spawnCaller(f.processes);

    f.delegation.updateCatalog({ claude: [{ id: 'one' }] });
    expect(mcpMock.notify.resourceUpdated).not.toHaveBeenCalled();
    expect(mcpMock.notify.resourcesChanged).not.toHaveBeenCalled();

    f.delegation.updateCatalog({ claude: [{ id: 'two' }] });
    expect(mcpMock.notify.resourceUpdated).toHaveBeenCalledWith('models://catalog');
    expect(mcpMock.notify.resourceUpdated).toHaveBeenCalledWith('models://catalog/claude');
    expect(mcpMock.notify.resourcesChanged).not.toHaveBeenCalled();
    mcpMock.notify.resourceUpdated.mockClear();
    mcpMock.notify.resourcesChanged.mockClear();

    f.delegation.updateCatalog({ claude: [{ id: 'two' }], codex: [{ id: 'x' }] });
    expect(mcpMock.notify.resourceUpdated).toHaveBeenCalledWith('models://catalog');
    expect(mcpMock.notify.resourceUpdated).toHaveBeenCalledWith('models://catalog/codex');
    expect(mcpMock.notify.resourcesChanged).toHaveBeenCalledTimes(1);
    mcpMock.notify.resourceUpdated.mockClear();
    mcpMock.notify.resourcesChanged.mockClear();

    f.processes.killAll();
    f.delegation.updateCatalog({ claude: [{ id: 'three' }] });
    expect(mcpMock.notify.resourceUpdated).not.toHaveBeenCalled();
    expect(mcpMock.notify.resourcesChanged).not.toHaveBeenCalled();
  });

  it('lets a delegated child launch its own child through the same service', async () => {
    const f = fixture();
    await launched(f);

    await farSideExecutor()('harness', { action: 'launch', harness: 'codex', command: 'nested' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(0);

    expect(f.clones.create).toHaveBeenCalledWith('run-2');
    expect(vi.mocked(spawnPty).mock.calls.some(([program]) => program === 'codex')).toBe(true);
    f.processes.killAll();
  });

  it('answers status and result from the far-side record', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();

    const status = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'running' });

    await execute('harness', { action: 'complete', runId: 'run-1', answer: 'all done' }, signal(), CHILD);
    const result = await execute('harness', { action: 'result', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(result.text)).toMatchObject({
      runId: 'run-1', status: 'completed', answer: 'all done', runLink: 'harness://runs/run-1',
    });
    f.processes.killAll();
  });

  it('keeps progress and result state here through a lost link', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();
    f.processes.linkChanged(performance.now());

    await execute('harness', { action: 'progress', runId: 'run-1', message: 'halfway' }, signal(), CHILD);
    await execute('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CHILD);
    const result = await execute('harness', { action: 'result', runId: 'run-1' }, signal(), CALLER);

    expect(JSON.parse(result.text)).toMatchObject({ status: 'completed', answer: 'done' });
    expect(relayedCalls()).toEqual([]);
    f.processes.killAll();
  });

  it('answers a caller-targeted question here and leaves an ordinary question on the relay', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();
    const writes = vi.mocked(spawnPty).mock.results[0]?.value.write as ReturnType<typeof vi.fn>;
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);

    const pending = execute('question', { tab: 'claude run-1', kind: 'ask', question: 'Which port?', audience: 'caller' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(1000);
    const prompt = writes.mock.calls.map(([text]) => text as string).find((text) => text.includes('Delegated question'));
    const questionId = /Delegated question (question-\d+)/.exec(prompt ?? '')?.[1];
    assert(questionId !== undefined, 'expected the question prompt in the caller terminal');

    const answered = await execute('harness', { action: 'answer', runId: 'run-1', questionId, answer: '3000' }, signal(), CALLER);
    expect(answered.isError).toBe(false);
    await expect(pending).resolves.toEqual({ text: '3000', isError: false });
    expect(relayedCalls()).toEqual([]);

    const ordinary = execute('question', ARGS, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);
    const frame = relayedCall();
    expect(relayedCalls()).toHaveLength(1);
    f.processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'yes', isError: false });
    await expect(ordinary).resolves.toEqual({ text: 'yes', isError: false });
    f.processes.killAll();
  });

  it('submits the initial task and follow-up despite unchanged input text on the far host', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockReturnValue({
      text: '❯ pre-existing text', capturedAt: Date.now(), settled: true,
    });
    mockTerminalBusy(f.processes, () => false);
    await launched(f);

    const response = await farSideExecutor()(
      'harness', { action: 'send', runId: 'run-1', message: 'follow-up' }, signal(), CALLER,
    );
    expect(response.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(ptyAt(CHILD_PTY).write.mock.calls.map(([text]) => text)).toEqual([
      expect.stringContaining('fix it'), '\r', '\u{1B}[200~follow-up\u{1B}[201~', '\r',
    ]);
    f.processes.killAll();
  });

  it('blocks a queued follow-up while a relayed question is pending, then drains it', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launched(f);
    const execute = farSideExecutor();
    const toChild = written(CHILD_PTY);
    const toCaller = written(CALLER_PTY);

    // Let the child's first prompt land before a question takes over its terminal.
    await vi.advanceTimersByTimeAsync(1000);

    const pending = execute('question', ARGS, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(0);
    const frame = relayedCall();
    await execute('harness', { action: 'send', runId: 'run-1', message: 'follow-up' }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(1000);
    expect(toChild('follow-up')).toBe(false);

    f.processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'yes', isError: false });
    await expect(pending).resolves.toEqual({ text: 'yes', isError: false });
    await vi.advanceTimersByTimeAsync(1000);
    expect(toChild('follow-up')).toBe(true);
    expect(toCaller('follow-up')).toBe(false);
    f.processes.killAll();
  });

  it('keeps a process blocked while a second relayed question from it is still pending', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launched(f);
    const execute = farSideExecutor();
    const toChild = written(CHILD_PTY);

    await vi.advanceTimersByTimeAsync(1000);

    const first = execute('question', ARGS, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(0);
    const second = execute('question', ARGS, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(0);
    const [firstFrame, secondFrame] = relayedCalls();
    assert(firstFrame !== undefined && secondFrame !== undefined, 'expected two relayed questions');

    await execute('harness', { action: 'send', runId: 'run-1', message: 'follow-up' }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(1000);
    expect(toChild('follow-up')).toBe(false);

    f.processes.mcpResult({ type: 'mcp-result', call: firstFrame.call, text: 'yes', isError: false });
    await expect(first).resolves.toEqual({ text: 'yes', isError: false });
    await vi.advanceTimersByTimeAsync(1000);
    expect(toChild('follow-up')).toBe(false);

    f.processes.mcpResult({ type: 'mcp-result', call: secondFrame.call, text: 'no', isError: false });
    await expect(second).resolves.toEqual({ text: 'no', isError: false });
    await vi.advanceTimersByTimeAsync(1000);
    expect(toChild('follow-up')).toBe(true);
    f.processes.killAll();
  });

  it('releases a caller-targeted question aborted before its listener is registered', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();
    const writes = vi.mocked(spawnPty).mock.results[0]?.value.write as ReturnType<typeof vi.fn>;
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    const controller = new AbortController();
    vi.mocked(send).mockImplementation((frame: ServerFrame) => {
      if (frame.type === 'child-state' && frame.state === 'blocked') controller.abort();
    });

    const pending = execute(
      'question',
      { tab: 'claude run-1', kind: 'ask', question: 'Which port?', audience: 'caller' },
      controller.signal,
      CHILD,
    );
    await vi.advanceTimersByTimeAsync(1000);

    const status = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ status: 'running' });
    await expect(pending).resolves.toEqual({ text: 'Question cancelled.', isError: false });

    const prompt = writes.mock.calls.map(([text]) => text as string).find((text) => text.includes('Delegated question'));
    const questionId = /Delegated question (question-\d+)/.exec(prompt ?? '')?.[1];
    assert(questionId !== undefined, 'expected the question prompt in the caller terminal');
    const late = await execute('harness', { action: 'answer', runId: 'run-1', questionId, answer: '3000' }, signal(), CALLER);
    expect(late.isError).toBe(true);
    f.processes.killAll();
  });

  it('answers every run-addressed action from the far-side record without relaying', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();

    const status = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'running' });

    const listed = await execute('harness', { action: 'list' }, signal(), CALLER);
    expect(JSON.parse(listed.text)).toMatchObject({ runs: [{ runId: 'run-1', status: 'running' }] });

    const sent = await execute('harness', { action: 'send', runId: 'run-1', message: 'keep going' }, signal(), CALLER);
    expect(JSON.parse(sent.text)).toMatchObject({ runId: 'run-1', message: 'keep going' });

    const waited = await execute('harness', { action: 'result', runId: 'run-1', waitMs: 0 }, signal(), CALLER);
    expect(JSON.parse(waited.text)).toMatchObject({ runId: 'run-1', status: 'running' });

    const cancelled = await execute('harness', { action: 'cancel', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(cancelled.text)).toMatchObject({ runId: 'run-1', status: 'cancelled' });

    expect(relayedCalls()).toEqual([]);
    f.processes.killAll();
  });

  it('serves a remote run resource from the far-side record while the near side holds none', async () => {
    const f = fixture();
    await launched(f);
    const readRun = mcpMock.readRun;
    assert(readRun !== undefined, 'expected the run resource reader');

    const snapshot = readRun('run-1', CALLER);
    expect(snapshot.isError).toBe(false);
    expect(JSON.parse(snapshot.text)).toMatchObject({ runId: 'run-1', status: 'running' });

    const foreign = readRun('run-1', { sourceId: 'r2', incarnation: 'r2' });
    expect(foreign).toEqual({ text: 'Harness run not found.', isError: true });
    expect(readRun('run-1')).toEqual({ text: 'Harness run not found.', isError: true });
    expect(relayedCalls()).toEqual([]);
    f.processes.killAll();
  });

  it('keeps the run resource readable after the child tab closes', async () => {
    const f = fixture();
    await launched(f);
    const readRun = mcpMock.readRun;
    assert(readRun !== undefined, 'expected the run resource reader');

    await farSideExecutor()('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CHILD);
    const snapshot = readRun('run-1', CALLER);

    expect(JSON.parse(snapshot.text)).toMatchObject({
      runId: 'run-1', status: 'completed', answer: 'done', runLink: 'harness://runs/run-1',
    });
    f.processes.killAll();
  });

  it.each([
    ['status', { action: 'status', runId: 'run-1' }],
    ['result', { action: 'result', runId: 'run-1' }],
    ['send', { action: 'send', runId: 'run-1', message: 'hello' }],
    ['answer', { action: 'answer', runId: 'run-1', questionId: 'question-1', answer: 'yes' }],
    ['cancel', { action: 'cancel', runId: 'run-1' }],
  ])('refuses %s for a remote run from a foreign caller identity', async (_label, request) => {
    const f = fixture();
    await launched(f);

    const refused = await farSideExecutor()('harness', request, signal(), { sourceId: 'r2', incarnation: 'r2' });

    expect(refused).toEqual({ text: 'Harness run not found.', isError: true });
    expect(relayedCalls()).toEqual([]);
    f.processes.killAll();
  });

  it('refuses a run-addressed action with no identity and a child action from the caller', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();

    expect(await execute('harness', { action: 'status', runId: 'run-1' }, signal()))
      .toEqual({ text: 'Harness run not found.', isError: true });
    expect(await execute('harness', { action: 'status', runId: 'run-1' }, signal(), { sourceId: 'r1' }))
      .toEqual({ text: 'Harness run not found.', isError: true });
    expect(await execute('harness', { action: 'progress', runId: 'run-1', message: 'halfway' }, signal(), CALLER))
      .toEqual({ text: 'Harness run not found.', isError: true });
    expect(await execute('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CALLER))
      .toEqual({ text: 'Harness run not found.', isError: true });
    f.processes.killAll();
  });

  it('refuses a launch while the link is down and admits it once the link returns', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    const execute = farSideExecutor();
    f.processes.linkChanged(performance.now());

    const refused = await execute('harness', { action: 'launch', harness: 'claude', command: 'go' }, signal(), CALLER);
    expect(refused).toEqual({
      text: 'Harness action is unavailable in the current state. Remote caller is disconnected.',
      isError: true,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).not.toHaveBeenCalled();

    f.processes.linkChanged(undefined);
    const admitted = await execute('harness', { action: 'launch', harness: 'claude', command: 'go' }, signal(), CALLER);
    expect(admitted.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).toHaveBeenCalledWith('run-1');
    f.processes.killAll();
  });

  it('keeps a run through a link loss and a reconnect inside the window', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();

    f.processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(30_000);
    f.processes.linkChanged(undefined);
    await vi.advanceTimersByTimeAsync(60_000);

    const status = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'running' });
    expect(f.clones.tracked.has('run-1')).toBe(true);
    f.processes.killAll();
  });

  it('cancels the outstanding run and releases its workspace when the window expires', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();
    const child = vi.mocked(spawnPty).mock.results[1]?.value;

    f.processes.linkChanged(performance.now());
    await vi.advanceTimersByTimeAsync(60_000);

    const status = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'cancelled' });
    expect(child?.kill).toHaveBeenCalledOnce();

    const onExit = vi.mocked(spawnPty).mock.calls[1]?.[3] as { onExit: (id: string, code: number) => void };
    onExit.onExit('run-1', 0);
    expect(f.clones.release).toHaveBeenCalledWith('run-1');
    f.processes.killAll();
  });

  it('cancels at once when an outage is reported already past its window', async () => {
    const f = fixture();
    await launched(f);

    f.processes.linkChanged(performance.now() - 60_000);

    const status = await farSideExecutor()('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'cancelled' });
    f.processes.killAll();
  });

  it('holds caller events through the outage and delivers them after a reconnect', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launched(f);
    const callerWrite = vi.mocked(spawnPty).mock.results[0]?.value.write as ReturnType<typeof vi.fn>;
    const terminalPrompts = (): string[] => callerWrite.mock.calls
      .map(([text]) => text as string)
      .filter((text) => text.includes('event terminal'));

    f.processes.linkChanged(performance.now());
    await farSideExecutor()('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(1000);
    expect(terminalPrompts()).toHaveLength(0);

    f.processes.linkChanged(undefined);
    await vi.advanceTimersByTimeAsync(1000);
    expect(terminalPrompts()).toHaveLength(1);
    f.processes.killAll();
  });

  it('reads, answers, and cancels an existing run while the link is down', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launched(f);
    const execute = farSideExecutor();
    const callerWrite = vi.mocked(spawnPty).mock.results[0]?.value.write as ReturnType<typeof vi.fn>;

    const pending = execute('question', { tab: 'claude run-1', kind: 'ask', question: 'Which port?', audience: 'caller' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(1000);
    const prompt = callerWrite.mock.calls.map(([text]) => text as string).find((text) => text.includes('Delegated question'));
    const questionId = /Delegated question (question-\d+)/.exec(prompt ?? '')?.[1];
    assert(questionId !== undefined, 'expected the question prompt in the caller terminal');

    f.processes.linkChanged(performance.now());
    const status = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'waiting_for_input' });

    const answered = await execute('harness', { action: 'answer', runId: 'run-1', questionId, answer: '3000' }, signal(), CALLER);
    expect(answered.isError).toBe(false);
    await expect(pending).resolves.toEqual({ text: '3000', isError: false });

    const cancelled = await execute('harness', { action: 'cancel', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(cancelled.text)).toMatchObject({ runId: 'run-1', status: 'cancelled' });
    f.processes.killAll();
  });

  it('cancels a caller\'s run and its grandchild when the caller process closes', async () => {
    const f = fixture();
    await launched(f);
    await farSideExecutor()('harness', { action: 'launch', harness: 'codex', command: 'nested' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).toHaveBeenCalledWith('run-2');

    const callerExit = vi.mocked(spawnPty).mock.calls[0]?.[3] as { onExit: (id: string, code: number) => void };
    callerExit.onExit('r1', 0);
    await vi.advanceTimersByTimeAsync(0);

    expect(ptyAt(CHILD_PTY).kill).toHaveBeenCalledOnce();
    expect(ptyAt(GRANDCHILD_PTY).kill).toHaveBeenCalledOnce();
    const grandchild = await farSideExecutor()('harness', { action: 'status', runId: 'run-2' }, signal(), CHILD);
    expect(JSON.parse(grandchild.text)).toMatchObject({ runId: 'run-2', status: 'cancelled' });
    f.processes.killAll();
  });

  it('delivers one terminal event and one child close for a completed remote run', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launched(f);
    const callerWrite = vi.mocked(spawnPty).mock.results[0]?.value.write as ReturnType<typeof vi.fn>;

    await farSideExecutor()('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(1000);

    const terminalPrompts = (): string[] => callerWrite.mock.calls
      .map(([text]) => text as string)
      .filter((text) => text.includes('event terminal'));
    expect(terminalPrompts()).toHaveLength(1);
    expect(terminalPrompts()[0]).toContain('"answer":"done"');
    const closes = send.mock.calls.map(([frame]) => frame).filter((frame) => frame.type === 'child-closed');
    expect(closes).toEqual([{ type: 'child-closed', id: 'run-1', runId: 'run-1', status: 'completed' }]);

    const status = await farSideExecutor()('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'completed' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(terminalPrompts()).toHaveLength(1);
    expect(relayedCalls()).toEqual([]);
    f.processes.killAll();
  });

  it('writes no event prompt for a completed remote run launched with events false', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launched(f, 'claude', { events: false });
    const callerWrite = vi.mocked(spawnPty).mock.results[0]?.value.write as ReturnType<typeof vi.fn>;

    await farSideExecutor()('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(1000);

    expect(callerWrite.mock.calls.map(([text]) => text as string).filter((text) => text.includes('"event":'))).toEqual([]);
    const status = await farSideExecutor()('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'completed' });
    const result = await farSideExecutor()('harness', { action: 'result', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(result.text)).toMatchObject({
      runId: 'run-1', status: 'completed', answer: 'done', runLink: 'harness://runs/run-1',
    });
    f.processes.killAll();
  });

  // A settled run's child lingers in the process table until its PTY exits. The inventory must stop
  // naming the run at settlement, or an attach in that window would re-project a closed child.
  it('withdraws a settled run\'s child from the inventory before its process exits', async () => {
    const f = fixture();
    await launched(f);
    expect(f.processes.states().find((process) => process.id === 'run-1')).toMatchObject({ runId: 'run-1' });

    await farSideExecutor()('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(0);

    const child = f.processes.states().find((process) => process.id === 'run-1');
    expect(child).toMatchObject({ id: 'run-1', harness: 'claude', cwd: path.join(f.root, 'run-1') });
    expect(child).not.toHaveProperty('runId');
    expect(child).not.toHaveProperty('title');
    expect(child).not.toHaveProperty('caller');
    f.processes.killAll();
  });

  it('follows the delegated child transcript from its run clone and forgets it when the child finishes', async () => {
    const followTranscript = vi.fn(), forgetTranscript = vi.fn();
    const f = fixture(undefined, undefined, undefined, undefined, { followTranscript, forgetTranscript });
    await launched(f);

    expect(followTranscript).toHaveBeenCalledWith('run-1', 'claude', path.join(f.root, 'run-1'), undefined);

    const child = vi.mocked(spawnPty).mock.calls[1]?.[3] as { onExit: (id: string, code: number) => void };
    child.onExit('run-1', 0);
    await vi.advanceTimersByTimeAsync(0);

    expect(forgetTranscript).toHaveBeenCalledWith('run-1');
    f.processes.killAll();
  });

  it('withdraws a child cancelled by its tab close before its process exits', async () => {
    const f = fixture();
    await launched(f);

    f.processes.kill('run-1');
    await vi.advanceTimersByTimeAsync(0);

    const child = f.processes.states().find((process) => process.id === 'run-1');
    expect(child).toBeDefined();
    expect(child).not.toHaveProperty('runId');
    f.processes.killAll();
  });

  // The near side closes a projected child tab through the ordinary close walk, which kills the
  // child's remote PTY. That kill is the close intent: the run must settle cancelled like a local
  // tab close, and the exit it causes must not overwrite it.
  it('settles a projected child cancelled when the near side closes its tab', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();
    const child = vi.mocked(spawnPty).mock.calls[1]?.[3] as { onExit: (id: string, code: number) => void };

    f.processes.kill('run-1');
    child.onExit('run-1', 0);
    await vi.advanceTimersByTimeAsync(0);

    const closed = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(closed.text)).toMatchObject({ runId: 'run-1', status: 'cancelled', reason: 'Child tab closed.' });
    expect(send).toHaveBeenCalledWith({ type: 'child-closed', id: 'run-1', runId: 'run-1', status: 'cancelled' });
    expect(f.clones.release).toHaveBeenCalledWith('run-1');
    f.processes.killAll();
  });

  it('settles a projected child failed when its harness exits on its own', async () => {
    const f = fixture();
    await launched(f);
    const child = vi.mocked(spawnPty).mock.calls[1]?.[3] as { onExit: (id: string, code: number) => void };

    child.onExit('run-1', 1);

    const status = await farSideExecutor()('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'failed', reason: 'Child harness exited.' });
    f.processes.killAll();
  });

  it('leaves a completed run unchanged when its tab closes afterwards', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();
    const child = vi.mocked(spawnPty).mock.calls[1]?.[3] as { onExit: (id: string, code: number) => void };

    await execute('harness', { action: 'complete', runId: 'run-1', answer: 'done' }, signal(), CHILD);
    f.processes.kill('run-1');
    child.onExit('run-1', 0);

    const result = await execute('harness', { action: 'result', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(result.text)).toMatchObject({ runId: 'run-1', status: 'completed', answer: 'done' });
    f.processes.killAll();
  });

  // The run host owns a delegated child, so it owns the child's usage-limit resume too: the record
  // is badged, the caller gets blocked and resumed events, and the near-side tab schedule is never
  // asked to resume this child.
  function childScreen(id: string, text: string): void {
    messageBus.emit('pty', { type: 'data', id, data: text });
  }

  function written(index: number): (text: string) => boolean {
    const { write } = ptyAt(index);
    return (text) => write.mock.calls.some(([data]) => typeof data === 'string' && data.includes(text));
  }

  it('fails and closes a remote Codex child that needs to sign in', async () => {
    const f = fixture();
    await launched(f, 'codex');
    const execute = farSideExecutor();
    await execute('harness', { action: 'send', runId: 'run-1', message: 'follow-up' }, signal(), CALLER);

    childScreen('run-1', 'Welcome to Codex\r\n> 1. Sign in with ChatGPT\r\nPress enter to continue');
    await vi.advanceTimersByTimeAsync(2500);

    const result = await execute('harness', { action: 'result', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(result.text)).toMatchObject({
      status: 'failed', reason: 'Codex requires sign-in on the host running this harness.',
    });
    expect(ptyAt(CHILD_PTY).write).not.toHaveBeenCalled();
    expect(ptyAt(CHILD_PTY).kill).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith({ type: 'child-closed', id: 'run-1', runId: 'run-1', status: 'failed' });

    vi.mocked(spawnPty).mock.calls[CHILD_PTY]?.[3].onExit('run-1', 0);
    expect(f.clones.release).toHaveBeenCalledExactlyOnceWith('run-1');
    const afterExit = await execute('harness', { action: 'result', runId: 'run-1' }, signal(), CALLER);
    expect(afterExit.text).toBe(result.text);
    f.processes.killAll();
  });

  it('pauses a delegated child on a far-side limit and resumes it from this host', async () => {
    const f = fixture();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launched(f);
    const execute = farSideExecutor();
    const toCaller = written(CALLER_PTY);
    const toChild = written(CHILD_PTY);

    childScreen('run-1', 'Claude usage limit reached. Your limit will reset in 5 minutes.\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);

    const paused = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(paused.text)).toMatchObject({
      status: 'waiting_for_usage_limit', resumeAt: '2026-12-07T00:06:00.000Z',
    });
    await vi.advanceTimersByTimeAsync(300);
    expect(toCaller('event blocked')).toBe(true);

    await vi.advanceTimersByTimeAsync(6 * 60_000);
    expect(toChild('resume the task you were working on.')).toBe(true);
    expect(toCaller('resume the task you were working on.')).toBe(false);

    childScreen('run-1', '\u{1B}[2J\u{1B}[HAll done. Anything else?\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);
    const resumed = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(resumed.text)).toMatchObject({ status: 'running' });
    await vi.advanceTimersByTimeAsync(300);
    expect(toCaller('event resumed')).toBe(true);
    f.processes.killAll();
  });

  it('mirrors a delegated Codex limit here instead of reporting it to the client', async () => {
    const f = fixture();
    vi.setSystemTime(new Date('2026-12-07T00:00:00.000Z'));
    await launched(f, 'codex');
    const execute = farSideExecutor();
    const toCaller = written(CALLER_PTY);
    const toChild = written(CHILD_PTY);

    childScreen('run-1', '■ You’ve hit your usage limit. Upgrade to Pro, or try again in 5 minutes.\r\n> ');
    await vi.advanceTimersByTimeAsync(2500);

    const statusReply = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    const paused = JSON.parse(statusReply.text) as { status: string; resumeAt?: string };
    expect(paused.status).toBe('waiting_for_usage_limit');
    expect(paused.resumeAt).toBeDefined();
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'resume-event' }));

    await vi.advanceTimersByTimeAsync(7 * 60_000);
    expect(toChild('resume the task you were working on.')).toBe(true);
    expect(toCaller('resume the task you were working on.')).toBe(false);

    childScreen('run-1', '\u{1B}[2J\u{1B}[HAll done.\r\n> ');
    await vi.advanceTimersByTimeAsync(2500);
    const resumed = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(resumed.text)).toMatchObject({ status: 'running' });
    f.processes.killAll();
  });

  it('keeps a delegated child blocked on a Claude native wait with no fallback', async () => {
    const f = fixture();
    await launched(f);
    const execute = farSideExecutor();
    const toChild = written(CHILD_PTY);

    childScreen('run-1', 'Claude usage limit reached. Your limit will reset in 5 minutes.\r\nWaiting for the limit to reset…\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);

    const paused = await execute('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(paused.text)).toMatchObject({
      status: 'waiting_for_usage_limit', resumeAt: '2026-12-07T00:06:00.000Z',
    });

    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(toChild('resume the task you were working on.')).toBe(false);
    f.processes.killAll();
  });

  it('walks a remote role launch through the relay, retrying an exact repeat entry', async () => {
    const { relay, calls } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [
        { harness: 'codex', model: 'codex-model' },
        { harness: 'codex', model: 'codex-model' },
        { harness: 'claude', model: 'claude-model', effort: 'high' },
      ],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    const admitted = await launchedRole(f, ' planning ');
    expect(admitted.isError).toBe(false);
    expect(calls).toEqual(['roles']);
    expect(f.clones.create).toHaveBeenCalledTimes(1);

    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);
    expect(ptyAt(CHILD_PTY).kill).toHaveBeenCalledOnce();
    expect(ptyAt(CHILD_PTY).write).not.toHaveBeenCalled();
    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).toHaveBeenCalledTimes(2);
    expect(f.clones.create.mock.invocationCallOrder[0]).toBeLessThan(f.clones.release.mock.invocationCallOrder[0] ?? 0);
    expect(f.clones.release.mock.invocationCallOrder[0]).toBeLessThan(f.clones.create.mock.invocationCallOrder[1] ?? 0);

    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);
    exitChildAt(GRANDCHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);
    mockTerminalBusy(f.processes, () => false);
    await vi.advanceTimersByTimeAsync(1000);

    expect(vi.mocked(spawnPty).mock.calls.slice(1).map(([program]) => program)).toEqual(['codex', 'codex', 'claude']);
    expect(written(3)('fix it')).toBe(true);
    expect(written(3)('red')).toBe(true);
    expect(await runView(f)).toMatchObject({
      runId: 'run-1',
      status: 'running',
      attempts: [
        { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: SIGN_IN_ERROR },
        { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: SIGN_IN_ERROR },
        { harness: 'claude', model: 'claude-model', effort: 'high', outcome: 'running' },
      ],
    });
    f.processes.killAll();
  });

  it('advances a remote role attempt on a limit after the task was typed but before any commit', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    mockTerminalBusy(f.processes, () => false);
    await launchedRole(f);
    await vi.advanceTimersByTimeAsync(1000);
    expect(written(CHILD_PTY)('fix it')).toBe(true);

    childScreen('run-1', 'Claude usage limit reached. Your limit will reset in 5 minutes.\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);
    expect(await runView(f)).toMatchObject({ status: 'running' });
    expect(ptyAt(CHILD_PTY).kill).toHaveBeenCalledOnce();
    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);

    expect(written(GRANDCHILD_PTY)('fix it')).toBe(true);
    expect(await runView(f)).toMatchObject({
      status: 'running',
      attempts: [
        { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'Usage limit reached.' },
        { harness: 'codex', model: 'codex-model', outcome: 'running' },
      ],
    });
    f.processes.killAll();
  });

  it('parks the same far child on a limit first observed after a progress report commits the attempt', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);
    await launchedRole(f);
    const execute = farSideExecutor();
    await execute('harness', { action: 'progress', runId: 'run-1', message: 'working on it' }, signal(), CHILD);

    childScreen('run-1', 'Claude usage limit reached. Your limit will reset in 5 minutes.\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);
    expect(await runView(f)).toMatchObject({
      status: 'waiting_for_usage_limit',
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'served' }],
      servedBy: { harness: 'claude', model: 'claude-model' },
    });
    expect(f.clones.create).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(6 * 60_000);
    expect(written(CHILD_PTY)('resume the task you were working on.')).toBe(true);
    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);

    childScreen('run-1', '\u{1B}[2J\u{1B}[HAll done. Anything else?\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);
    expect(await runView(f)).toMatchObject({
      status: 'running',
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'served' }],
      servedBy: { harness: 'claude', model: 'claude-model' },
    });
    f.processes.killAll();
  });

  it('advances a remote role attempt when clone creation fails, leaving no lease tracked for it', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    const secondClone = Promise.withResolvers<{ dir: string }>();
    f.clones.create
      .mockImplementationOnce(async () => ({ error: 'clone provisioning failed' }) as unknown as { dir: string })
      .mockImplementationOnce(async (label) => {
        const result = await secondClone.promise;
        f.clones.tracked.add(label);
        return result;
      });
    await launchedRole(f);
    await vi.advanceTimersByTimeAsync(0);

    expect(f.clones.create).toHaveBeenCalledTimes(2);
    expect(f.clones.tracked.size).toBe(0);
    expect(await runView(f)).toMatchObject({
      runId: 'run-1',
      status: 'provisioning',
      attempts: [
        { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'clone provisioning failed' },
        { harness: 'codex', model: 'codex-model', outcome: 'running' },
      ],
    });

    mkdirSync(path.join(f.root, 'run-1'), { recursive: true });
    secondClone.resolve({ dir: path.join(f.root, 'run-1') });
    await vi.advanceTimersByTimeAsync(0);

    expect(f.clones.tracked).toEqual(new Set(['run-1']));
    expect(vi.mocked(spawnPty).mock.calls.map(([program]) => program)).toEqual(['opencode', 'codex']);
    f.processes.killAll();
  });

  it('advances a remote role attempt when the child spawn fails, releasing its lease', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    const callerPty = { id: 'pty-caller', program: 'opencode', write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
    vi.mocked(spawnPty)
      .mockImplementationOnce(() => callerPty)
      .mockImplementationOnce(() => { throw new Error('spawn failed'); });
    await launchedRole(f);
    await vi.advanceTimersByTimeAsync(0);

    expect(f.clones.create).toHaveBeenCalledTimes(2);
    expect(f.clones.create.mock.invocationCallOrder[0]).toBeLessThan(f.clones.release.mock.invocationCallOrder[0] ?? 0);
    expect(f.clones.release.mock.invocationCallOrder[0]).toBeLessThan(f.clones.create.mock.invocationCallOrder[1] ?? 0);
    expect(f.clones.tracked).toEqual(new Set(['run-1']));
    expect(vi.mocked(spawnPty).mock.calls.map(([program]) => program)).toEqual(['opencode', 'claude', 'codex']);
    expect(await runView(f)).toMatchObject({
      runId: 'run-1',
      status: 'running',
      attempts: [
        { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'spawn failed' },
        { harness: 'codex', model: 'codex-model', outcome: 'running' },
      ],
    });
    f.processes.killAll();
  });

  it('parks the same far child on a limit after a busy tick commits it with no progress report', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    let childBusy = false;
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, (id) => id === 'run-1' && childBusy);
    await launchedRole(f);
    await vi.advanceTimersByTimeAsync(1000);
    expect(written(CHILD_PTY)('fix it')).toBe(true);
    const beforeCommit = await runView(f);
    expect(beforeCommit).not.toHaveProperty('servedBy');
    expect(beforeCommit).not.toHaveProperty('progress');

    const execute = farSideExecutor();
    await execute('harness', { action: 'send', runId: 'run-1', message: 'follow-up' }, signal(), CALLER);
    childBusy = true;
    await vi.advanceTimersByTimeAsync(250);
    const committed = await runView(f);
    expect(committed).toMatchObject({
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'served' }],
      servedBy: { harness: 'claude', model: 'claude-model' },
    });
    expect(committed).not.toHaveProperty('progress');

    childScreen('run-1', 'Claude usage limit reached. Your limit will reset in 5 minutes.\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);
    expect(await runView(f)).toMatchObject({
      status: 'waiting_for_usage_limit',
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'served' }],
      servedBy: { harness: 'claude', model: 'claude-model' },
    });
    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);
    expect(ptyAt(CHILD_PTY).kill).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(6 * 60_000);
    expect(written(CHILD_PTY)('resume the task you were working on.')).toBe(true);
    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);

    childBusy = false;
    childScreen('run-1', '\u{1B}[2J\u{1B}[HAll done. Anything else?\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);
    expect(await runView(f)).toMatchObject({
      status: 'running',
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'served' }],
      servedBy: { harness: 'claude', model: 'claude-model' },
    });
    f.processes.killAll();
  });

  it('delivers a follow-up queued before the first prompt shifts behind the retained prompt on the next attempt', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    const writesOf = (index: number): string => ptyAt(index).write.mock.calls.map(([text]) => String(text)).join('');
    const occurrences = (text: string, needle: string): number => text.split(needle).length - 1;
    await launchedRole(f);
    const execute = farSideExecutor();
    const sent = await execute('harness', { action: 'send', runId: 'run-1', message: 'queued follow-up' }, signal(), CALLER);
    expect(sent.isError).toBe(false);
    expect(written(CHILD_PTY)('fix it')).toBe(false);

    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);
    expect(ptyAt(CHILD_PTY).kill).toHaveBeenCalledOnce();
    expect(ptyAt(CHILD_PTY).write).not.toHaveBeenCalled();
    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);
    mockTerminalBusy(f.processes, () => false);
    await vi.advanceTimersByTimeAsync(1000);

    const nextWrites = writesOf(GRANDCHILD_PTY);
    expect(occurrences(nextWrites, 'fix it')).toBe(1);
    expect(occurrences(nextWrites, 'queued follow-up')).toBe(1);
    expect(nextWrites.indexOf('fix it')).toBeLessThan(nextWrites.indexOf('queued follow-up'));
    expect(writesOf(CHILD_PTY)).toBe('');
    expect(await runView(f)).toMatchObject({
      runId: 'run-1',
      status: 'running',
      attempts: [
        { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: SIGN_IN_ERROR },
        { harness: 'claude', model: 'claude-model', outcome: 'running' },
      ],
    });
    f.processes.killAll();
  });

  it('delivers a follow-up queued after the first prompt shifts behind the retained prompt on the next attempt', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    mockTerminalBusy(f.processes, () => false);
    const writesOf = (index: number): string => ptyAt(index).write.mock.calls.map(([text]) => String(text)).join('');
    const occurrences = (text: string, needle: string): number => text.split(needle).length - 1;
    await launchedRole(f);
    await vi.advanceTimersByTimeAsync(1000);
    expect(written(CHILD_PTY)('fix it')).toBe(true);
    expect(occurrences(writesOf(CHILD_PTY), 'fix it')).toBe(1);

    const execute = farSideExecutor();
    const pendingQuestion = execute('question', ARGS, signal(), CHILD);
    await vi.advanceTimersByTimeAsync(0);
    const frame = relayedCall();
    await execute('harness', { action: 'send', runId: 'run-1', message: 'queued follow-up' }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(1000);
    expect(written(CHILD_PTY)('queued follow-up')).toBe(false);

    childScreen('run-1', 'Claude usage limit reached. Your limit will reset in 5 minutes.\r\n❯ ');
    await vi.advanceTimersByTimeAsync(2500);
    expect(ptyAt(CHILD_PTY).kill).toHaveBeenCalledOnce();
    expect(await runView(f)).toMatchObject({
      runId: 'run-1',
      status: 'running',
      attempts: [
        { harness: 'claude', model: 'claude-model', outcome: 'advanced', error: 'Usage limit reached.' },
        { harness: 'codex', model: 'codex-model', outcome: 'running' },
      ],
    });
    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);
    f.processes.mcpResult({ type: 'mcp-result', call: frame.call, text: 'yes', isError: false });
    await expect(pendingQuestion).resolves.toEqual({ text: 'yes', isError: false });
    await vi.advanceTimersByTimeAsync(1000);

    const nextWrites = writesOf(GRANDCHILD_PTY);
    expect(occurrences(nextWrites, 'fix it')).toBe(1);
    expect(occurrences(nextWrites, 'queued follow-up')).toBe(1);
    expect(nextWrites.indexOf('fix it')).toBeLessThan(nextWrites.indexOf('queued follow-up'));
    expect(occurrences(writesOf(CHILD_PTY), 'fix it')).toBe(1);
    expect(occurrences(writesOf(CHILD_PTY), 'queued follow-up')).toBe(0);
    f.processes.killAll();
  });

  it('advances past an entry the far catalog does not know before leasing anything for it', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'far-unknown' }, { harness: 'claude', model: 'claude-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await launchedRole(f);
    await vi.advanceTimersByTimeAsync(0);

    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(f.clones.create).toHaveBeenCalledWith('run-1');
    expect(f.clones.release).not.toHaveBeenCalled();
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);
    expect(await runView(f)).toMatchObject({
      status: 'running',
      attempts: [
        { harness: 'claude', model: 'far-unknown', outcome: 'advanced', error: 'Unknown model for harness "claude".' },
        { harness: 'claude', model: 'claude-model', outcome: 'running' },
      ],
    });
    f.processes.killAll();
  });

  it('exhausts a remote role walk with the exact multi-line reason including the far-refused attempt', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'far-unknown' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await launchedRole(f, ' planning ');
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).toHaveBeenCalledTimes(1);

    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);
    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);

    const view = await runView(f);
    expect(view).toMatchObject({
      runId: 'run-1',
      status: 'failed',
      reason: [
        'every model in the Planning role failed.',
        '- claude far-unknown: Unknown model for harness "claude".',
        `- codex codex-model: ${SIGN_IN_ERROR}`,
      ].join('\n'),
      attempts: [
        { harness: 'claude', model: 'far-unknown', outcome: 'advanced', error: 'Unknown model for harness "claude".' },
        { harness: 'codex', model: 'codex-model', outcome: 'failed', error: SIGN_IN_ERROR },
      ],
    });
    expect(view).not.toHaveProperty('servedBy');
    expect(f.clones.tracked.size).toBe(0);
    f.processes.killAll();
  });

  it('advances a remote role attempt on an OpenCode session-selection refusal before any prompt', async () => {
    const fakeApi: OpenCodeApiRunner = async (args, cwd) => {
      switch (args[0]) {
        case 'session.list': { return sessionList(cwd); }
        case 'session.get': { return measuredModel('glm-5.2'); }
        default: { return { ok: true }; }
      }
    };
    const catalog: ModelCatalog = {
      opencode: [{ id: 'opencode-go/deepseek-v4-pro' }],
      claude: [{ id: 'claude-model' }],
    };
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [
        { harness: 'opencode', model: 'opencode-go/deepseek-v4-pro' },
        { harness: 'claude', model: 'claude-model' },
      ],
    }]));
    const f = fixture(catalog, fakeApi, undefined, relay);
    const { childWrite, childKill } = separatePtys();
    await launchedRole(f);
    await vi.advanceTimersByTimeAsync(0);

    expect(childKill).toHaveBeenCalledOnce();
    expect(childWrite).not.toHaveBeenCalled();
    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);

    expect(await runView(f)).toMatchObject({
      status: 'running',
      attempts: [
        {
          harness: 'opencode', model: 'opencode-go/deepseek-v4-pro', outcome: 'advanced',
          error: 'OpenCode did not apply the requested model "opencode-go/deepseek-v4-pro".',
        },
        { harness: 'claude', model: 'claude-model', outcome: 'running' },
      ],
    });
    f.processes.killAll();
  });

  it('unregisters a remote role attempt that settles during OpenCode session creation, leaving no clone behind', async () => {
    const created = Promise.withResolvers<OpenCodeApiResult>();
    const createEntered = Promise.withResolvers<boolean>();
    const fakeApi: OpenCodeApiRunner = async (args, cwd) => {
      switch (args[0]) {
        case 'session.create': { createEntered.resolve(true); return created.promise; }
        case 'session.list': { return sessionList(cwd); }
        case 'session.get': { return measuredModel('opencode-go/deepseek-v4-pro'); }
        default: { return { ok: true }; }
      }
    };
    const catalog: ModelCatalog = {
      opencode: [{ id: 'opencode-go/deepseek-v4-pro' }],
      claude: [{ id: 'claude-model' }],
    };
    let listing = roleListing([{
      name: 'Planning',
      models: [
        { harness: 'opencode', model: 'opencode-go/deepseek-v4-pro' },
        { harness: 'claude', model: 'claude-model' },
      ],
    }]);
    const { relay } = fakeRolesRelay(() => listing);
    const f = fixture(catalog, fakeApi, undefined, relay);
    await launchedRole(f);
    await createEntered.promise;
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(1);
    expect(f.clones.tracked).toEqual(new Set(['run-1']));

    await farSideExecutor()('harness', { action: 'cancel', runId: 'run-1' }, signal(), CALLER);
    created.resolve({ ok: true, data: { data: { id: 'ses-1' } } });
    await vi.advanceTimersByTimeAsync(0);

    expect(await runView(f)).toMatchObject({ status: 'cancelled', reason: 'Caller cancelled.' });
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(1);
    expect(f.clones.tracked.size).toBe(0);

    listing = roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }],
    }]);
    await farSideExecutor()(
      'harness', { action: 'launch', role: 'Planning', command: 'fix it', context: 'red' }, signal(), CALLER,
    );
    await vi.advanceTimersByTimeAsync(0);

    expect(f.clones.create).toHaveBeenCalledWith('run-2');
    expect(f.clones.tracked).toEqual(new Set(['run-2']));
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);
    expect(await runView(f, 'run-2')).toMatchObject({
      status: 'running',
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'running' }],
    });
    f.processes.killAll();
  });

  it('settles a remote role run with no fallback on an unexplained exit after progress, keeping servedBy', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await launchedRole(f);
    const execute = farSideExecutor();
    await execute('harness', { action: 'progress', runId: 'run-1', message: 'working on it' }, signal(), CHILD);

    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);

    expect(await runView(f)).toMatchObject({
      status: 'failed',
      reason: 'Child harness exited.',
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'failed', error: 'Child harness exited.' }],
      servedBy: { harness: 'claude', model: 'claude-model' },
    });
    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(f.clones.tracked.size).toBe(0);
    f.processes.killAll();
  });

  it('starts no next remote entry after cancellation during an attempt', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await launchedRole(f);
    await farSideExecutor()('harness', { action: 'cancel', runId: 'run-1' }, signal(), CALLER);
    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);

    expect(await runView(f)).toMatchObject({ status: 'cancelled', reason: 'Caller cancelled.' });
    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);
    f.processes.killAll();
  });

  it('starts no next remote entry after the one launch deadline expires during an attempt', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    mockTerminalBusy(f.processes, () => false);
    await launchedRole(f, 'Planning', { timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);

    expect(await runView(f)).toMatchObject({ status: 'timed_out', reason: 'Deadline reached.' });
    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);
    f.processes.killAll();
  });

  it('admits a later remote entry against the far catalog copy current at its attempt', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'new-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await launchedRole(f);
    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);
    f.delegation.updateCatalog({
      codex: [{ id: 'codex-model' }],
      claude: [{ id: 'new-model' }],
    });
    exitChildAt(CHILD_PTY);
    await vi.advanceTimersByTimeAsync(0);

    expect(vi.mocked(spawnPty).mock.calls[2]?.[0]).toBe('claude');
    expect(vi.mocked(spawnPty).mock.calls[2]?.[1]).toContain('new-model');
    expect(await runView(f)).toMatchObject({
      attempts: [
        { harness: 'codex', model: 'codex-model', outcome: 'advanced', error: SIGN_IN_ERROR },
        { harness: 'claude', model: 'new-model', outcome: 'running' },
      ],
    });
    f.processes.killAll();
  });

  it('settles a remote role attempt cancelled when the near side closes its projected tab', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([{
      name: 'Planning',
      models: [{ harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await launchedRole(f);
    f.processes.kill('run-1');
    childScreen('run-1', SIGN_IN_SCREEN);
    await vi.advanceTimersByTimeAsync(2500);

    expect(await runView(f)).toMatchObject({ status: 'cancelled', reason: 'Child tab closed.' });
    expect(f.clones.create).toHaveBeenCalledTimes(1);
    expect(vi.mocked(spawnPty).mock.calls).toHaveLength(2);
    f.processes.killAll();
  });

  it('refuses an unknown role and an empty role before any run or clone exists', async () => {
    const { relay } = fakeRolesRelay(() => roleListing([
      { name: 'Planning', models: [{ harness: 'claude', model: 'claude-model' }] },
      { name: 'Empty', models: [] },
    ]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await spawnCaller(f.processes);
    const execute = farSideExecutor();

    const unknown = await execute('harness', { action: 'launch', role: '  Nope  ', command: 'fix it' }, signal(), CALLER);
    expect(unknown).toEqual({ text: 'Invalid harness request. Unknown role "Nope".', isError: true });
    const empty = await execute('harness', { action: 'launch', role: 'empty', command: 'fix it' }, signal(), CALLER);
    expect(empty).toEqual({ text: 'Invalid harness request. Role "Empty" lists no models.', isError: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).not.toHaveBeenCalled();
    const listed = await execute('harness', { action: 'list' }, signal(), CALLER);
    expect(JSON.parse(listed.text)).toMatchObject({ runs: [] });
    f.processes.killAll();
  });

  it('refuses a role launch when the relay fails, then admits the same requestId once it answers', async () => {
    let answering = false;
    const calls: string[] = [];
    const relay: ToolExecutor = async (tool) => {
      calls.push(tool);
      return answering
        ? { text: roleListing([{ name: 'Planning', models: [{ harness: 'claude', model: 'claude-model' }] }]), isError: false }
        : { text: 'Janissary is not connected.', isError: true };
    };
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await spawnCaller(f.processes);
    const execute = farSideExecutor();
    const launch = { action: 'launch', role: 'Planning', command: 'fix it', requestId: 'req-relay' };

    const refused = await execute('harness', launch, signal(), CALLER);
    expect(refused).toEqual({
      text: 'Harness action is unavailable in the current state. Janissary is not connected.',
      isError: true,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).not.toHaveBeenCalled();
    const listed = await execute('harness', { action: 'list' }, signal(), CALLER);
    expect(JSON.parse(listed.text)).toMatchObject({ runs: [] });

    answering = true;
    const admitted = await execute('harness', launch, signal(), CALLER);
    expect(admitted.isError).toBe(false);
    expect(JSON.parse(admitted.text)).toMatchObject({ runId: 'run-1' });
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).toHaveBeenCalledWith('run-1');
    expect(calls).toEqual(['roles', 'roles']);
    f.processes.killAll();
  });

  it('refuses a role launch whose relayed listing cannot be parsed', async () => {
    const { relay } = fakeRolesRelay(() => '{"roles":[{"name":"Planning","description":"","models":"nope"}]}');
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await spawnCaller(f.processes);
    const refused = await farSideExecutor()('harness', { action: 'launch', role: 'Planning', command: 'fix it' }, signal(), CALLER);
    expect(refused).toEqual({
      text: 'Harness action is unavailable in the current state. Roles listing is malformed.',
      isError: true,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).not.toHaveBeenCalled();
    f.processes.killAll();
  });

  it('refuses a far role launch with no connected relay after the grace window', async () => {
    const f = fixture(ROLE_CATALOG);
    await spawnCaller(f.processes);
    f.processes.linkChanged(performance.now() - 60_000);
    const refused = await farSideExecutor()('harness', { action: 'launch', role: 'Planning', command: 'fix it' }, signal(), CALLER);
    expect(refused).toEqual({
      text: 'Harness action is unavailable in the current state. Janissary is not connected.',
      isError: true,
    });
    expect(f.clones.create).not.toHaveBeenCalled();
    f.processes.killAll();
  });

  it('refuses a remote role launch with no relay bound at all', async () => {
    const f = fixture(ROLE_CATALOG);
    const refused = await f.delegation.harness(
      'harness',
      { action: 'launch', launch: { role: 'Planning', command: 'fix it' } },
      signal(),
      CALLER,
    );
    expect(refused).toEqual({
      text: 'Harness action is unavailable in the current state. Janissary is not connected.',
      isError: true,
    });
    expect(f.clones.create).not.toHaveBeenCalled();
    f.processes.killAll();
  });

  it('walks two concurrent remote role launches over interleaved relay answers with their own snapshots', async () => {
    const answers: Array<(result: { text: string; isError: boolean }) => void> = [];
    const relay: ToolExecutor = () => new Promise((resolve) => { answers.push(resolve); });
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await spawnCaller(f.processes);
    const execute = farSideExecutor();

    const alpha = execute('harness', { action: 'launch', role: 'Alpha', command: 'alpha task' }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);
    const beta = execute('harness', { action: 'launch', role: 'Beta', command: 'beta task' }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);
    expect(answers).toHaveLength(2);

    answers[1]?.({
      text: roleListing([{ name: 'Beta', models: [{ harness: 'codex', model: 'codex-model' }] }]),
      isError: false,
    });
    const betaResult = await beta;
    expect(betaResult.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    answers[0]?.({
      text: roleListing([{ name: 'Alpha', models: [{ harness: 'claude', model: 'claude-model' }] }]),
      isError: false,
    });
    const alphaResult = await alpha;
    expect(alphaResult.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);

    expect(await runView(f, 'run-1')).toMatchObject({
      attempts: [{ harness: 'codex', model: 'codex-model', outcome: 'running' }],
    });
    expect(await runView(f, 'run-2')).toMatchObject({
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'running' }],
    });
    f.processes.killAll();
  });

  it('resolves a remote role launch over the real relay frame bound by the endpoint', async () => {
    const f = fixture(ROLE_CATALOG);
    await spawnCaller(f.processes);
    const pending = farSideExecutor()('harness', { action: 'launch', role: 'Planning', command: 'fix it' }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);
    const frame = relayedCall();
    expect(frame.tool).toBe('roles');
    f.processes.mcpResult({
      type: 'mcp-result',
      call: frame.call,
      text: roleListing([{ name: 'Planning', models: [{ harness: 'claude', model: 'claude-model' }] }]),
      isError: false,
    });
    const admitted = await pending;
    expect(admitted.isError).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.clones.create).toHaveBeenCalledWith('run-1');
    expect(await runView(f)).toMatchObject({
      attempts: [{ harness: 'claude', model: 'claude-model', outcome: 'running' }],
    });
    f.processes.killAll();
  });

  it('refuses a remote role launch from an unresolvable caller before any relay read', async () => {
    const { relay, calls } = fakeRolesRelay(() => roleListing([{
      name: 'Planning', models: [{ harness: 'claude', model: 'claude-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await spawnCaller(f.processes);
    const refused = await farSideExecutor()(
      'harness', { action: 'launch', role: 'Planning', command: 'fix it' }, signal(), { sourceId: 'r1' },
    );
    expect(refused).toEqual({ text: 'Harness action is unavailable in the current state.', isError: true });
    expect(calls).toEqual([]);
    f.processes.killAll();
  });

  it('launches explicitly with a relay bound without triggering a relay read', async () => {
    const { relay, calls } = fakeRolesRelay(() => roleListing([{
      name: 'Planning', models: [{ harness: 'claude', model: 'claude-model' }],
    }]));
    const f = fixture(ROLE_CATALOG, undefined, undefined, relay);
    await launched(f);
    expect(calls).toEqual([]);
    expect(f.clones.create).toHaveBeenCalledWith('run-1');
    f.processes.killAll();
  });

  it('launches explicitly with no relay bound at all', async () => {
    const f = fixture(ROLE_CATALOG);
    await launched(f);
    expect(f.clones.create).toHaveBeenCalledWith('run-1');
    expect(vi.mocked(spawnPty).mock.calls.some(([program]) => program === 'claude')).toBe(true);
    f.processes.killAll();
  });

  it('still reports an ordinary remote tab\'s limit to the client', async () => {
    const f = fixture();
    await spawnCaller(f.processes);
    await f.processes.spawn({
      type: 'spawn', id: 'r2', program: 'codex', command: 'codex', mode: 'pty',
      harness: 'codex', cols: 80, rows: 24, autoResume: true,
    });

    childScreen('r2', '■ You’ve hit your usage limit. Upgrade to Pro, or try again in 5 minutes.\r\n> ');
    await vi.advanceTimersByTimeAsync(2500);

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'resume-event', id: 'r2' }));
    const ordinaryTabPty = 1;
    expect(written(ordinaryTabPty)('resume the task you were working on.')).toBe(false);
    f.processes.killAll();
  });

  // The far host selects an OpenCode child's model through the same private session the local
  // launch uses, so these tests inject the API runner and keep the caller's PTY apart from the
  // child's.
  const OPEN_CODE_MODEL = 'opencode-go/deepseek-v4-pro';
  const SESSION_CREATED = Date.parse('2026-12-07T00:00:00.000Z') + 1;

  function separatePtys(): { childWrite: ReturnType<typeof vi.fn>; childKill: ReturnType<typeof vi.fn> } {
    const caller = { id: 'pty-caller', program: 'opencode', write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
    const child = { id: 'pty-child', program: 'opencode', write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
    vi.mocked(spawnPty).mockReturnValueOnce(caller).mockReturnValueOnce(child);
    return { childWrite: child.write, childKill: child.kill };
  }

  function sessionList(cwd: string): OpenCodeApiResult {
    return { ok: true, data: { data: [{ id: 'ses-1', location: { directory: cwd }, time: { created: SESSION_CREATED } }] } };
  }

  function measuredModel(id: string): OpenCodeApiResult {
    return { ok: true, data: { data: { model: { id, providerID: 'opencode-go' } } } };
  }

  async function launchOpenCode(f: ReturnType<typeof fixture>): Promise<void> {
    await spawnCaller(f.processes);
    await farSideExecutor()('harness', {
      action: 'launch', harness: 'opencode', command: 'fix it', model: OPEN_CODE_MODEL,
    }, signal(), CALLER);
    await vi.advanceTimersByTimeAsync(0);
  }

  it('applies and measures the OpenCode child model before its first prompt', async () => {
    const calls: string[] = [];
    const measured = Promise.withResolvers<OpenCodeApiResult>();
    const f = fixture(undefined, async (args, cwd) => {
      calls.push(args[0] ?? '');
      switch (args[0]) {
        case 'session.create': { return { ok: true, data: { data: { id: 'ses-1' } } }; }
        case 'session.list': { return sessionList(cwd); }
        case 'session.switchModel': { return { ok: true }; }
        case 'session.get': { return measured.promise; }
        default: { return { ok: true }; }
      }
    });
    const { childWrite } = separatePtys();
    vi.spyOn(f.processes, 'latestCapture').mockImplementation(() => ({ text: '> ', capturedAt: Date.now(), settled: true }));
    mockTerminalBusy(f.processes, () => false);

    await launchOpenCode(f);

    expect(calls).toEqual(['session.create', 'session.switchModel', 'session.get']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(childWrite).not.toHaveBeenCalled();

    measured.resolve(measuredModel('deepseek-v4-pro'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(childWrite.mock.calls.some(([text]) => typeof text === 'string' && text.includes('fix it'))).toBe(true);
    f.processes.killAll();
  });

  it('follows the OpenCode child transcript through the session created before it spawned', async () => {
    const followTranscript = vi.fn();
    const f = fixture(undefined, async (args) => {
      switch (args[0]) {
        case 'session.create': { return { ok: true, data: { data: { id: 'ses-1' } } }; }
        case 'session.switchModel': { return { ok: true }; }
        case 'session.get': { return measuredModel('deepseek-v4-pro'); }
        default: { return { ok: true }; }
      }
    }, undefined, undefined, { followTranscript });
    separatePtys();

    await launchOpenCode(f);

    expect(followTranscript).toHaveBeenCalledWith('run-1', 'opencode', path.join(f.root, 'run-1'), 'ses-1');
    f.processes.killAll();
  });

  it('settles an OpenCode child failed when the measured model disagrees', async () => {
    const f = fixture(undefined, async (args, cwd) => {
      switch (args[0]) {
        case 'session.list': { return sessionList(cwd); }
        case 'session.switchModel': { return { ok: true }; }
        case 'session.get': { return measuredModel('glm-5.2'); }
        default: { return { ok: true }; }
      }
    });
    const { childWrite, childKill } = separatePtys();

    await launchOpenCode(f);

    const status = await farSideExecutor()('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({
      runId: 'run-1', status: 'failed', reason: `OpenCode did not apply the requested model "${OPEN_CODE_MODEL}".`,
    });
    expect(childKill).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(childWrite).not.toHaveBeenCalled();
    f.processes.killAll();
  });

  it('changes nothing when an OpenCode selection rejects after the run was cancelled', async () => {
    const applied = Promise.withResolvers<OpenCodeApiResult>();
    const f = fixture(undefined, async (args, cwd) => {
      switch (args[0]) {
        case 'session.list': { return sessionList(cwd); }
        case 'session.switchModel': { return applied.promise; }
        default: { return { ok: true }; }
      }
    });
    const { childKill } = separatePtys();

    await launchOpenCode(f);
    await farSideExecutor()('harness', { action: 'cancel', runId: 'run-1' }, signal(), CALLER);
    applied.reject(new Error('late failure'));
    await vi.advanceTimersByTimeAsync(0);

    const status = await farSideExecutor()('harness', { action: 'status', runId: 'run-1' }, signal(), CALLER);
    expect(JSON.parse(status.text)).toMatchObject({ runId: 'run-1', status: 'cancelled', reason: 'Caller cancelled.' });
    expect(childKill).toHaveBeenCalledTimes(1);
    f.processes.killAll();
  });
});
