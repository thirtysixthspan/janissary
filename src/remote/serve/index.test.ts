import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { spawn as spawnTerminal } from 'node-pty';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { initWorkspaceDir, workspacePath } from '../../workspace/index.js';
import { loadProjectTokens } from '../../project/tokens.js';
import { loadGitIdentity, getGitIdentity } from '../../git/identity.js';
import { spawnPty } from '../../pty.js';
import { RemoteServer } from './index.js';
import { FarSideMcp } from './mcp.js';
import { wireShutdown, CHANNEL_SIGNALS } from './start.js';
import { WorkspaceManager } from '../../workspace/manager.js';
import { RemoteChannel } from '../channel/index.js';
import { encodeFrame, decodeFrame, encodeHandshake, parseHandshake, REMOTE_PROTOCOL_VERSION } from '../protocol.js';
import type { ClientFrame, ServerFrame } from '../protocol-frames.js';
import type { PromptHandlers } from '../../acp/types.js';
import { DetachedPeer, relayPeer, REMOTE_DETACH_TIMEOUT_MS } from './detach/index.js';
import { provisionRemoteWorkspace, type ProvisionedWorkspace } from './provision.js';
import type * as ProvisionModule from './provision.js';
import type * as ServeSqlModule from './sql.js';
import { randomUUID } from 'node:crypto';
import type * as Crypto from 'node:crypto';
import { createConnection, createServer } from 'node:net';
import { readFileSync } from 'node:fs';

// Only the process spawners are faked: every other part of this file drives the real server against
// a real clone, and the credential a spawn is handed is the one thing that has no other observable.
vi.mock('../../pty.js');

const cryptoMock = vi.hoisted(() => ({ port: undefined as number | undefined }));
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof Crypto>();
  return {
    ...actual,
    randomInt: (min: number, max: number) => cryptoMock.port ?? actual.randomInt(min, max),
  };
});

// The ACP agent is faked for the same reason, plus one of its own: `shutdown` must kill it *before*
// the clone is removed, and that ordering is only observable from inside the kill.
const acpMock = vi.hoisted(() => ({
  options: [] as { cwd: string; workspaceDir?: string }[],
  prompt: vi.fn(),
  kill: vi.fn(),
  shutdown: vi.fn(),
  cancel: vi.fn(),
  killedBeforeCloneRemoved: false,
}));

const sqlShutdownMock = vi.hoisted(() => ({
  releaseAll: vi.fn(),
  answer: vi.fn(),
  settle: vi.fn(),
  held: undefined as undefined | {
    emit: (frame: ServerFrame) => void;
    request: Extract<ClientFrame, { type: 'sql-request' }>;
    accepting: boolean;
    resolve: () => void;
  },
}));
vi.mock('./sql.js', async (importOriginal) => {
  const actual = await importOriginal<typeof ServeSqlModule>();
  return {
    ...actual,
    answerSqlRequest: (frame, _processes, emit, accepting) => {
      sqlShutdownMock.answer(frame, accepting);
      if (sqlShutdownMock.held !== undefined) {
        if (!accepting) actual.answerSqlRequest(frame, undefined, emit, accepting);
        return;
      }
      const draining = Promise.withResolvers<void>();
      sqlShutdownMock.held = { emit, request: frame, accepting, resolve: () => draining.resolve() };
      sqlShutdownMock.settle.mockReturnValue(draining.promise);
    },
    settleSqlRequests: sqlShutdownMock.settle,
    releaseAllSqlStores: sqlShutdownMock.releaseAll,
  };
});
vi.mock('../../acp/index.js', () => ({
  connectAcp: vi.fn((options: { cwd: string; workspaceDir?: string }) => {
    acpMock.options.push(options);
    return {
      prompt: acpMock.prompt,
      cancel: acpMock.cancel,
      kill: () => {
        acpMock.killedBeforeCloneRemoved = existsSync(options.cwd);
        acpMock.kill();
      },
      shutdown: () => {
        acpMock.killedBeforeCloneRemoved = existsSync(options.cwd);
        acpMock.kill();
        return acpMock.shutdown();
      },
    };
  }),
}));

// Observe the real `provision` callback without a production getter or a test-only wire frame. The
// wrapper only records the owned workspace before handing it to the server unchanged.
const provisionSpy = vi.hoisted(() => ({ workspaces: [] as unknown[] }));
vi.mock('./provision.js', async (importOriginal) => {
  const actual = await importOriginal<typeof ProvisionModule>();
  type ProvisionArgs = Parameters<typeof actual.provisionRemoteWorkspace>;
  return {
    ...actual,
    provisionRemoteWorkspace: (
      context: ProvisionArgs[0], label: ProvisionArgs[1], forwarded: ProvisionArgs[2],
      identity: ProvisionArgs[3], cloned?: ProvisionArgs[4], depth?: ProvisionArgs[5], catalog?: ProvisionArgs[6],
    ) => {
      const observed = context.provisioned;
      return actual.provisionRemoteWorkspace({
        ...context,
        provisioned: (workspace) => { provisionSpy.workspaces.push(workspace); observed(workspace); },
      }, label, forwarded, identity, cloned, depth, catalog);
    },
  };
});

const block = (command: string): string => '```janissary\n' + command + '\n```';

const SPAWN_FRAME = {
  type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
} as const;

const ACP_OPEN_FRAME = {
  type: 'acp-open', id: 'racp1', command: 'opencode', args: ['acp'],
} as const;

const ACP_RUN_FRAME = {
  type: 'acp-run', id: 'racp1', text: 'hi',
  snapshot: { kind: 'core', role: 'tell', roleName: 'tell', grants: ['db sqlite query'], rows: [], withoutTools: false },
} as const;

const SQL_REQUEST_FRAME = {
  type: 'sql-request', session: 'session-1', id: 'r1', request: 'q1',
  database: 'memory', operation: { action: 'schema' },
} as const;

let tmpDir: string;
let repoDir: string;
let plainDir: string;
let originlessDir: string;
// An empty stand-in for the home directory `loadProjectTokens` falls back to, so what the remote
// resolves is the remote project's own file and never the credentials of whoever runs the suite.
let homeDir: string;
// Darwin's sockaddr_un holds 104 bytes, and listen fails with EINVAL past that: a TMPDIR deep
// enough that the peer socket path reaches the limit cannot bind one at all, so the cases that
// start a real DetachedPeer skip there and run everywhere the path fits.
const peerSocketPathTooLong = Buffer.byteLength(path.join(tmpdir(), 'jp-XXXXXX', 'peer.sock')) >= 104;

beforeAll(() => {
  tmpDir = realpathSync(mkdtempSync(path.join(tmpdir(), 'remote-serve-test-')));
  homeDir = path.join(tmpDir, 'home');
  mkdirSync(homeDir, { recursive: true });
  const originDir = path.join(tmpDir, 'origin.git');
  mkdirSync(originDir, { recursive: true });
  execSync('git init --bare', { cwd: originDir, stdio: 'pipe' });

  repoDir = path.join(tmpDir, 'repo');
  mkdirSync(repoDir, { recursive: true });
  execSync('git init', { cwd: repoDir, stdio: 'pipe' });
  execSync('git config user.email test@test.com', { cwd: repoDir, stdio: 'pipe' });
  execSync('git config user.name test', { cwd: repoDir, stdio: 'pipe' });
  writeFileSync(path.join(repoDir, 'README.md'), '# Remote');
  execSync('git add . && git commit -m "init"', { cwd: repoDir, stdio: 'pipe' });
  execSync(`git remote add origin "${originDir}"`, { cwd: repoDir, stdio: 'pipe' });
  execSync('git push origin HEAD', { cwd: repoDir, stdio: 'pipe' });

  plainDir = path.join(tmpDir, 'plain');
  mkdirSync(plainDir, { recursive: true });

  originlessDir = path.join(tmpDir, 'originless');
  mkdirSync(originlessDir, { recursive: true });
  execSync('git init', { cwd: originlessDir, stdio: 'pipe' });

  initWorkspaceDir(repoDir, path.join(tmpDir, '.claude.json'));
});

afterAll(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

// The server settles its root on the first provision. The settle it is handed skips the real one's
// config, token, and workspace-dir loading, which `beforeAll` has already pointed at the suite's own
// temp directories, so nothing here reads or trusts anything in the real home directory.
const testSettle = (root: string) => new WorkspaceManager(root);

function makeServer(pathArgument: string | undefined = repoDir, home = homeDir) {
  const frames: ServerFrame[] = [];
  const exit = vi.fn();
  const server = new RemoteServer(pathArgument, (frame) => { frames.push(frame); }, exit, { settle: testSettle, home });
  return { server, frames, exit };
}

// Provisioning runs a real `git clone` and its follow-up git setup, which CI can take past the
// one-second `vi.waitFor` default; every wait for `workspace-ready` shares this budget. The suites
// below set a 30s test timeout so this budget is reachable: the default 5s test timeout made a
// slow clone fail the test before the wait could pass, and the timed-out test's late spawn then
// landed in the next test's mock history.
const WORKSPACE_READY_TIMEOUT_MS = 10_000;

function waitForWorkspaceReady(frames: ServerFrame[]): Promise<void> {
  return vi.waitFor(
    () => expect(frames.some((frame) => frame.type === 'workspace-ready')).toBe(true),
    { timeout: WORKSPACE_READY_TIMEOUT_MS },
  );
}

describe('RemoteServer', { timeout: 30_000 }, () => {
  it.each(['SIGTERM', 'SIGINT'])('preserves work on SIGHUP, then cleans up on %s', async (signal) => {
    const { server, frames, exit } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: `sleep-${signal}` })}\n`);
    await waitForWorkspaceReady(frames);
    const ready = frames.find((frame) => frame.type === 'workspace-ready')!;
    server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);
    const kill = vi.mocked(spawnPty).mock.results.at(-1)!.value.kill;
    const handlers = new Map<string, () => void>();
    wireShutdown(server, (name, handler) => handlers.set(name, handler));
    handlers.get('SIGHUP')!();
    expect(kill).not.toHaveBeenCalled(); expect(exit).not.toHaveBeenCalled();
    expect(existsSync(ready.dir)).toBe(true);
    handlers.get(signal)!();
    expect(kill).toHaveBeenCalledOnce(); expect(exit).toHaveBeenCalledWith(0);
    expect(existsSync(ready.dir)).toBe(false);
  });

  it('shuts down and removes the workspace on an explicit shutdown frame', async () => {
    const { server, frames, exit } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'sleep-shutdown' })}\n`);
    await waitForWorkspaceReady(frames);
    const ready = frames.find((frame) => frame.type === 'workspace-ready')!;
    server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);
    const kill = vi.mocked(spawnPty).mock.results.at(-1)!.value.kill;
    server.receive(`${encodeFrame({ type: 'shutdown' })}\n`);
    expect(kill).toHaveBeenCalledOnce(); expect(exit).toHaveBeenCalledWith(0);
    expect(existsSync(ready.dir)).toBe(false);
  });

  it('releases every open SQL store before exiting on shutdown', () => {
    const { server, exit } = makeServer();

    server.receive(`${encodeFrame({ type: 'shutdown' })}\n`);

    expect(sqlShutdownMock.releaseAll).toHaveBeenCalledTimes(1);
    expect(sqlShutdownMock.releaseAll.mock.invocationCallOrder[0]).toBeLessThan(exit.mock.invocationCallOrder[0] ?? Infinity);
  });

  it('waits for an in-flight SQL reply before releasing stores and exiting', async () => {
    const order: string[] = [];
    sqlShutdownMock.releaseAll.mockImplementation(() => { order.push('release'); });
    const { server, frames, exit } = makeServer();
    vi.mocked(exit).mockImplementation(() => { order.push('exit'); });

    server.receive(`${encodeFrame(SQL_REQUEST_FRAME)}\n`);
    const held = sqlShutdownMock.held;
    expect(held).toBeDefined();
    expect(held?.accepting).toBe(true);
    expect(sqlShutdownMock.answer).toHaveBeenCalledTimes(1);

    const stopping = server.shutdown(0);
    expect(sqlShutdownMock.releaseAll).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();

    server.receive(`${encodeFrame(SQL_REQUEST_FRAME)}\n`);
    expect(frames.at(-1)).toEqual({
      type: 'sql-reply', id: 'r1', request: 'q1',
      error: 'No live memory store for this process on this host.',
    });
    expect(sqlShutdownMock.answer).toHaveBeenCalledTimes(2);

    held!.emit({ type: 'sql-reply', id: 'r1', request: 'q1', result: { kind: 'schema', requestId: 'q1', database: 'memory', objects: [] } });
    order.push('reply');
    held!.resolve();
    await stopping;

    expect(order).toEqual(['reply', 'release', 'exit']);
    expect(sqlShutdownMock.releaseAll).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });
  beforeEach(() => {
    vi.mocked(spawnPty).mockReset().mockReturnValue({
      id: 'pty1', program: 'claude', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    });
    acpMock.options.length = 0;
    acpMock.prompt.mockReset();
    acpMock.kill.mockReset();
    acpMock.shutdown.mockReset().mockResolvedValue(undefined);
    acpMock.cancel.mockReset().mockResolvedValue(undefined);
    acpMock.killedBeforeCloneRemoved = false;
    provisionSpy.workspaces.length = 0;
    sqlShutdownMock.releaseAll.mockReset();
    sqlShutdownMock.answer.mockReset();
    sqlShutdownMock.settle.mockReset().mockReturnValue(undefined);
    sqlShutdownMock.held = undefined;
  });

  it('clones the root\'s origin on a provision request and answers workspace-ready', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-ready' })}\n`);
    await waitForWorkspaceReady(frames);

    const ready = frames.find((f) => f.type === 'workspace-ready');
    expect(ready?.dir).toBe(path.join(repoDir, '.janissary', 'workspace', 'claude-ready'));
    expect(existsSync(path.join(ready!.dir, 'README.md'))).toBe(true);
    server.shutdown(0);
  });

  // The credential the remote workspace ends up with is invisible until a much later `git push`
  // fails, so the provisioning answer says when it is not the forwarded one. Both assertions look
  // for the clause rather than the whole notice, since the isolation half depends on the machine
  // running the test.
  it('applies a models-catalog frame to the provisioned run host and ignores one before provisioning', async () => {
    const { server, frames } = makeServer();
    const provisionCatalog = { claude: [{ id: 'provisioned-model' }] };
    const updatedCatalog = { claude: [{ id: 'updated-model' }] };
    server.receive(`${encodeFrame({ type: 'models-catalog', catalog: updatedCatalog })}\n`);
    server.receive(`${encodeFrame({ type: 'provision', label: 'catalog-apply', catalog: provisionCatalog })}\n`);
    await waitForWorkspaceReady(frames);

    const owner = provisionSpy.workspaces.at(-1) as ProvisionedWorkspace;
    expect(owner.delegation.readCatalog()).toEqual(provisionCatalog);
    const launch = (model: string) => owner.delegation.harness(
      'harness',
      { action: 'launch', launch: { harness: 'claude', command: 'fix it', model } },
      new AbortController().signal,
      { sourceId: 'r1', incarnation: 'r1' },
    );
    const refused = {
      text: 'Invalid harness request. Unknown model for harness "claude".', isError: true,
    };
    expect(await launch('updated-model')).toEqual(refused);

    server.receive(`${encodeFrame({ type: 'models-catalog', catalog: updatedCatalog })}\n`);
    expect(owner.delegation.readCatalog()).toEqual(updatedCatalog);
    expect(await launch('provisioned-model')).toEqual(refused);
    server.shutdown(0);
  });

  it('says nothing about the token when the forwarded one is in use', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-forwarded', tokens: { github: 'github_pat_forwarded' } })}\n`);
    await waitForWorkspaceReady(frames);

    expect(frames.find((f) => f.type === 'workspace-ready')?.notice ?? '').not.toContain('github token:');
    server.shutdown(0);
  });

  it('reports a workspace left with no token at all', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-tokenless' })}\n`);
    await waitForWorkspaceReady(frames);

    expect(frames.find((f) => f.type === 'workspace-ready')?.notice).toContain('github token:');
    server.shutdown(0);
  });

  // The Claude token deliberately gets no notice of its own: a missing one shows up in the harness's
  // own output immediately, and most remote launches have none configured and are working as meant.
  it('hands a remote workspace the forwarded Claude token and says nothing about it', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-oauth', tokens: { claude: 'sk-ant-oat01-forwarded' } })}\n`);
    await waitForWorkspaceReady(frames);
    server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);

    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ tokens: { claude: 'sk-ant-oat01-forwarded' } });
    expect(frames.find((f) => f.type === 'workspace-ready')?.notice ?? '').not.toContain('claude token');
    server.shutdown(0);
  });

  it('hands a remote workspace the forwarded OpenCode key and says nothing about it', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'opencode-key', tokens: { opencode: 'oc_live_forwarded' } })}\n`);
    await waitForWorkspaceReady(frames);
    server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);

    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ tokens: { opencode: 'oc_live_forwarded' } });
    expect(frames.find((f) => f.type === 'workspace-ready')?.notice ?? '').not.toContain('opencode');
    server.shutdown(0);
  });

  it('hands a remote workspace the forwarded Gemini key and says nothing about it', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'gemini-key', tokens: { gemini: 'AIzaSyForwarded' } })}\n`);
    await waitForWorkspaceReady(frames);
    server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);

    expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ tokens: { gemini: 'AIzaSyForwarded' } });
    expect(frames.find((f) => f.type === 'workspace-ready')?.notice ?? '').not.toContain('gemini');
    server.shutdown(0);
  });

  it('falls back to the remote\'s own Gemini key when none is forwarded', async () => {
    const tokenPath = path.join(repoDir, '.janissary', 'gemini-token');
    writeFileSync(tokenPath, 'AIzaSyRemoteOwn\n');
    loadProjectTokens(repoDir, homeDir);
    try {
      const { server, frames } = makeServer();
      server.receive(`${encodeFrame({ type: 'provision', label: 'gemini-own-key' })}\n`);
      await waitForWorkspaceReady(frames);
      server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);

      expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ tokens: { gemini: 'AIzaSyRemoteOwn' } });
      server.shutdown(0);
    } finally {
      rmSync(tokenPath, { force: true });
      loadProjectTokens(repoDir, homeDir);
    }
  });

  it('falls back to the remote\'s own OpenCode key when none is forwarded', async () => {
    const tokenPath = path.join(repoDir, '.janissary', 'opencode-token');
    writeFileSync(tokenPath, 'oc_live_remote_own\n');
    loadProjectTokens(repoDir, homeDir);
    try {
      const { server, frames } = makeServer();
      server.receive(`${encodeFrame({ type: 'provision', label: 'opencode-own-key' })}\n`);
      await waitForWorkspaceReady(frames);
      server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);

      expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ tokens: { opencode: 'oc_live_remote_own' } });
      server.shutdown(0);
    } finally {
      rmSync(tokenPath, { force: true });
      loadProjectTokens(repoDir, homeDir);
    }
  });

  it('falls back to the remote\'s own Claude token when none is forwarded', async () => {
    const tokenPath = path.join(repoDir, '.janissary', 'claude-token');
    writeFileSync(tokenPath, 'sk-ant-oat01-remote-own\n');
    loadProjectTokens(repoDir, homeDir);
    try {
      const { server, frames } = makeServer();
      server.receive(`${encodeFrame({ type: 'provision', label: 'claude-own-token' })}\n`);
      await waitForWorkspaceReady(frames);
      server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);

      expect(vi.mocked(spawnPty).mock.calls[0]?.[6]).toMatchObject({ tokens: { claude: 'sk-ant-oat01-remote-own' } });
      server.shutdown(0);
    } finally {
      rmSync(tokenPath, { force: true });
      loadProjectTokens(repoDir, homeDir);
    }
  });

  // The identity is a process-wide fact rather than a per-spawn option, so what a provision did with
  // it is read back from the module every sandboxed spawn on this machine will consult.
  it('installs the forwarded git identity over the remote machine\'s own', async () => {
    loadGitIdentity(repoDir);
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({
      type: 'provision', label: 'identity-forwarded',
      identity: { name: 'Ada Lovelace', email: 'ada@example.com' },
    })}\n`);
    await waitForWorkspaceReady(frames);

    expect(getGitIdentity()).toEqual({ name: 'Ada Lovelace', email: 'ada@example.com' });
    server.shutdown(0);
  });

  it('keeps the remote machine\'s own git identity when none is forwarded', async () => {
    loadGitIdentity(repoDir);
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'identity-own' })}\n`);
    await waitForWorkspaceReady(frames);

    expect(getGitIdentity()).toEqual({ name: 'test', email: 'test@test.com' });
    server.shutdown(0);
  });

  it('removes the clone when the session ends, after disposing the ACP agent that lives in it', async () => {
    const { server, frames, exit } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-cleanup' })}\n`);
    await waitForWorkspaceReady(frames);
    const dir = frames.find((f) => f.type === 'workspace-ready')!.dir;
    server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);

    const shutdown = Promise.withResolvers<void>();
    acpMock.shutdown.mockImplementation(() => shutdown.promise);
    const stopping = server.shutdown(0);

    // The clone remains while shutdown is pending, then is removed after the exit is observed.
    expect(acpMock.killedBeforeCloneRemoved).toBe(true);
    expect(existsSync(dir)).toBe(true);
    expect(exit).not.toHaveBeenCalled();
    shutdown.resolve();
    await stopping;
    expect(existsSync(dir)).toBe(false);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('keeps the clone when bounded ACP teardown cannot confirm process exit', async () => {
    const { server, frames, exit } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-unconfirmed-cleanup' })}\n`);
    await waitForWorkspaceReady(frames);
    const dir = frames.find((f) => f.type === 'workspace-ready')!.dir;
    server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    acpMock.shutdown.mockImplementation(() => new Promise<void>(() => {}));
    vi.useFakeTimers();

    const stopping = server.shutdown(0);
    expect(existsSync(dir)).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    await stopping;

    expect(existsSync(dir)).toBe(true);
    expect(exit).toHaveBeenCalledWith(0);
    vi.useRealTimers();
  });

  it('refuses an ACP frame that arrives before a workspace exists', () => {
    const { server, frames } = makeServer();

    server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    server.receive(`${encodeFrame(ACP_RUN_FRAME)}\n`);
    server.receive(`${encodeFrame({ type: 'acp-cancel', id: 'racp1' })}\n`);
    expect(acpMock.cancel).not.toHaveBeenCalled();

    expect(frames).toEqual([
      { type: 'workspace-failed', message: 'No remote workspace has been provisioned.' },
      { type: 'workspace-failed', message: 'No remote workspace has been provisioned.' },
    ]);
  });

  it('drives the ACP holder once a workspace has been provisioned', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'acp-driven' })}\n`);
    await waitForWorkspaceReady(frames);
    const dir = frames.find((f) => f.type === 'workspace-ready')!.dir;

    server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    server.receive(`${encodeFrame({ ...ACP_OPEN_FRAME, id: 'racp2' })}\n`);
    server.receive(`${encodeFrame({ ...ACP_RUN_FRAME, text: 'summarize this' })}\n`);
    server.receive(`${encodeFrame({ type: 'acp-cancel', id: 'missing' })}\n`);
    server.receive('{"type":"acp-cancel","id":"racp1","undeclared":true}\n');
    expect(acpMock.cancel).toHaveBeenCalledOnce();
    server.receive('{"type":"acp-cancel","id":""}\n');
    expect(acpMock.cancel).toHaveBeenCalledOnce();
    server.receive(`${encodeFrame({ type: 'acp-close', id: 'racp1' })}\n`);

    expect(acpMock.options[0]).toMatchObject({ command: 'opencode', args: ['acp'], cwd: dir, workspaceDir: dir });
    expect(acpMock.prompt.mock.calls[0][0]).toContain('summarize this');
    expect(acpMock.kill).toHaveBeenCalledTimes(1);
    server.shutdown(0);
  });

  it('runs an ACP tool loop on the provisioned workspace and answers its caller request', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'acp-run-driven' })}\n`);
    await waitForWorkspaceReady(frames);

    server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    server.receive(`${encodeFrame(ACP_RUN_FRAME)}\n`);
    const handlers = acpMock.prompt.mock.calls[0][1] as PromptHandlers;
    handlers.onChunk(block('db sqlite query movies SELECT 1'));
    handlers.onEnd('end_turn');

    await vi.waitFor(() => expect(frames.some((f) => f.type === 'acp-tool-request')).toBe(true));
    server.receive(`${encodeFrame({ type: 'acp-tool-result', id: 'racp1', request: 1, output: '42' })}\n`);

    await vi.waitFor(() => expect(acpMock.prompt).toHaveBeenCalledTimes(2));

    expect(acpMock.prompt.mock.calls[1][0]).toContain('42');
    expect(frames.some((f) => f.type === 'workspace-failed')).toBe(false);
    server.shutdown(0);
  });

  it('shuts down only once however many signals arrive', () => {
    const { server, exit } = makeServer();
    server.shutdown(0);
    server.shutdown(0);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('detaches on SIGHUP and shuts down on SIGTERM', () => {
    const { server, exit } = makeServer();
    const detach = vi.spyOn(server, 'detach').mockImplementation(() => {});
    const handlers = new Map<string, () => void>();
    wireShutdown(server, (signal, handler) => { handlers.set(signal, handler); });

    expect([...handlers.keys()]).toEqual([...CHANNEL_SIGNALS]);
    handlers.get('SIGHUP')!();
    expect(detach).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();
    handlers.get('SIGTERM')!();
    expect(exit).toHaveBeenCalledWith(0);
  });

  // No root means no peer to park, so a lost transport before the first provision ends the process.
  it('shuts down instead of parking when the transport goes before a root is settled', () => {
    const { server, exit } = makeServer();
    server.detach();
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('reflects stdout writability and the detach flag before a peer exists', async () => {
    const { server, frames } = makeServer();
    expect(server.linked()).toBe(true);
    const writable = vi.spyOn(process.stdout, 'writable', 'get').mockReturnValue(false);
    try {
      expect(server.linked()).toBe(false);
    } finally { writable.mockRestore(); }
    server.receive(`${encodeFrame({ type: 'provision', label: 'link-state-no-peer' })}\n`);
    await waitForWorkspaceReady(frames);
    server.detach();
    expect(server.linked()).toBe(false);
    server.shutdown(0);
  });

  it.skipIf(peerSocketPathTooLong)('delegates its link state to a real peer once one exists', async () => {
    const { server } = makeServer();
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    (server as unknown as { peer: DetachedPeer }).peer = peer;
    try {
      expect(server.linked()).toBe(peer.linked());
      peer.detach();
      expect(server.linked()).toBe(false);
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('')).toContain('"accepted":true'));
        expect(server.linked()).toBe(true);
      } finally { socket.destroy(); }
    } finally { peer.dispose(); }
    expect(server.linked()).toBe(false);
  });

  it('refuses a frame outside the union', () => {
    const { server, frames } = makeServer();
    server.receive(`${JSON.stringify({ type: 'exec', id: 'r1' })}\n`);
    expect(frames).toEqual([
      { type: 'workspace-failed', message: expect.stringContaining('Unknown remote frame type "exec"') },
    ]);
  });

  it('refuses a frame only it may send', () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'output', id: 'r1', data: 'x' })}\n`);
    expect(frames).toEqual([
      { type: 'workspace-failed', message: expect.stringContaining('Unexpected remote frame "output"') },
    ]);
  });

  it('refuses server-only and resolver-result frames through the default branch', () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'acp-ready', id: 'r1', sandboxed: false })}\n`);
    server.receive(`${encodeFrame({ type: 'agent-resolve-result', id: 'r1', error: 'no' })}\n`);
    server.receive(`${encodeFrame({ type: 'run-clone-result', id: 'r1' })}\n`);
    expect(frames).toEqual([
      { type: 'workspace-failed', message: 'Unexpected remote frame "acp-ready".' },
      { type: 'workspace-failed', message: 'Unexpected remote frame "agent-resolve-result".' },
      { type: 'workspace-failed', message: 'Unexpected remote frame "run-clone-result".' },
    ]);
  });

  it('refuses to spawn anything before a workspace has been provisioned', () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24 })}\n`);
    expect(frames).toEqual([
      { type: 'workspace-failed', message: 'No remote workspace has been provisioned.' },
    ]);
  });

  it('buffers a frame split across two reads', () => {
    const { server, frames } = makeServer();
    const line = JSON.stringify({ type: 'exec' });
    server.receive(line.slice(0, 5));
    expect(frames).toEqual([]);
    server.receive(`${line.slice(5)}\n`);
    expect(frames).toHaveLength(1);
  });

  // The question an attaching janissary asks, and the only way it learns what to open a tab for.
  it('answers session-state with one entry per live process', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-state' })}\n`);
    await waitForWorkspaceReady(frames);
    server.receive(`${encodeFrame({ ...SPAWN_FRAME, harness: 'claude' })}\n`);
    server.receive(`${encodeFrame({ type: 'session-state' })}\n`);

    const answer = frames.find((frame) => frame.type === 'session-state-result');
    expect(answer?.processes).toEqual([
      { id: 'r1', program: 'claude', mode: 'pty', harness: 'claude' },
    ]);
    server.shutdown(0);
  });

  it('answers an empty list once every process has exited', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-empty' })}\n`);
    await waitForWorkspaceReady(frames);
    server.receive(`${encodeFrame(SPAWN_FRAME)}\n`);
    const handlers = vi.mocked(spawnPty).mock.calls.at(-1)![3];
    handlers.onExit('pty1', 0);
    server.receive(`${encodeFrame({ type: 'session-state' })}\n`);

    const answer = frames.find((frame) => frame.type === 'session-state-result');
    expect(answer?.processes).toEqual([]);
    server.shutdown(0);
  });

  // A PTY that will not start is that one process failing, not the session: the tab that asked hears
  // an exit, and the server stays up to answer whatever comes next.
  it('answers a spawn whose PTY will not start with that process\'s exit, and keeps serving', async () => {
    const { server, frames, exit } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'claude-spawn-fails' })}\n`);
    await waitForWorkspaceReady(frames);
    vi.mocked(spawnPty).mockImplementationOnce(() => { throw new Error('pty refused'); });

    expect(() => server.receive(`${encodeFrame({ ...SPAWN_FRAME, harness: 'claude' })}\n`)).not.toThrow();
    server.receive(`${encodeFrame({ type: 'session-state' })}\n`);

    expect(frames).toContainEqual({ type: 'exit', id: 'r1', exitCode: 1 });
    expect(frames.find((frame) => frame.type === 'session-state-result')?.processes).toEqual([]);
    expect(exit).not.toHaveBeenCalled();
    server.shutdown(0);
  });

  it('reports a failed shared MCP endpoint to a later harness before exiting it', async () => {
    const probe = new FarSideMcp(vi.fn(), 'probe', '/remote/workspace');
    const probeLaunch = await probe.launch();
    const port = Number(new URL(probeLaunch.url).port);
    await new Promise<void>((resolve) => setImmediate(resolve));
    probe.dispose();
    cryptoMock.port = port;
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', () => resolve()));
    const { server, frames, exit } = makeServer();
    try {
      server.receive(`${encodeFrame({ type: 'provision', label: 'mcp-collision' })}\n`);
      await waitForWorkspaceReady(frames);
      const spawnFrame = (id: string) => (server as unknown as {
        spawn: (frame: Extract<ClientFrame, { type: 'spawn' }>) => Promise<void>;
      }).spawn({ ...SPAWN_FRAME, id, mcp: true });
      await spawnFrame('r1');
      await spawnFrame('r2');

      const refusals = frames.filter((frame) => (frame.type === 'output' && frame.data.includes('MCP endpoint could not bind'))
        || (frame.type === 'exit' && (frame.id === 'r1' || frame.id === 'r2')));
      expect(refusals).toEqual([
        { type: 'output', id: 'r1', data: expect.stringContaining('EADDRINUSE') },
        { type: 'exit', id: 'r1', exitCode: 1 },
        { type: 'output', id: 'r2', data: expect.stringContaining('MCP endpoint could not bind') },
        { type: 'exit', id: 'r2', exitCode: 1 },
      ]);
      expect(exit).not.toHaveBeenCalled();
    } finally {
      cryptoMock.port = undefined;
      blocker.close();
      server.shutdown(0);
    }
  });

  // A peer that has not provisioned is holding nothing, which is a fact worth stating: answering
  // with the provisioning refusal instead would read to the local side as an unreachable host.
  it('answers an empty list before a workspace exists rather than refusing', () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'session-state' })}\n`);
    expect(frames).toEqual([{ type: 'session-state-result', processes: [] }]);
  });
});

describe('RemoteServer — run clone frames', { timeout: 30_000 }, () => {
  function resultFor(frames: ServerFrame[], id: string) {
    return frames.find((frame) => frame.type === 'run-clone-result' && frame.id === id);
  }

  it('answers a correlated missing-workspace error before anything is provisioned', () => {
    const { server, frames } = makeServer();

    server.receive(`${encodeFrame({ type: 'run-clone', id: 'c-missing', action: 'create', label: 'run-wire-missing' })}\n`);
    server.receive(`${encodeFrame({ type: 'run-clone', id: 'r-missing', action: 'release', label: 'run-wire-missing' })}\n`);

    expect(frames).toEqual([
      {
        type: 'run-clone-result', id: 'c-missing', error: 'No remote workspace has been provisioned.',
      },
      {
        type: 'run-clone-result', id: 'r-missing', error: 'No remote workspace has been provisioned.',
      },
    ]);
  });

  it('answers a create only after its clone is ready and a release leaves the main workspace usable', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'clone-wire-main' })}\n`);
    await waitForWorkspaceReady(frames);
    const mainDir = frames.find((frame) => frame.type === 'workspace-ready')!.dir;
    const cloneDir = path.join(repoDir, '.janissary', 'workspace', 'run-wire-frames');

    server.receive(`${encodeFrame({ type: 'run-clone', id: 'c-wire', action: 'create', label: 'run-wire-frames' })}\n`);
    expect(resultFor(frames, 'c-wire')).toBeUndefined();

    await vi.waitFor(() => expect(resultFor(frames, 'c-wire')).toMatchObject({ id: 'c-wire' }), {
      timeout: WORKSPACE_READY_TIMEOUT_MS,
    });
    expect(resultFor(frames, 'c-wire')).toMatchObject({ dir: cloneDir });
    expect(existsSync(cloneDir)).toBe(true);
    expect(existsSync(path.join(cloneDir, 'README.md'))).toBe(true);
    expect(cloneDir).not.toBe(mainDir);

    server.receive(`${encodeFrame({ type: 'run-clone', id: 'r-wire', action: 'release', label: 'run-wire-frames' })}\n`);
    await vi.waitFor(() => expect(resultFor(frames, 'r-wire')).toEqual({ type: 'run-clone-result', id: 'r-wire' }));
    await vi.waitFor(() => expect(existsSync(cloneDir)).toBe(false));

    expect(existsSync(mainDir)).toBe(true);
    server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    expect(acpMock.options.at(-1)).toMatchObject({ cwd: mainDir, workspaceDir: mainDir });
    server.shutdown(0);
  });

  it('correlates a failed create with its request id without faulting the server', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'clone-wire-error' })}\n`);
    await waitForWorkspaceReady(frames);

    server.receive(`${encodeFrame({ type: 'run-clone', id: 'c-bad', action: 'create', label: '../escape' })}\n`);

    await vi.waitFor(() => expect(resultFor(frames, 'c-bad')).toMatchObject({ id: 'c-bad' }));
    expect(resultFor(frames, 'c-bad')).toMatchObject({
      error: expect.stringContaining('Cannot launch'),
    });
    expect(frames.some((frame) => frame.type === 'workspace-failed')).toBe(false);
    server.shutdown(0);
  });
});

describe('RemoteServer — workspace selectors', { timeout: 30_000 }, () => {
  it('selects a ready clone for resolution and ACP file work, defaults to main, then refuses a released clone', async () => {
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'selector-main' })}\n`);
    await waitForWorkspaceReady(frames);
    const mainDir = frames.find((frame) => frame.type === 'workspace-ready')!.dir;
    const cloneDir = path.join(repoDir, '.janissary', 'workspace', 'selector-run');

    server.receive(`${encodeFrame({ type: 'run-clone', id: 'c-select', action: 'create', label: 'selector-run' })}\n`);
    await vi.waitFor(
      () => expect(frames.some((frame) => frame.type === 'run-clone-result' && frame.id === 'c-select')).toBe(true),
      { timeout: WORKSPACE_READY_TIMEOUT_MS },
    );
    expect(frames.find((frame) => frame.type === 'run-clone-result' && frame.id === 'c-select')).toMatchObject({ dir: cloneDir });

    for (const [dir, label] of [[mainDir, 'main'], [cloneDir, 'clone']] as const) {
      mkdirSync(path.join(dir, 'ai', 'tasks'), { recursive: true });
      writeFileSync(path.join(dir, 'ai', 'tasks', 'selector-task.md'), `# task from ${label}`);
      writeFileSync(path.join(dir, 'untouched.txt'), `${label} only`);
    }

    server.receive(`${encodeFrame({ type: 'agent-resolve', id: 'res-clone', task: 'selector-task.md', skills: [], workspace: 'selector-run' })}\n`);
    await vi.waitFor(() => expect(frames.some((frame) => frame.type === 'agent-resolve-result' && frame.id === 'res-clone')).toBe(true));
    expect(frames.find((frame) => frame.type === 'agent-resolve-result' && frame.id === 'res-clone')).toMatchObject({
      snapshot: { taskText: '# task from clone' },
    });

    server.receive(`${encodeFrame({ type: 'agent-resolve', id: 'res-main', task: 'selector-task.md', skills: [] })}\n`);
    await vi.waitFor(() => expect(frames.some((frame) => frame.type === 'agent-resolve-result' && frame.id === 'res-main')).toBe(true));
    expect(frames.find((frame) => frame.type === 'agent-resolve-result' && frame.id === 'res-main')).toMatchObject({
      snapshot: { taskText: '# task from main' },
    });

    server.receive(`${encodeFrame({ ...ACP_OPEN_FRAME, workspace: 'selector-run' })}\n`);
    expect(acpMock.options.at(-1)).toMatchObject({ cwd: cloneDir, workspaceDir: cloneDir });
    server.receive(`${encodeFrame({
      ...ACP_RUN_FRAME,
      snapshot: { kind: 'core', role: 'tell', roleName: 'tell', grants: ['file write'], rows: [], withoutTools: false },
    })}\n`);
    const handlers = acpMock.prompt.mock.calls[0]![1] as PromptHandlers;
    handlers.onChunk(block('file write {"path":"mutated.txt","content":"written in clone"}'));
    handlers.onEnd('end_turn');
    await vi.waitFor(() => expect(existsSync(path.join(cloneDir, 'mutated.txt'))).toBe(true));
    expect(existsSync(path.join(mainDir, 'mutated.txt'))).toBe(false);
    expect(readFileSync(path.join(cloneDir, 'untouched.txt'), 'utf8')).toBe('clone only');
    expect(readFileSync(path.join(mainDir, 'untouched.txt'), 'utf8')).toBe('main only');

    server.receive(`${encodeFrame({ ...ACP_OPEN_FRAME, id: 'racp-main' })}\n`);
    expect(acpMock.options.at(-1)).toMatchObject({ cwd: mainDir, workspaceDir: mainDir });

    server.receive(`${encodeFrame({ type: 'acp-close', id: 'racp1' })}\n`);
    await vi.waitFor(() => expect(frames.some((frame) => frame.type === 'acp-closed' && frame.id === 'racp1')).toBe(true));
    server.receive(`${encodeFrame({ type: 'run-clone', id: 'r-select', action: 'release', label: 'selector-run' })}\n`);
    await vi.waitFor(() => expect(frames.some((frame) => frame.type === 'run-clone-result' && frame.id === 'r-select')).toBe(true));
    await vi.waitFor(() => expect(existsSync(cloneDir)).toBe(false));

    const beforeRefusedOpen = acpMock.options.length;
    frames.length = 0;
    server.receive(`${encodeFrame({ ...ACP_OPEN_FRAME, id: 'racp-refused', workspace: 'selector-run' })}\n`);
    expect(frames).toEqual([{
      type: 'acp-error', id: 'racp-refused', message: 'Unknown remote run clone "selector-run".', fatal: true,
    }]);
    expect(acpMock.options).toHaveLength(beforeRefusedOpen);

    frames.length = 0;
    server.receive(`${encodeFrame({ type: 'agent-resolve', id: 'res-refused', task: 'selector-task.md', skills: [], workspace: 'selector-run' })}\n`);
    await vi.waitFor(() => expect(frames.some((frame) => frame.type === 'agent-resolve-result' && frame.id === 'res-refused')).toBe(true));
    expect(frames.find((frame) => frame.type === 'agent-resolve-result' && frame.id === 'res-refused')).toEqual({
      type: 'agent-resolve-result', id: 'res-refused', error: 'Unknown remote run clone "selector-run".',
    });
    server.shutdown(0);
  });
});

describe('RemoteServer — run clone ownership', { timeout: 30_000 }, () => {
  const createdDirs: string[] = [];
  type ManagedClone = { dir: string; ready: PromiseWithResolvers<void>; cancel: ReturnType<typeof vi.fn> };

  // A manager stub over the suite's real workspace paths: clones get real directories so the
  // shutdown assertions can watch them disappear, while readiness stays under the test's control.
  function managedServer(pendingLabels: string[] = [], home = homeDir) {
    const frames: ServerFrame[] = [];
    const exit = vi.fn();
    const clones = new Map<string, ManagedClone>();
    const tracked = new Set<string>();
    const manager = {
      create: vi.fn((label: string) => {
        const dir = workspacePath(label);
        mkdirSync(dir, { recursive: true });
        createdDirs.push(dir);
        const ready = Promise.withResolvers<void>();
        if (!pendingLabels.includes(label)) ready.resolve();
        const clone: ManagedClone = { dir, ready, cancel: vi.fn() };
        clones.set(label, clone);
        tracked.add(dir);
        return { dir, ready: ready.promise, cancel: clone.cancel };
      }),
      tracks: vi.fn((dir: string) => tracked.has(dir)),
      remove: vi.fn((dir: string) => { rmSync(dir, { recursive: true, force: true }); tracked.delete(dir); }),
      removeAll: vi.fn(() => {
        for (const dir of tracked) { rmSync(dir, { recursive: true, force: true }); tracked.delete(dir); }
      }),
      cancel: vi.fn(),
      preflight: vi.fn((): string | undefined => undefined),
    } as unknown as WorkspaceManager;
    const server = new RemoteServer(repoDir, (frame) => { frames.push(frame); }, exit, { settle: () => manager, home });
    return { server, frames, exit, manager, clones, tracked };
  }

  async function provisionMain(f: ReturnType<typeof managedServer>, label: string): Promise<ProvisionedWorkspace> {
    f.server.receive(`${encodeFrame({ type: 'provision', label })}\n`);
    await waitForWorkspaceReady(f.frames);
    const owner = provisionSpy.workspaces.at(-1) as ProvisionedWorkspace | undefined;
    if (!owner) throw new Error('no provisioned workspace observed');
    return owner;
  }

  afterEach(() => {
    for (const dir of createdDirs) rmSync(dir, { recursive: true, force: true });
    createdDirs.length = 0;
  });

  it('keeps main and run clones while ACP exit is pending, then removes both', async () => {
    const f = managedServer();
    const owner = await provisionMain(f, 'main-shared-exit');
    const run = await owner.runClones.create('run-shared-exit');
    const runDir = run.dir!;
    expect(existsSync(owner.dir)).toBe(true);
    expect(existsSync(runDir)).toBe(true);
    f.server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    const acpExit = Promise.withResolvers<void>();
    acpMock.shutdown.mockImplementation(() => acpExit.promise);
    const stopping = f.server.shutdown(0);

    expect(existsSync(owner.dir)).toBe(true);
    expect(existsSync(runDir)).toBe(true);
    expect(f.exit).not.toHaveBeenCalled();
    acpExit.resolve();
    await stopping;

    expect(existsSync(owner.dir)).toBe(false);
    expect(existsSync(runDir)).toBe(false);
    expect(f.exit).toHaveBeenCalledWith(0);
  });

  it('waits for a pending clone readiness before removing both clones', async () => {
    const f = managedServer(['run-pending-shutdown']);
    const owner = await provisionMain(f, 'main-pending-drain');
    const run = owner.runClones.create('run-pending-shutdown');
    await vi.waitFor(() => expect(f.clones.has('run-pending-shutdown')).toBe(true));
    const runDir = f.clones.get('run-pending-shutdown')!.dir;
    f.server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    const acpExit = Promise.withResolvers<void>();
    acpMock.shutdown.mockImplementation(() => acpExit.promise);
    const stopping = f.server.shutdown(0);
    acpExit.resolve();

    await vi.waitFor(() => expect(f.clones.get('run-pending-shutdown')?.cancel).toHaveBeenCalledOnce());
    expect(f.exit).not.toHaveBeenCalled();
    expect(existsSync(runDir)).toBe(true);
    f.clones.get('run-pending-shutdown')!.ready.resolve();
    await run;
    await stopping;

    expect(f.exit).toHaveBeenCalledWith(0);
    expect(existsSync(owner.dir)).toBe(false);
    expect(existsSync(runDir)).toBe(false);
  });

  it('keeps both completed clones when bounded ACP teardown cannot confirm process exit', async () => {
    const f = managedServer();
    const owner = await provisionMain(f, 'main-unconfirmed-clones');
    const run = await owner.runClones.create('run-unconfirmed');
    const runDir = run.dir!;
    f.server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
    acpMock.shutdown.mockImplementation(() => new Promise<void>(() => {}));
    vi.useFakeTimers();
    try {
      const stopping = f.server.shutdown(0);
      await vi.advanceTimersByTimeAsync(5000);
      await stopping;
      expect(existsSync(owner.dir)).toBe(true);
      expect(existsSync(runDir)).toBe(true);
      expect(f.exit).toHaveBeenCalledWith(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('detach retains ready and pending clones without stopping their service', async () => {
    const f = managedServer(['run-pending-detach']);
    const owner = await provisionMain(f, 'main-detach-clones');
    const ready = await owner.runClones.create('run-ready-detach');
    const pending = owner.runClones.create('run-pending-detach');
    await vi.waitFor(() => expect(f.clones.has('run-pending-detach')).toBe(true));

    f.server.detach();

    expect(f.exit).not.toHaveBeenCalled();
    expect(existsSync(owner.dir)).toBe(true);
    expect(existsSync(ready.dir!)).toBe(true);
    expect(existsSync(f.clones.get('run-pending-detach')!.dir)).toBe(true);
    expect(owner.runClones.lookup('run-ready-detach')).toBe(ready.dir);
    f.clones.get('run-pending-detach')!.ready.resolve();
    await pending;
  });
});

describe('RemoteServer provision — label check', { timeout: 30_000 }, () => {
  const workspaceBase = () => path.join(repoDir, '.janissary', 'workspace');
  const peerRecords = () => path.join(repoDir, '.janissary', 'remote');

  it('answers name-in-use for a label a live peer on this host carries, provisioning nothing', async () => {
    mkdirSync(peerRecords(), { recursive: true });
    const record = path.join(peerRecords(), `${randomUUID()}.json`);
    writeFileSync(record, JSON.stringify({ pid: process.pid, socket: '/tmp/none.sock', label: 'held-label' }));
    const { server, frames } = makeServer();
    try {
      server.receive(`${encodeFrame({ type: 'provision', label: 'held-label' })}\n`);
      await vi.waitFor(() => expect(frames).toEqual([{ type: 'name-in-use', label: 'held-label' }]));
      expect(existsSync(path.join(workspaceBase(), 'held-label'))).toBe(false);
    } finally {
      rmSync(record, { force: true });
    }
  });

  it('answers name-in-use for a label a live peer carries in another case, removing nothing', async () => {
    const owned = path.join(workspaceBase(), 'case-label');
    mkdirSync(owned, { recursive: true });
    writeFileSync(path.join(owned, 'live.txt'), 'live work');
    mkdirSync(peerRecords(), { recursive: true });
    const record = path.join(peerRecords(), `${randomUUID()}.json`);
    writeFileSync(record, JSON.stringify({ pid: process.pid, socket: '/tmp/none.sock', label: 'case-label' }));
    const { server, frames } = makeServer();
    try {
      server.receive(`${encodeFrame({ type: 'provision', label: 'CASE-LABEL' })}\n`);
      await vi.waitFor(() => expect(frames).toEqual([{ type: 'name-in-use', label: 'CASE-LABEL' }]));
      expect(existsSync(path.join(owned, 'live.txt'))).toBe(true);
    } finally {
      rmSync(record, { force: true });
      rmSync(owned, { recursive: true, force: true });
    }
  });

  it('removes a leftover with nothing running in it, clones, and reports the removal', async () => {
    const leftover = path.join(workspaceBase(), 'leftover-label');
    mkdirSync(leftover, { recursive: true });
    writeFileSync(path.join(leftover, 'uncommitted.txt'), 'stale work');
    const { server, frames } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'leftover-label' })}\n`);
    await waitForWorkspaceReady(frames);

    expect(frames.find((f) => f.type === 'workspace-ready')).toMatchObject({ dir: leftover, cleaned: leftover });
    expect(existsSync(path.join(leftover, 'uncommitted.txt'))).toBe(false);
    expect(existsSync(path.join(leftover, 'README.md'))).toBe(true);
    server.shutdown(0);
  });

  it('keeps a leftover and refuses the root when it has lost its origin remote', async () => {
    const leftover = path.join(workspaceBase(), 'originless-label');
    mkdirSync(leftover, { recursive: true });
    writeFileSync(path.join(leftover, 'uncommitted.txt'), 'stale work');
    execSync('git remote remove origin', { cwd: repoDir, stdio: 'pipe' });
    const { server, frames } = makeServer();
    try {
      server.receive(`${encodeFrame({ type: 'provision', label: 'originless-label' })}\n`);
      await vi.waitFor(() => expect(frames).toHaveLength(1));
      expect(frames[0]).toEqual({ type: 'root-refused', refusal: { kind: 'no-origin', path: repoDir } });
      expect(existsSync(path.join(leftover, 'uncommitted.txt'))).toBe(true);
    } finally {
      execSync(`git remote add origin "${path.join(tmpDir, 'origin.git')}"`, { cwd: repoDir, stdio: 'pipe' });
      rmSync(leftover, { recursive: true, force: true });
    }
  });

  it('answers name-in-use with the path and reason when a leftover cannot be removed', async () => {
    const leftover = path.join(workspaceBase(), 'stuck-label');
    mkdirSync(path.join(leftover, 'nested'), { recursive: true });
    chmodSync(workspaceBase(), 0o500);
    const { server, frames } = makeServer();
    try {
      server.receive(`${encodeFrame({ type: 'provision', label: 'stuck-label' })}\n`);
      await vi.waitFor(() => expect(frames).toHaveLength(1));
      expect(frames[0]).toMatchObject({ type: 'name-in-use', label: 'stuck-label', path: leftover, reason: expect.stringMatching(/EACCES|EPERM/) });
    } finally {
      chmodSync(workspaceBase(), 0o755);
      rmSync(leftover, { recursive: true, force: true });
    }
  });

  it('refuses a label that climbs out of the workspace base, leaving the folder there intact', async () => {
    const sentinel = path.join(repoDir, '.janissary', 'sentinel');
    mkdirSync(sentinel, { recursive: true });
    writeFileSync(path.join(sentinel, 'keep.txt'), 'keep');
    const { server, frames } = makeServer();
    try {
      server.receive(`${encodeFrame({ type: 'provision', label: '../sentinel' })}\n`);
      await vi.waitFor(() => expect(frames).toHaveLength(1));
      expect(frames[0]).toMatchObject({
        type: 'workspace-failed',
        message: expect.stringMatching(/^Cannot launch "\.\.\/sentinel": a workspace name must be a single folder name/),
      });
      expect(existsSync(path.join(sentinel, 'keep.txt'))).toBe(true);
    } finally {
      rmSync(sentinel, { recursive: true, force: true });
    }
  });

  it('writes the label into the peer record before it clones', async () => {
    const order: string[] = [];
    await provisionRemoteWorkspace({
      emit: () => {},
      workspaces: { create: vi.fn(() => { order.push('clone'); return { error: 'stop here' }; }) } as unknown as WorkspaceManager,
      peer: { setLabel: vi.fn(() => { order.push('label'); }) } as unknown as DetachedPeer,
      idle: () => true,
      stopping: () => false,
      provisioned: vi.fn(),
    }, 'ordered-label', {}, {});
    expect(order).toEqual(['label', 'clone']);
  });

  it('clones the workspace with the forwarded GitHub token', async () => {
    const create = vi.fn(() => ({ error: 'stop here' }));
    await provisionRemoteWorkspace({
      emit: () => {},
      workspaces: { create } as unknown as WorkspaceManager,
      peer: undefined,
      idle: () => true,
      stopping: () => false,
      provisioned: vi.fn(),
    }, 'token-label', { github: 'github_pat_forwarded' }, {});
    expect(create).toHaveBeenCalledWith('token-label', 'github_pat_forwarded');
  });
});

describe('RemoteServer — settling the root', { timeout: 30_000 }, () => {
  const origin = () => path.join(tmpDir, 'origin.git');
  // Settles the way `settleRoot` does for the workspace base, but against the suite's own Claude
  // config, and puts the base back on the shared repository afterwards.
  const claudeJson = () => path.join(tmpDir, '.claude.json');
  const settleAt = (root: string) => { initWorkspaceDir(root, claudeJson()); return new WorkspaceManager(root); };
  const serverAt = (pathArgument: string) => {
    const frames: ServerFrame[] = [];
    const exit = vi.fn();
    const server = new RemoteServer(pathArgument, (frame) => { frames.push(frame); }, exit, { settle: settleAt, home: homeDir });
    return { server, frames, exit };
  };

  it('writes the handshake at once, carrying no root, before any root is resolved', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stubs = [
      vi.spyOn(process.stdout, 'on').mockImplementation(() => process.stdout),
      vi.spyOn(process.stdin, 'on').mockImplementation(() => process.stdin),
      vi.spyOn(process.stdin, 'setEncoding').mockImplementation(() => process.stdin),
      vi.spyOn(process.stdin, 'resume').mockImplementation(() => process.stdin),
    ];
    try {
      const { server, frames } = serverAt(path.join(tmpDir, 'never-there'));
      server.listen();
      const line = String(write.mock.calls[0][0]);
      expect(line).not.toContain('root');
      expect(parseHandshake(line)).toEqual({ version: REMOTE_PROTOCOL_VERSION, session: server.sessionId });
      expect(frames).toEqual([]);
    } finally {
      write.mockRestore();
      for (const stub of stubs) stub.mockRestore();
    }
  });

  it('answers root-refused for an unusable root and starts nothing', () => {
    const { server, frames } = serverAt(plainDir);
    server.receive(`${encodeFrame({ type: 'provision', label: 'plain-label', origin: origin() })}\n`);
    expect(frames).toEqual([{ type: 'root-refused', refusal: { kind: 'not-repository', path: plainDir } }]);
    expect(existsSync(path.join(plainDir, '.janissary'))).toBe(false);
  });

  it('refuses a root whose origin is another repository', () => {
    const { server, frames } = serverAt(repoDir);
    server.receive(`${encodeFrame({ type: 'provision', label: 'other-label', origin: 'git@github.com:owner/other.git' })}\n`);
    expect(frames).toEqual([{
      type: 'root-refused',
      refusal: { kind: 'different-origin', path: repoDir, other: origin(), url: 'git@github.com:owner/other.git' },
    }]);
  });

  it('offers a missing root, clones it on a yes, and reports the clone on workspace-ready', async () => {
    const target = path.join(tmpDir, 'offered', 'proj');
    const { server, frames } = serverAt(target);
    try {
      server.receive(`${encodeFrame({ type: 'provision', label: 'offered-label', origin: origin() })}\n`);
      await vi.waitFor(() => expect(frames).toEqual([{ type: 'clone-offer', path: target, url: origin() }]));
      server.receive(`${encodeFrame({ type: 'clone-answer', accept: true })}\n`);
      await waitForWorkspaceReady(frames);
      expect(frames.find((frame) => frame.type === 'workspace-ready')).toMatchObject({
        dir: path.join(target, '.janissary', 'workspace', 'offered-label'),
        cloned: { url: origin(), path: target },
      });
      expect(existsSync(path.join(target, 'README.md'))).toBe(true);
      server.shutdown(0);
    } finally {
      initWorkspaceDir(repoDir, claudeJson());
      rmSync(path.join(tmpDir, 'offered'), { recursive: true, force: true });
    }
  });

  it('declines a pending offer on shutdown, creating nothing', async () => {
    const parent = path.join(tmpDir, 'abandoned');
    const target = path.join(parent, 'proj');
    const { server, frames, exit } = serverAt(target);
    server.receive(`${encodeFrame({ type: 'provision', label: 'abandoned-label', origin: origin() })}\n`);
    await vi.waitFor(() => expect(frames.map((frame) => frame.type)).toEqual(['clone-offer']));
    server.shutdown(0);
    expect(exit).toHaveBeenCalledWith(0);
    // A declined offer unwinds in microtasks, all of which have run by the next turn of the event loop.
    await new Promise<void>((resolve) => { setImmediate(resolve); });
    expect(frames.map((frame) => frame.type)).toEqual(['clone-offer']);
    // An accepted offer makes the parent before its clone starts, so this shows none was started.
    expect(existsSync(parent)).toBe(false);
  });

  it('refuses a clone-answer with no offer pending', () => {
    const { server, frames } = serverAt(repoDir);
    server.receive(`${encodeFrame({ type: 'clone-answer', accept: true })}\n`);
    expect(frames).toEqual([{ type: 'workspace-failed', message: 'Unexpected remote frame "clone-answer".' }]);
  });

  it('answers attach with accepted: false when no root can be resolved', () => {
    const { server, frames } = serverAt(path.join(tmpDir, 'never-there'));
    server.receive(`${encodeFrame({ type: 'attach', session: randomUUID() })}\n`);
    expect(frames).toEqual([{ type: 'attach-result', accepted: false }]);
  });

  it('answers a parked-capture query with no capture when no root can be resolved', () => {
    const { server, frames } = serverAt(path.join(tmpDir, 'never-there'));
    server.receive(`${encodeFrame({ type: 'capture-request', session: randomUUID(), id: 'r1', request: 'q1' })}\n`);
    expect(frames).toEqual([{ type: 'capture-reply', id: 'r1', request: 'q1' }]);
  });

  // A home-directory launch roots its session at `<home>/<repo-name>` (`origin` here, after the
  // suite's `origin.git`), and the relay reaches it only by classifying with the frame's origin.
  describe.skipIf(peerSocketPathTooLong)('relaying into a session rooted at <home>/<repo-name>', () => {
    const relayHome = () => path.join(tmpDir, 'relay-home');
    const homeServer = () => {
      const frames: ServerFrame[] = [];
      const server = new RemoteServer('~', (frame) => { frames.push(frame); }, vi.fn(), { settle: settleAt, home: relayHome() });
      return { server, frames };
    };

    beforeEach(() => { mkdirSync(relayHome(), { recursive: true }); });
    afterEach(() => { rmSync(relayHome(), { recursive: true, force: true }); });

    const parkAtHomeClone = async (
      capture?: (id: string) => { text: string; capturedAt: number } | undefined, receive: (data: string) => void = vi.fn(),
    ) => {
      const root = path.join(relayHome(), 'origin');
      execSync(`git clone "${origin()}" "${root}"`, { stdio: 'pipe' });
      const peer = new DetachedPeer(root, randomUUID(), receive, vi.fn(), capture);
      await peer.start(vi.fn());
      peer.detach();
      return peer;
    };

    it('relays an attach carrying the origin into the peer parked under the home clone', async () => {
      const peer = await parkAtHomeClone();
      const output: string[] = [];
      const write = vi.spyOn(process.stdout, 'write').mockImplementation((data) => { output.push(String(data)); return true; });
      const { server } = homeServer();
      try {
        server.receive(`${encodeFrame({ type: 'attach', session: peer.session, origin: origin() })}\n`);
        await vi.waitFor(() => expect(output.join('')).toContain('"accepted":true'));
      } finally { server.shutdown(0); write.mockRestore(); peer.dispose(); }
    });

    it('exits nonzero with no attach-result when the peer parked under the home clone speaks another version', async () => {
      const peer = await parkAtHomeClone();
      const recordPath = path.join(relayHome(), 'origin', '.janissary', 'remote', `${peer.session}.json`);
      const record = JSON.parse(readFileSync(recordPath, 'utf8'));
      writeFileSync(recordPath, JSON.stringify({ ...record, version: REMOTE_PROTOCOL_VERSION - 1 }));
      const output: string[] = [], frames: ServerFrame[] = [], exit = vi.fn();
      const write = vi.spyOn(process.stdout, 'write').mockImplementation((data) => { output.push(String(data)); return true; });
      const server = new RemoteServer('~', (frame) => { frames.push(frame); }, exit, { settle: settleAt, home: relayHome() });
      try {
        server.receive(`${encodeFrame({ type: 'attach', session: peer.session, origin: origin() })}\n`);
        await vi.waitFor(() => expect(exit).toHaveBeenCalledExactlyOnceWith(1));
        expect(frames).toEqual([]); expect(output.join('')).not.toContain('attach-result');
      } finally { write.mockRestore(); peer.dispose(); }
    });

    // The relay version refusal must not strand a session nobody can end: a terminate still reaches
    // the older peer, but what the local side sends after it — here a role `acp-open` — never does.
    it('terminates the peer parked under the home clone that speaks another version, relaying nothing the local side sends', async () => {
      const received = vi.fn();
      const peer = await parkAtHomeClone(undefined, received);
      const recordPath = path.join(relayHome(), 'origin', '.janissary', 'remote', `${peer.session}.json`);
      const record = JSON.parse(readFileSync(recordPath, 'utf8'));
      writeFileSync(recordPath, JSON.stringify({ ...record, version: REMOTE_PROTOCOL_VERSION - 1 }));
      const output: string[] = [], frames: ServerFrame[] = [], exit = vi.fn();
      const write = vi.spyOn(process.stdout, 'write').mockImplementation((data) => { output.push(String(data)); return true; });
      const server = new RemoteServer('~', (frame) => { frames.push(frame); }, exit, { settle: settleAt, home: relayHome() });
      try {
        server.receive(`${encodeFrame({ type: 'attach', session: peer.session, restore: true, origin: origin(), terminate: true })}\n`);
        await vi.waitFor(() => expect(output.join('')).toContain('"accepted":true'));
        server.receive(`${encodeFrame({ ...ACP_OPEN_FRAME, sessionMeta: { claudeCode: { options: { tools: [] } } } })}\n`);
        server.receive(`${encodeFrame({ type: 'shutdown' })}\n`);
        await vi.waitFor(() => expect(exit).toHaveBeenCalledExactlyOnceWith(1));
        expect(received.mock.calls.map(([data]) => String(data)).join('')).toBe(`${encodeFrame({ type: 'shutdown' })}\n`);
        expect(output).toEqual([`${encodeFrame({ type: 'attach-result', accepted: true })}\n`]);
        expect(frames).toEqual([]);
      } finally { write.mockRestore(); peer.dispose(); }
    });

    it('answers a parked-capture query carrying the origin from the peer parked under the home clone', async () => {
      const peer = await parkAtHomeClone((id) => (id === 'r1' ? { text: 'home screen', capturedAt: 7 } : undefined));
      const { server, frames } = homeServer();
      try {
        server.receive(`${encodeFrame({ type: 'capture-request', session: peer.session, id: 'r1', request: 'q1', origin: origin() })}\n`);
        await vi.waitFor(() => expect(frames).toEqual([
          { type: 'capture-reply', id: 'r1', request: 'q1', text: 'home screen', capturedAt: 7 },
        ]));
      } finally { peer.dispose(); }
    });

    it('answers accepted: false for a missing home clone, offering nothing and creating nothing', () => {
      const { server, frames } = homeServer();
      server.receive(`${encodeFrame({ type: 'attach', session: randomUUID(), origin: origin() })}\n`);
      expect(frames).toEqual([{ type: 'attach-result', accepted: false }]);
      expect(existsSync(path.join(relayHome(), 'origin'))).toBe(false);
    });
  });
});

describe.skipIf(peerSocketPathTooLong)('detached peer rendezvous', { timeout: 30_000 }, () => {
  it('reports its link state across start, attach, detach, and dispose', async () => {
    const linkChanged = vi.fn();
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn(), undefined, undefined, linkChanged);
    try {
      expect(peer.linked()).toBe(false);
      await peer.start(vi.fn());
      expect(peer.linked()).toBe(true);
      peer.detach();
      expect(peer.linked()).toBe(false);
      expect(linkChanged.mock.calls).toEqual([[false]]);
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('')).toContain('"accepted":true'));
        expect(peer.linked()).toBe(true);
        expect(linkChanged.mock.calls).toEqual([[false], [true]]);
        socket.destroy();
        await vi.waitFor(() => expect(linkChanged.mock.calls).toEqual([[false], [true], [false]]));
        expect(peer.linked()).toBe(false);
      } finally { socket.destroy(); }
    } finally { peer.dispose(); }
    expect(peer.linked()).toBe(false);
  });

  it('applies a models-catalog relayed after an accepted attach to the parked peer\'s run host', async () => {
    const { server, frames } = makeServer();
    const provisionCatalog = { claude: [{ id: 'provisioned-model' }] };
    server.receive(`${encodeFrame({ type: 'provision', label: 'catalog-relay', catalog: provisionCatalog })}\n`);
    await waitForWorkspaceReady(frames);
    const owner = provisionSpy.workspaces.at(-1) as ProvisionedWorkspace;
    expect(owner.delegation.readCatalog()).toEqual(provisionCatalog);

    const peer = new DetachedPeer(repoDir, randomUUID(), (data) => { server.receive(data); }, vi.fn());
    await peer.start(vi.fn());
    peer.detach();
    const output: string[] = [];
    const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
    try {
      await vi.waitFor(() => expect(output.join('')).toContain('"accepted":true'));
      const updatedCatalog = { claude: [{ id: 'relayed-model' }] };
      socket.write(`${encodeFrame({ type: 'models-catalog', catalog: updatedCatalog })}\n`);
      await vi.waitFor(() => expect(owner.delegation.readCatalog()).toEqual(updatedCatalog));
    } finally {
      socket.destroy();
      peer.dispose();
      server.shutdown(0);
    }
  });

  it('delivers the pending MCP ids on the accepted attach before replaying frames', async () => {
    const pendingCalls = () => ['call-9'];
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn(),
      undefined, undefined, undefined, pendingCalls);
    try {
      await peer.start(vi.fn());
      peer.detach();
      peer.emit({ type: 'transcript', blocks: ['Buffered output'] });
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
          { type: 'attach-result', accepted: true, mcpPending: ['call-9'] },
          { type: 'transcript', blocks: ['Buffered output'] },
        ]));
      } finally {
        socket.destroy();
      }
    } finally {
      peer.dispose();
    }
  });

  it.each([
    ['pipe', []],
    ['pty', ['before']],
  ] as const)('keeps a real %s shell and workspace through terminal hangup and a fresh remote-serve process', async (mode, replayed) => {
    const script = `
      import { RemoteServer } from ${JSON.stringify(new URL('index.ts', import.meta.url).href)};
      import { wireShutdown } from ${JSON.stringify(new URL('start.ts', import.meta.url).href)};
      import { WorkspaceManager } from ${JSON.stringify(new URL('../../workspace/manager.ts', import.meta.url).href)};
      import { initWorkspaceDir } from ${JSON.stringify(new URL('../../workspace/index.ts', import.meta.url).href)};
      import { getConfig } from ${JSON.stringify(new URL('../../config.ts', import.meta.url).href)};
      getConfig().sandboxWorkspaces = false;
      initWorkspaceDir(process.argv[1], process.argv[1] + '/absent-config');
      if (process.stdin.isTTY) process.stdin.setRawMode(true);
      const server = new RemoteServer(process.argv[1], undefined, undefined, { settle: (root) => new WorkspaceManager(root) });
      wireShutdown(server);
      server.listen();
    `;
    const start = () => {
      const child = spawnTerminal(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script, repoDir], {
        env: { ...process.env, SHELL: '/bin/bash' },
      });
      let buffer = '';
      const lines: string[] = [];
      child.onData((chunk: string) => {
        buffer += chunk;
        let newline = buffer.indexOf('\n');
        while (newline !== -1) {
          lines.push(buffer.slice(0, newline)); buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf('\n');
        }
      });
      return { child, lines, send: (frame: Parameters<typeof encodeFrame>[0]) => child.write(`${encodeFrame(frame)}\n`) };
    };
    const peer = start();
    let proxy: ReturnType<typeof start> | undefined;
    const stop = async (child: ReturnType<typeof spawnTerminal>) => {
      try { process.kill(child.pid, 'SIGTERM'); } catch { return; }
      await vi.waitFor(() => expect(() => process.kill(child.pid, 0)).toThrow());
    };
    try {
      await vi.waitFor(() => expect(peer.lines[0]).toContain('__JANUS_REMOTE__'), { timeout: 10_000 });
      expect(peer.lines[0]).not.toContain('"root"');
      const handshake = parseHandshake(peer.lines[0]);
      if ('error' in handshake || !handshake.session) throw new Error('missing peer identity');
      peer.send({ type: 'provision', label: 'real-sleep-shell' });
      await vi.waitFor(() => expect(peer.lines.some((line) => line.includes('workspace-ready'))).toBe(true), { timeout: 10_000 });
      peer.send({ ...SPAWN_FRAME, id: 'shell', program: 'sh', command: '/bin/sh', mode });
      peer.send({ type: 'input', id: 'shell', data: 'printf "before:%s\\n" "$$"\n' });
      const outputs = (lines: string[]) => lines.map((line) => decodeFrame(line))
        .filter((frame) => 'type' in frame && frame.type === 'output').map((frame) => frame.data).join('');
      await vi.waitFor(() => expect(outputs(peer.lines)).toMatch(/before:\d+/), { timeout: 10_000 });
      const shellPid = /before:(\d+)/.exec(outputs(peer.lines))![1];
      peer.child.kill();
      proxy = start();
      const restored = proxy;
      await vi.waitFor(() => expect(restored.lines[0]).toContain('__JANUS_REMOTE__'), { timeout: 10_000 });
      restored.send({ type: 'attach', session: handshake.session, restore: true });
      await vi.waitFor(() => expect(restored.lines.join('\n')).toContain('"accepted":true'));
      for (const marker of replayed) await vi.waitFor(() => expect(outputs(restored.lines)).toContain(`${marker}:${shellPid}`));
      restored.send({ type: 'input', id: 'shell', data: 'printf "after:%s\\n" "$$"\n' });
      await vi.waitFor(() => expect(outputs(restored.lines)).toContain(`after:${shellPid}`));
      expect(() => process.kill(peer.child.pid, 0)).not.toThrow();
      expect(existsSync(path.join(repoDir, '.janissary', 'workspace', 'real-sleep-shell'))).toBe(true);
      const channel = new RemoteChannel({
        id: 'closing-ssh', write: (data) => restored.child.write(data), kill: () => restored.child.kill(),
      }, { onTerminalData: vi.fn(), onAttached: vi.fn(), onFrame: vi.fn(), onError: vi.fn(), onClose: vi.fn() });
      restored.child.onExit(() => channel.closed());
      channel.receive(`${encodeHandshake()}\n`);
      // Closed the way every local path ends a session: an immediate kill can drop the shutdown frame
      // before the pty hands it to the relay, which leaves the peer parked with its workspace.
      channel.finish();
      channel.closeAfterShutdown();
      await vi.waitFor(
        () => expect(existsSync(path.join(repoDir, '.janissary', 'workspace', 'real-sleep-shell'))).toBe(false),
        { timeout: 10_000 },
      );
    } finally {
      if (proxy) await stop(proxy.child);
      await stop(peer.child);
    }
    expect(existsSync(path.join(repoDir, '.janissary', 'workspace', 'real-sleep-shell'))).toBe(false);
  }, 30_000);
  it('attaches over a private socket, redraws terminals, and replays only missed transcript blocks', async () => {
    const received = vi.fn(), output: string[] = [];
    const peer = new DetachedPeer(repoDir, randomUUID(), received, vi.fn());
    await peer.start(vi.fn());
    peer.emit({ type: 'transcript', blocks: ['already delivered'] });
    peer.detach();
    peer.emit({ type: 'output', id: 'r1', data: 'missed terminal bytes' });
    peer.emit({ type: 'transcript', blocks: ['first missed block'] });
    peer.emit({ type: 'transcript', blocks: ['second missed block'] });
    peer.emit({ type: 'acp-chunk', id: 'a1', text: 'reply' });
    peer.emit({ type: 'acp-run-end', id: 'a1', reason: 'answered' });
    peer.track({ ...SPAWN_FRAME, id: 'shell', mode: 'pipe' });
    peer.emit({ type: 'output', id: 'shell', data: 'command completion sentinel' });
    const ended = vi.fn();
    const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, ended)!;
    try {
      const lastMissed = `${encodeFrame({ type: 'output', id: 'shell', data: 'command completion sentinel' })}\n`;
      await vi.waitFor(() => expect(output.join('').endsWith(lastMissed)).toBe(true));
      const frames = output.join('').trim().split('\n').map((line) => JSON.parse(line));
      expect(frames.map((frame) => frame.type)).toEqual(['attach-result', 'output', 'output', 'transcript', 'transcript', 'acp-chunk', 'acp-run-end', 'output']);
      expect(frames.at(-1).id).toBe('shell');
      socket.write(`${encodeFrame({ type: 'input', id: 'r1', data: 'new input' })}\n`);
      await vi.waitFor(() => expect(received).toHaveBeenCalledWith(expect.stringContaining('input')));
      socket.destroy(); await vi.waitFor(() => expect(ended).toHaveBeenCalledWith(false));
      output.length = 0;
      const again = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        const lastRedrawn = `${encodeFrame({ type: 'output', id: 'shell', data: '\u{1B}ccommand completion sentinel' })}\n`;
        await vi.waitFor(() => expect(output.join('').endsWith(lastRedrawn)).toBe(true));
        expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
          { type: 'attach-result', accepted: true },
          { type: 'output', id: 'r1', data: '\u{1B}cmissed terminal bytes' },
          { type: 'output', id: 'shell', data: '\u{1B}ccommand completion sentinel' },
        ]);
      } finally { again.destroy(); }
    } finally { socket.destroy(); peer.dispose(); }
  });

  it('restores earlier and detached display and transcript history through the relay exactly once', async () => {
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    peer.emit({ type: 'output', id: 'terminal', data: 'before detach\r\n' });
    peer.emit({ type: 'transcript', blocks: ['earlier turn'] });
    peer.detach();
    peer.emit({ type: 'output', id: 'terminal', data: 'while detached' });
    peer.emit({ type: 'transcript', blocks: ['later turn'] });
    const output: string[] = [];
    const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn(), true)!;
    try {
      await vi.waitFor(() => expect(output.join('')).toContain('transcript'));
      expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
        { type: 'attach-result', accepted: true },
        { type: 'output', id: 'terminal', data: '\u{1B}cbefore detach\r\nwhile detached' },
        { type: 'transcript', blocks: ['earlier turn', 'later turn'] },
      ]);
    } finally { socket.destroy(); peer.dispose(); }
  });

  it('restores retained agent pipe output through the relay', async () => {
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    peer.track({ type: 'spawn', id: 'agent', program: 'shell', command: 'shell', mode: 'pipe', agentName: 'agent' });
    peer.emit({ type: 'output', id: 'agent', data: 'before detach' });
    peer.detach();
    peer.emit({ type: 'output', id: 'agent', data: ' while detached' });
    const output: string[] = [];
    const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn(), true)!;
    try {
      await vi.waitFor(() => expect(output.join('').trim().split('\n')).toHaveLength(2));
      expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
        { type: 'attach-result', accepted: true },
        { type: 'output', id: 'agent', data: '\u{1B}cbefore detach while detached' },
      ]);
    } finally { socket.destroy(); peer.dispose(); }
  });

  it('replays a piped shell\'s commands beside its output through the relay', async () => {
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    peer.track({ type: 'spawn', id: 'agent', program: 'shell', command: 'shell', mode: 'pipe', agentName: 'agent' });
    peer.input({ type: 'input', id: 'agent', data: '{ :; ls\n} 2>&1; echo "__JS_END_3_1__"\n' });
    peer.emit({ type: 'output', id: 'agent', data: 'web\n__JS_END_3_1__\n' });
    peer.detach();
    peer.input({ type: 'input', id: 'agent', data: '{ :; ps\n} 2>&1; echo "__JS_END_3_2__"\n' });
    peer.emit({ type: 'output', id: 'agent', data: 'not permitted\n__JS_END_3_2__\n' });
    const output: string[] = [];
    const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn(), true)!;
    try {
      await vi.waitFor(() => expect(output.join('')).toContain('shell-history'));
      expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
        { type: 'attach-result', accepted: true },
        { type: 'shell-history', id: 'agent', runs: [
          { source: 'input', text: '{ :; ls\n} 2>&1; echo "__JS_END_3_1__"\n' },
          { source: 'output', text: 'web\n__JS_END_3_1__\n' },
          { source: 'input', text: '{ :; ps\n} 2>&1; echo "__JS_END_3_2__"\n' },
          { source: 'output', text: 'not permitted\n__JS_END_3_2__\n' },
        ] },
      ]);
    } finally { socket.destroy(); peer.dispose(); }
  });

  // A pty echoes what is written to it, so its retained output already carries the commands; keeping
  // the input as well would replay every keystroke twice.
  it('does not retain input written to a pty process', async () => {
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    peer.track({ type: 'spawn', id: 'terminal', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude' });
    peer.input({ type: 'input', id: 'terminal', data: 'hello' });
    peer.emit({ type: 'output', id: 'terminal', data: 'hello\r\n' });
    peer.detach();
    const output: string[] = [];
    const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn(), true)!;
    try {
      await vi.waitFor(() => expect(output.join('').trim().split('\n')).toHaveLength(2));
      expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
        { type: 'attach-result', accepted: true },
        { type: 'output', id: 'terminal', data: '\u{1B}chello\r\n' },
      ]);
    } finally { socket.destroy(); peer.dispose(); }
  });

  it('drops the oldest buffered frames once the replay budget is exceeded, and reports the gap', async () => {
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    peer.detach();
    const big = 'x'.repeat(50_000);
    for (let index = 0; index < 30; index++) peer.emit({ type: 'transcript', blocks: [`${big}-${index}`] });
    const output: string[] = [];
    const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
    try {
      // The replay spans many socket reads, so wait for its last frame rather than its first.
      const lastFrame = `${encodeFrame({ type: 'transcript', blocks: [`${big}-29`] })}\n`;
      await vi.waitFor(() => expect(output.join('').endsWith(lastFrame)).toBe(true));
      const frames = output.join('').trim().split('\n').map((line) => decodeFrame(line));
      expect(frames[0]).toMatchObject({ type: 'attach-result', accepted: true, truncated: true });
      const transcripts = frames.filter((frame) => 'type' in frame && frame.type === 'transcript') as Extract<ServerFrame, { type: 'transcript' }>[];
      expect(transcripts.length).toBeLessThan(30);
      expect(transcripts.at(-1)!.blocks[0]).toContain('-29');
      expect(transcripts.some((frame) => frame.blocks[0].includes('-0'))).toBe(false);
    } finally { socket.destroy(); peer.dispose(); }
  });

  it('refuses the wrong session and distinguishes a dead pid from a live unreachable peer', async () => {
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    const recordPath = path.join(repoDir, '.janissary', 'remote', `${peer.session}.json`);
    const record = JSON.parse(readFileSync(recordPath, 'utf8'));
    const socket = createConnection(record.socket);
    const output: string[] = [];
    socket.setEncoding('utf8'); socket.on('data', (data: string) => { output.push(data); });
    try {
      socket.write(`${encodeFrame({ type: 'attach', session: randomUUID() })}\n`);
      await vi.waitFor(() => expect(output.join('')).toContain('"accepted":false'));
      const ended = vi.fn();
      const unknown = relayPeer(repoDir, randomUUID(), vi.fn(), ended);
      expect(unknown).toBeUndefined(); expect(ended).toHaveBeenLastCalledWith(true);
      writeFileSync(recordPath, JSON.stringify({ pid: 2_147_483_647, socket: record.socket }));
      expect(relayPeer(repoDir, peer.session, vi.fn(), ended)).toBeUndefined();
      expect(ended).toHaveBeenLastCalledWith(true);
      ended.mockClear();
      writeFileSync(recordPath, JSON.stringify({ pid: process.pid, socket: path.join(tmpDir, 'absent.sock'), version: REMOTE_PROTOCOL_VERSION }));
      const unreachable = relayPeer(repoDir, peer.session, vi.fn(), ended)!;
      await vi.waitFor(() => expect(ended).toHaveBeenCalledExactlyOnceWith(false));
      unreachable.destroy();
    } finally { socket.destroy(); peer.dispose(); }
  });

  it('stamps its record with this build\'s protocol version, and keeps it when the label is set', async () => {
    const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
    await peer.start(vi.fn());
    const recordPath = path.join(repoDir, '.janissary', 'remote', `${peer.session}.json`);
    try {
      expect(JSON.parse(readFileSync(recordPath, 'utf8'))).toMatchObject({ pid: process.pid, version: REMOTE_PROTOCOL_VERSION });
      peer.setLabel('claude');
      expect(JSON.parse(readFileSync(recordPath, 'utf8'))).toMatchObject({ label: 'claude', version: REMOTE_PROTOCOL_VERSION });
    } finally { peer.dispose(); }
  });

  it.each([
    ['no version', undefined],
    ['an older version', REMOTE_PROTOCOL_VERSION - 1],
    ['a newer version', REMOTE_PROTOCOL_VERSION + 1],
  ])('never connects to a live peer whose record carries %s, and leaves it parked', async (_name, version) => {
    const received = vi.fn();
    const peer = new DetachedPeer(repoDir, randomUUID(), received, vi.fn());
    await peer.start(vi.fn());
    peer.detach();
    peer.emit({ type: 'transcript', blocks: ['held while parked'] });
    const recordPath = path.join(repoDir, '.janissary', 'remote', `${peer.session}.json`);
    const record = JSON.parse(readFileSync(recordPath, 'utf8'));
    const output: string[] = [];
    try {
      writeFileSync(recordPath, JSON.stringify({ pid: record.pid, socket: record.socket, ...(version !== undefined && { version }) }));
      const ended = vi.fn();
      expect(relayPeer(repoDir, peer.session, (data) => { output.push(data); }, ended)).toBeUndefined();
      expect(ended).toHaveBeenCalledExactlyOnceWith(false);
      writeFileSync(recordPath, JSON.stringify(record));
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        // The peer takes connections in order, so one made by the refused relay would have been answered
        // before this one, and its frames would be in the same output.
        await vi.waitFor(() => expect(output.join('')).toContain('transcript'));
        expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
          { type: 'attach-result', accepted: true },
          { type: 'transcript', blocks: ['held while parked'] },
        ]);
        // The empty remainder of this relay's own attach line, and nothing from the refused one.
        expect(received).toHaveBeenCalledExactlyOnceWith('');
      } finally { socket.destroy(); }
    } finally { peer.dispose(); }
  });

  describe('terminating a parked peer', () => {
    const recordPathOf = (session: string) => path.join(repoDir, '.janissary', 'remote', `${session}.json`);
    const ACCEPTED = `${encodeFrame({ type: 'attach-result', accepted: true })}\n`;
    const REFUSED = `${encodeFrame({ type: 'attach-result', accepted: false })}\n`;

    // A stand-in for a peer of any version: it records every byte it is sent and answers the first
    // line with `answer`, so the test sees exactly what reached the peer and nothing a decoder dropped.
    // `disconnected` resolves once its connection has closed, after which nothing more can reach it.
    const fakePeer = async (session: string, answer: string, version?: number) => {
      const dir = mkdtempSync(path.join(tmpdir(), 'jt-'));
      const socketPath = path.join(dir, 'peer.sock');
      const received: string[] = [];
      const disconnected = Promise.withResolvers<void>();
      const server = createServer((socket) => {
        socket.setEncoding('utf8');
        socket.on('error', () => socket.destroy());
        socket.on('close', () => { disconnected.resolve(); });
        socket.on('data', (data: string) => {
          const first = !received.join('').includes('\n');
          received.push(data);
          if (first && data.includes('\n')) socket.write(answer);
        });
      });
      await new Promise<void>((resolve) => { server.listen(socketPath, resolve); });
      mkdirSync(path.dirname(recordPathOf(session)), { recursive: true });
      writeFileSync(recordPathOf(session), JSON.stringify({ pid: process.pid, socket: socketPath, ...(version !== undefined && { version }) }));
      return {
        received,
        disconnected: disconnected.promise,
        close: () => { server.close(); rmSync(recordPathOf(session), { force: true }); rmSync(dir, { recursive: true, force: true }); },
      };
    };

    it.each([
      ['no version', undefined],
      ['an older version', REMOTE_PROTOCOL_VERSION - 1],
    ])('writes a peer whose record carries %s only an oldest-encoding attach and then a shutdown, never signalling its pid', async (_name, version) => {
      const session = randomUUID();
      const peer = await fakePeer(session, `${ACCEPTED}${encodeFrame({ type: 'transcript', blocks: ['replayed'] })}\n`, version);
      const kill = vi.spyOn(process, 'kill');
      const output: string[] = [];
      const ended = vi.fn();
      try {
        const socket = relayPeer(repoDir, session, (data) => { output.push(data); }, ended, true, true)!;
        await vi.waitFor(() => expect(output).toEqual([ACCEPTED]));
        socket.write(`${encodeFrame(ACP_OPEN_FRAME)}\n`);
        await vi.waitFor(() => expect(ended).toHaveBeenCalledExactlyOnceWith(false));
        await peer.disconnected;
        expect(peer.received.join('')).toBe(`{"type":"attach","session":"${session}"}\n{"type":"shutdown"}\n`);
        expect(output).toEqual([ACCEPTED]);
        expect(kill.mock.calls.filter(([, signal]) => signal !== 0)).toEqual([]);
      } finally { kill.mockRestore(); peer.close(); }
    });

    it('sends no shutdown to a peer that refuses the terminate, and forwards the refusal', async () => {
      const session = randomUUID();
      const peer = await fakePeer(session, REFUSED);
      const output: string[] = [];
      const ended = vi.fn();
      try {
        relayPeer(repoDir, session, (data) => { output.push(data); }, ended, false, true);
        await vi.waitFor(() => expect(ended).toHaveBeenCalledExactlyOnceWith(false));
        expect(peer.received.join('')).toBe(`{"type":"attach","session":"${session}"}\n`);
        expect(output).toEqual([REFUSED]);
      } finally { peer.close(); }
    });

    it('drops an oversized complete accepted terminate reply before forwarding or shutdown', async () => {
      const session = randomUUID();
      const answer = `${encodeFrame({ type: 'attach-result', accepted: true, ignored: 'x'.repeat(1024) })}\n`;
      const peer = await fakePeer(session, answer);
      const output: string[] = [];
      const ended = vi.fn();
      const socket = relayPeer(repoDir, session, (data) => { output.push(data); }, ended, false, true);
      try {
        await vi.waitFor(() => expect(ended).toHaveBeenCalledExactlyOnceWith(false));
        expect(peer.received.join('')).toBe(`{"type":"attach","session":"${session}"}\n`);
        expect(output).toEqual([]);
      } finally { socket?.destroy(); peer.close(); }
    });

    it('drops a multibyte partial terminate reply when its first line exceeds the byte limit', async () => {
      const session = randomUUID();
      const answer = encodeFrame({ type: 'attach-result', accepted: true, ignored: '💬'.repeat(260) });
      expect(answer).not.toContain('\n');
      expect(Buffer.byteLength(answer)).toBeGreaterThan(1024);
      const peer = await fakePeer(session, answer);
      const output: string[] = [];
      const ended = vi.fn();
      const socket = relayPeer(repoDir, session, (data) => { output.push(data); }, ended, false, true);
      try {
        await vi.waitFor(() => expect(ended).toHaveBeenCalledExactlyOnceWith(false));
        expect(peer.received.join('')).toBe(`{"type":"attach","session":"${session}"}\n`);
        expect(output).toEqual([]);
      } finally { socket?.destroy(); peer.close(); }
    });

    it.each([
      ['no version', undefined],
      ['an older version', REMOTE_PROTOCOL_VERSION - 1],
      ['a newer version', REMOTE_PROTOCOL_VERSION + 1],
      ['this version', REMOTE_PROTOCOL_VERSION],
    ])('shuts down a real parked peer whose record carries %s, while an ordinary attach into a mismatched one stays refused', async (_name, version) => {
      const received = vi.fn();
      const peer = new DetachedPeer(repoDir, randomUUID(), received, vi.fn());
      await peer.start(vi.fn());
      peer.detach();
      peer.emit({ type: 'transcript', blocks: ['held while parked'] });
      const record = JSON.parse(readFileSync(recordPathOf(peer.session), 'utf8'));
      try {
        writeFileSync(recordPathOf(peer.session), JSON.stringify({ pid: record.pid, socket: record.socket, ...(version !== undefined && { version }) }));
        const refusals = version === REMOTE_PROTOCOL_VERSION ? [] : [vi.fn()];
        for (const refused of refusals) {
          expect(relayPeer(repoDir, peer.session, vi.fn(), refused)).toBeUndefined();
          expect(refused).toHaveBeenCalledExactlyOnceWith(false);
        }
        const output: string[] = [];
        const ended = vi.fn();
        relayPeer(repoDir, peer.session, (data) => { output.push(data); }, ended, false, true);
        await vi.waitFor(() => expect(ended).toHaveBeenCalledExactlyOnceWith(false));
        expect(received.mock.calls.map(([data]) => String(data)).join('')).toBe(`${encodeFrame({ type: 'shutdown' })}\n`);
        expect(output).toEqual([ACCEPTED]);
      } finally { peer.dispose(); }
    });

    it('drops what the local side sends while a terminate waits for the peer to answer', async () => {
      const session = randomUUID();
      const peer = await fakePeer(session, '', REMOTE_PROTOCOL_VERSION - 1);
      const { server } = makeServer();
      try {
        server.receive(`${encodeFrame({ type: 'attach', session, restore: true, terminate: true })}\n`);
        await vi.waitFor(() => expect(peer.received.join('')).toContain('\n'));
        server.receive(`${encodeFrame(ACP_OPEN_FRAME)}\n${encodeFrame(SPAWN_FRAME)}\n`);
        server.shutdown(0);
        await peer.disconnected;
        expect(peer.received.join('')).toBe(`{"type":"attach","session":"${session}"}\n`);
      } finally { server.shutdown(0); peer.close(); }
    });

    it('still reports a terminate into a peer whose process is gone as ended', () => {
      const session = randomUUID();
      mkdirSync(path.dirname(recordPathOf(session)), { recursive: true });
      writeFileSync(recordPathOf(session), JSON.stringify({ pid: 2_147_483_647, socket: path.join(tmpDir, 'absent.sock') }));
      const ended = vi.fn();
      try {
        expect(relayPeer(repoDir, session, vi.fn(), ended, false, true)).toBeUndefined();
        expect(ended).toHaveBeenCalledExactlyOnceWith(true);
      } finally { rmSync(recordPathOf(session), { force: true }); }
    });
  });

  it('expires an unattached peer and cleans up its workspace', async () => {
    const { server, frames, exit } = makeServer();
    server.receive(`${encodeFrame({ type: 'provision', label: 'sleep-expiry' })}\n`);
    await waitForWorkspaceReady(frames);
    const ready = frames.find((frame) => frame.type === 'workspace-ready')!;
    const peer = new DetachedPeer(repoDir, randomUUID(), (data) => server.receive(data), () => server.shutdown(0));
    await peer.start(vi.fn());
    vi.useFakeTimers();
    try {
      peer.detach(); vi.advanceTimersByTime(REMOTE_DETACH_TIMEOUT_MS - 1);
      expect(exit).not.toHaveBeenCalled(); expect(existsSync(ready.dir)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(exit).toHaveBeenCalledOnce(); expect(existsSync(ready.dir)).toBe(false);
    } finally { peer.dispose(); vi.useRealTimers(); server.shutdown(0); }
  });

  // The auto-accept-while-detached plan's decisions 16, 18, and 20: a capture-request answers a
  // parked peer directly without attaching it, a gate-event frame queues and replays like any other
  // pending frame, and a busy-transition frame is sent live but never queued while detached.
  describe('capture-request and detection frames', () => {
    it('answers a capture-request directly, without attaching, claiming the socket, or ending the peer\'s ability to be attached afterward', async () => {
      const getCapture = vi.fn((id: string) => (id === 'r1' ? { text: 'screen text', capturedAt: 555 } : undefined));
      const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn(), getCapture);
      await peer.start(vi.fn());
      peer.detach();
      const record = JSON.parse(readFileSync(path.join(repoDir, '.janissary', 'remote', `${peer.session}.json`), 'utf8'));
      const querySocket = createConnection(record.socket);
      const queryOutput: string[] = [];
      querySocket.setEncoding('utf8');
      querySocket.on('data', (data: string) => { queryOutput.push(data); });
      try {
        querySocket.write(`${encodeFrame({ type: 'capture-request', session: peer.session, id: 'r1', request: 'q1' })}\n`);
        await vi.waitFor(() => expect(queryOutput.join('')).toContain('capture-reply'));
        expect(decodeFrame(queryOutput.join('').trim())).toEqual({ type: 'capture-reply', id: 'r1', request: 'q1', text: 'screen text', capturedAt: 555 });
        expect(getCapture).toHaveBeenCalledWith('r1');
        // Closed on its own once answered — not left open the way a real attach's socket would be.
        await vi.waitFor(() => expect(querySocket.destroyed || querySocket.readableEnded).toBe(true));
        // The peer itself was never claimed: a real attach still succeeds afterward.
        const output: string[] = [];
        const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
        try {
          await vi.waitFor(() => expect(output.join('')).toContain('"accepted":true'));
        } finally { socket.destroy(); }
      } finally { querySocket.destroy(); peer.dispose(); }
    });

    it('answers a capture-request with no fields when nothing has been captured for that id', async () => {
      const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn(), () => { /* nothing captured */ });
      await peer.start(vi.fn());
      peer.detach();
      const record = JSON.parse(readFileSync(path.join(repoDir, '.janissary', 'remote', `${peer.session}.json`), 'utf8'));
      const socket = createConnection(record.socket);
      const output: string[] = [];
      socket.setEncoding('utf8');
      socket.on('data', (data: string) => { output.push(data); });
      try {
        socket.write(`${encodeFrame({ type: 'capture-request', session: peer.session, id: 'unknown', request: 'q1' })}\n`);
        await vi.waitFor(() => expect(output.join('')).toContain('capture-reply'));
        expect(decodeFrame(output.join('').trim())).toEqual({ type: 'capture-reply', id: 'unknown', request: 'q1' });
      } finally { socket.destroy(); peer.dispose(); }
    });

    it('refuses a capture-request naming the wrong session, the same as attach does', async () => {
      const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn(), () => ({ text: 'x', capturedAt: 1 }));
      await peer.start(vi.fn());
      peer.detach();
      const record = JSON.parse(readFileSync(path.join(repoDir, '.janissary', 'remote', `${peer.session}.json`), 'utf8'));
      const socket = createConnection(record.socket);
      const output: string[] = [];
      socket.setEncoding('utf8');
      socket.on('data', (data: string) => { output.push(data); });
      try {
        socket.write(`${encodeFrame({ type: 'capture-request', session: randomUUID(), id: 'r1', request: 'q1' })}\n`);
        await vi.waitFor(() => expect(output.join('')).toContain('"accepted":false'));
      } finally { socket.destroy(); peer.dispose(); }
    });

    it('queues a gate-event frame emitted while detached and replays it on attach, like output/exit', async () => {
      const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
      await peer.start(vi.fn());
      peer.detach();
      peer.emit({ type: 'gate-event', id: 'r1', message: 'Auto-approved a permission prompt', capturedAt: 1000, capture: 'gate text' });
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('')).toContain('gate-event'));
        expect(output.join('').trim().split('\n').map((line) => decodeFrame(line))).toEqual([
          { type: 'attach-result', accepted: true },
          { type: 'gate-event', id: 'r1', message: 'Auto-approved a permission prompt', capturedAt: 1000, capture: 'gate text' },
        ]);
      } finally { socket.destroy(); peer.dispose(); }
    });

    it('drops a busy-transition frame emitted while detached rather than queuing it', async () => {
      const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
      await peer.start(vi.fn());
      peer.detach();
      peer.emit({ type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true });
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('')).toContain('attach-result'));
        expect(output.join('')).not.toContain('busy-transition');
      } finally { socket.destroy(); peer.dispose(); }
    });

    it('drops a keep-alive-state frame emitted while detached rather than queuing it', async () => {
      const peer = new DetachedPeer(repoDir, randomUUID(), vi.fn(), vi.fn());
      await peer.start(vi.fn());
      peer.detach();
      peer.emit({ type: 'keep-alive-state', id: 'r1', state: 'ended' });
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('')).toContain('attach-result'));
        expect(output.join('')).not.toContain('keep-alive-state');
      } finally { socket.destroy(); peer.dispose(); }
    });

    it('sends exactly one busy-transition frame on attach, reflecting the current value rather than a replay of every flip', async () => {
      let currentBusy = true;
      const peer = new DetachedPeer(
        repoDir, randomUUID(), vi.fn(), vi.fn(), () => { /* no capture pipeline needed for this test */ },
        () => [{ id: 'r1', busy: currentBusy, unread: false }],
      );
      await peer.start(vi.fn());
      peer.detach();
      // Flips while detached — decision 20 says none of them are individually reported.
      currentBusy = false;
      currentBusy = true;
      currentBusy = false;
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('')).toContain('busy-transition'));
        const frames = output.join('').trim().split('\n').map((line) => decodeFrame(line));
        expect(frames.filter((frame) => 'type' in frame && frame.type === 'busy-transition')).toEqual([
          { type: 'busy-transition', id: 'r1', busy: false, unread: false },
        ]);
      } finally { socket.destroy(); peer.dispose(); }
    });

    it('carries the keepUnread marker on the attach snapshot, still with unread false', async () => {
      const peer = new DetachedPeer(
        repoDir, randomUUID(), vi.fn(), vi.fn(), () => { /* no capture pipeline needed for this test */ },
        () => [{ id: 'r1', busy: true, unread: false, keepUnread: true }],
      );
      await peer.start(vi.fn());
      peer.detach();
      const output: string[] = [];
      const socket = relayPeer(repoDir, peer.session, (data) => { output.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(output.join('')).toContain('busy-transition'));
        const frames = output.join('').trim().split('\n').map((line) => decodeFrame(line));
        expect(frames.filter((frame) => 'type' in frame && frame.type === 'busy-transition')).toEqual([
          { type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true },
        ]);
      } finally { socket.destroy(); peer.dispose(); }
    });

    it('sends one keep-alive-state frame beside each busy snapshot for a process with a setting, on every attach', async () => {
      const peer = new DetachedPeer(
        repoDir, randomUUID(), vi.fn(), vi.fn(), () => { /* no capture pipeline needed for this test */ },
        () => [
          { id: 'r1', busy: true, unread: false, keepUnread: true, keepAliveState: 'active' as const },
          { id: 'r2', busy: false, unread: false },
        ],
      );
      await peer.start(vi.fn());
      peer.detach();
      const expected = [
        { type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true },
        { type: 'keep-alive-state', id: 'r1', state: 'active' },
        { type: 'busy-transition', id: 'r2', busy: false, unread: false },
      ];
      const first: string[] = [];
      const firstSocket = relayPeer(repoDir, peer.session, (data) => { first.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(first.join('')).toContain('keep-alive-state'));
        const frames = first.join('').trim().split('\n').map((line) => decodeFrame(line))
          .filter((frame) => 'type' in frame && (frame.type === 'busy-transition' || frame.type === 'keep-alive-state'));
        expect(frames).toEqual(expected);
      } finally { firstSocket.destroy(); }
      peer.detach();
      const second: string[] = [];
      const secondSocket = relayPeer(repoDir, peer.session, (data) => { second.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(second.join('')).toContain('keep-alive-state'));
        const frames = second.join('').trim().split('\n').map((line) => decodeFrame(line))
          .filter((frame) => 'type' in frame && (frame.type === 'busy-transition' || frame.type === 'keep-alive-state'));
        expect(frames).toEqual(expected);
      } finally { secondSocket.destroy(); peer.dispose(); }
    });

    it('carries a non-false unread value through the attach snapshot, and resends it unchanged on a later attach', async () => {
      const peer = new DetachedPeer(
        repoDir, randomUUID(), vi.fn(), vi.fn(), () => { /* no capture pipeline needed for this test */ },
        () => [{ id: 'r1', busy: false, unread: true }],
      );
      await peer.start(vi.fn());
      peer.detach();
      const first: string[] = [];
      const firstSocket = relayPeer(repoDir, peer.session, (data) => { first.push(data); }, vi.fn())!;
      try {
        await vi.waitFor(() => expect(first.join('')).toContain('busy-transition'));
        const firstFrames = first.join('').trim().split('\n').map((line) => decodeFrame(line));
        expect(firstFrames.filter((frame) => 'type' in frame && frame.type === 'busy-transition')).toEqual([
          { type: 'busy-transition', id: 'r1', busy: false, unread: true },
        ]);
      } finally { firstSocket.destroy(); }
      peer.detach();
      const second: string[] = [];
      const secondSocket = relayPeer(repoDir, peer.session, (data) => { second.push(data); }, vi.fn())!;
      try {
        // The value handed to a fresh attach is not deduped against an earlier attach's identical
        // one — a reattaching client has no prior state of its own to compare against.
        await vi.waitFor(() => expect(second.join('')).toContain('busy-transition'));
        const secondFrames = second.join('').trim().split('\n').map((line) => decodeFrame(line));
        expect(secondFrames.filter((frame) => 'type' in frame && frame.type === 'busy-transition')).toEqual([
          { type: 'busy-transition', id: 'r1', busy: false, unread: true },
        ]);
      } finally { secondSocket.destroy(); peer.dispose(); }
    });
  });
});
