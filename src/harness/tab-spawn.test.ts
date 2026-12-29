import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn as spawnNativePty } from 'node-pty';
import * as config from '../config.js';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import { byLabel, harnessTab } from '../tab/lookup.js';
import { HarnessManager } from './manager.js';
import { TerminalRuntimeManager } from '../terminal-runtime/manager.js';
import { parseRemoteAddress } from '../remote/address.js';
import { PseudoterminalManager } from '../pseudoterminal-manager.js';
import { RemoteProcesses } from '../remote/serve/processes/index.js';
import type { HarnessLaunchOutcome, SpawnTabOptions } from './spawn-options.js';
import { isMemoryStoreId } from '../memory/directory.js';
import { memoryOn } from './tab-spawn.js';
import { mcpArgs } from './mcp-args.js';
import { buildTabView } from '../tab/view/index.js';
import type { BuildTabViewContext } from '../tab/view/index.js';
import { tabIncarnation, tabRuntime } from '../tab/runtime.js';
import { directChildrenOf } from '../tab/hierarchy.js';

const MCP = { url: 'http://127.0.0.1:51234/mcp', token: 'tok-123' };
const REMOTE_MCP = { url: 'http://127.0.0.1:51235/mcp', token: 'remote-fixture-token' };
const terminalRuntimeManagers: TerminalRuntimeManager[] = [];
type RemoteHandlers = { onReady: (dir: string, notice?: string) => void };
type SpawnEnvOptions = {
  name: string; cwd: string; label: string; browser: boolean;
  model?: string; effort?: string;
  mcp?: { url: string; token: string; memory?: string; scope?: string };
  onBrowserGone: (message: string, log?: string) => void;
};

const mocks = vi.hoisted(() => ({
  spawnEnvCalls: [] as SpawnEnvOptions[],
  scopeRegistrations: [] as { label: string; scope: string }[],
}));

vi.mock('node-pty', () => ({ spawn: vi.fn() }));
vi.mock('../pty-reap.js', () => ({ reapProcessGroup: vi.fn() }));
vi.mock('../remote/serve/mcp.js', () => ({
  FarSideMcp: class {
    async launch() { return REMOTE_MCP; }
    revoke() {}
    revokeAll() {}
    dispose() {}
  },
}));
vi.mock('./scratch-dir.js', () => ({
  claudeTmpDir: vi.fn((cwd: string) => `${cwd}/.janissary/temp`),
  harnessEnv: vi.fn((name: string, cwd: string) => (name === 'claude'
    ? { CLAUDE_CODE_TMPDIR: `${cwd}/.janissary/temp`, DISABLE_AUTOUPDATER: '1' }
    : undefined)),
  harnessSpawnEnv: vi.fn((options: SpawnEnvOptions) => {
    mocks.spawnEnvCalls.push(options);
    const base = options.name === 'claude'
      ? { CLAUDE_CODE_TMPDIR: `${options.cwd}/.janissary/temp`, DISABLE_AUTOUPDATER: '1' }
      : undefined;
    const mcp = options.mcp && {
      JANISSARY_TAB: options.label,
      JANISSARY_MCP_URL: options.mcp.url,
      JANISSARY_MCP_TOKEN: options.mcp.scope ?? options.mcp.token,
      ...(options.mcp.memory !== undefined && { JANISSARY_MEMORY: options.mcp.memory }),
    };
    if (!options.browser) return { env: { ...base, ...mcp } };
    return {
      env: {
        ...base,
        JANISSARY_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:50000/tok',
        JANISSARY_PLAYWRIGHT: '/pw/index.js',
        ...mcp,
      },
      handle: { close: vi.fn() },
    };
  }),
}));
vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));
vi.mock('../browser/browser-log.js', () => ({ writeBrowserLog: vi.fn() }));
vi.mock('../launch-name/leftover.js', () => ({
  isWorkspaceRunning: vi.fn(() => false),
  hasLeftoverWorkspace: vi.fn(() => false),
  removeLeftoverWorkspace: vi.fn(),
}));
vi.mock('./recorder.js', () => ({
  HarnessRecorder: vi.fn(function () { return { dispose: vi.fn() }; }),
}));
vi.mock('./transcript/tailer.js', () => ({
  HarnessTranscriptTailer: vi.fn(function () {
    return { dispose: vi.fn(), transcriptFile: vi.fn(), entriesAfter: vi.fn(() => []) };
  }),
}));

function makeManagers(): { managers: Managers; tabs: Tab[] } {
  const tabs = [{ label: 'janus', log: [] } as unknown as Tab];
  const creator = tabs[0];
  const busy = new Set<string>();
  const managers = {
    tab: {
      tabs,
      cur: () => creator,
      allLabels: () => tabs.map((tab) => tab.label),
      cwdOf: () => '/project',
      setCwd: () => {},
      insertTabInGroup: (tab: Tab) => { tabs.push(tab); },
      isBusy: (label: string) => busy.has(label),
      addBusy: vi.fn((label: string) => { busy.add(label); }),
      deleteBusy: vi.fn((label: string) => { busy.delete(label); }),
      markUnread: vi.fn(),
      findIndex: () => tabs.length - 1,
      harnessTab: (label: string) => harnessTab(tabs, label),
      byLabel: (label: string) => byLabel(tabs, label),
      setActiveTab: vi.fn(),
      append: vi.fn(),
      closeTab: vi.fn(),
    },
    pty: { spawn: vi.fn(() => 'pty-1'), spawnDimensions: () => ({ cols: 80, rows: 24 }), input: vi.fn() },
    terminalRuntime: { install: vi.fn() },
    workspace: { create: () => ({ dir: '/workspace/claude' }) },
    openFile: { edit: vi.fn() },
    schedule: { set: vi.fn() },
    sessions: { view: vi.fn(() => []) },
  } as unknown as Managers;
  const terminalRuntime = new TerminalRuntimeManager(managers);
  terminalRuntimeManagers.push(terminalRuntime);
  Object.assign(managers, { terminalRuntime });
  return { managers, tabs };
}

function withMcp(managers: Managers, launch: typeof MCP | undefined): Managers {
  (managers as unknown as {
    mcp: {
      localLaunch: () => typeof MCP | undefined;
      registerScope: (label: string, scope: string) => void;
    };
  }).mcp = {
    localLaunch: () => launch,
    registerScope: (label, scope) => { mocks.scopeRegistrations.push({ label, scope }); },
  };
  return managers;
}

function spawnArgs(managers: Managers): unknown[] {
  return (managers.pty.spawn as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
}

function remoteManagers(managers: Managers): { registerRemotePty: ReturnType<typeof vi.fn>; ready: (cwd: string) => void } {
  const channel = { ptyId: 'ssh-pty-1', attached: true, send: vi.fn() };
  let handlers: RemoteHandlers | undefined;
  const registerRemotePty = vi.fn(() => 'rpty1');
  (managers.pty as unknown as { registerRemotePty: unknown }).registerRemotePty = registerRemotePty;
  (managers as unknown as { remote: unknown }).remote = {
    create: vi.fn((_label: string, _address: unknown, _cwd: string, next: RemoteHandlers) => {
      handlers = next;
      return channel;
    }),
    get: vi.fn(() => channel),
    transcriptSource: vi.fn(() => ({ poll: () => [], resolved: () => false })),
  };
  return { registerRemotePty, ready: (cwd) => handlers!.onReady(cwd) };
}

// The options `startSessionAttach` hands over for a harness it is adopting under a recorded spawn id.
function attachOptions(mcp: boolean, memory?: boolean): SpawnTabOptions {
  const remote = parseRemoteAddress('devbox');
  if ('error' in remote) throw new Error(remote.error);
  return {
    name: 'claude', label: 'claude', cwd: '/srv/ws', workspaceDir: undefined, offline: false,
    group: 1, groupColor: '#111', dotColor: '#222', autoApprove: false, autoResume: false, browser: false,
    remote, mcp, ...(memory !== undefined && { memory }), resumePtyId: 'rpty7',
    resume: { session: '11111111-2222-3333-4444-555555555555', workspaceDir: '/srv/ws', onResult: vi.fn() },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.spawnEnvCalls.length = 0;
  mocks.scopeRegistrations.length = 0;
  vi.clearAllMocks();
});

afterEach(() => {
  for (const manager of terminalRuntimeManagers) manager.dispose();
  terminalRuntimeManagers.length = 0;
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('MCP variables in the effective harness PTY environment', () => {
  const inheritedMcp = {
    JANISSARY_TAB: 'parent-fixture-tab',
    JANISSARY_MCP_URL: 'http://127.0.0.1:51236/mcp',
    JANISSARY_MCP_TOKEN: 'parent-fixture-token',
    JANISSARY_MEMORY: '00000000-0000-4000-8000-000000000000',
  };

  function nativeEnvironment() {
    const env = vi.mocked(spawnNativePty).mock.calls.at(-1)?.[2]?.env;
    if (!env) throw new Error('Expected node-pty to receive an environment');
    return env;
  }

  function expectMcpEnvironment(launch: typeof MCP | undefined, label: string) {
    const env = nativeEnvironment();
    if (!launch) {
      for (const variable of Object.keys(inheritedMcp)) expect(env).not.toHaveProperty(variable);
      return;
    }
    const passed = mocks.spawnEnvCalls.at(-1)?.mcp;
    expect(env).toMatchObject({
      JANISSARY_TAB: label,
      JANISSARY_MCP_URL: passed?.url ?? launch.url,
      JANISSARY_MCP_TOKEN: passed?.scope ?? passed?.token ?? launch.token,
    });
    expect(env.JANISSARY_MEMORY).not.toBe(inheritedMcp.JANISSARY_MEMORY);
  }

  beforeEach(() => {
    for (const [variable, value] of Object.entries(inheritedMcp)) vi.stubEnv(variable, value);
    vi.stubEnv('JANISSARY_TEST_PRESERVED', 'keep-ambient');
    const unconfined = { ...config.getConfig(), sandboxWorkspaces: false };
    vi.spyOn(config, 'getConfig').mockReturnValue(unconfined);
    vi.mocked(spawnNativePty).mockReturnValue({
      pid: 1, onData: vi.fn(), onExit: vi.fn(), write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
    } as unknown as ReturnType<typeof spawnNativePty>);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([false, true])('uses the local launch decision with MCP enabled=%s', (enabled) => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const terminals = new PseudoterminalManager(managers);
    managers.pty = terminals;
    try {
      expect(new HarnessManager(managers).run(`harness claude --no-workspace -b${enabled ? '' : ' --no-mcp'}`)).toBeUndefined();
      expectMcpEnvironment(enabled ? MCP : undefined, 'claude');
      expect(nativeEnvironment()).toMatchObject({
        JANISSARY_TEST_PRESERVED: 'keep-ambient',
        CLAUDE_CODE_TMPDIR: '/project/.janissary/temp',
        DISABLE_AUTOUPDATER: '1',
        JANISSARY_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:50000/tok',
        JANISSARY_PLAYWRIGHT: '/pw/index.js',
      });
    } finally {
      terminals.dispose();
    }
  });

  it.each([false, true])('passes the Codex tab label to the PTY with MCP enabled=%s', (enabled) => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const terminals = new PseudoterminalManager(managers);
    managers.pty = terminals;
    try {
      const label = 'codex-fixture-tab';
      const command = `harness codex --no-workspace --no-browser as ${label}${enabled ? '' : ' --no-mcp'}`;
      expect(new HarnessManager(managers).run(command)).toBeUndefined();
      expectMcpEnvironment(enabled ? MCP : undefined, label);
    } finally {
      terminals.dispose();
    }
  });

  it.each([false, true])('uses the far-side launch decision with MCP enabled=%s', async (enabled) => {
    const processes = new RemoteProcesses(vi.fn(), '/remote/workspace', 'remote-claude');
    try {
      await processes.spawn({
        type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude',
        cols: 80, rows: 24, mcp: enabled,
        env: {
          JANISSARY_TAB: 'forwarded-fixture-tab',
          JANISSARY_MCP_URL: 'http://127.0.0.1:51237/mcp',
          JANISSARY_MCP_TOKEN: 'forwarded-fixture-token',
          JANISSARY_TEST_FORWARDED: 'keep-forwarded',
        },
      });
      expectMcpEnvironment(enabled ? REMOTE_MCP : undefined, 'remote-claude');
      expect(nativeEnvironment()).toMatchObject({
        JANISSARY_TEST_PRESERVED: 'keep-ambient',
        JANISSARY_TEST_FORWARDED: 'keep-forwarded',
        CLAUDE_CODE_TMPDIR: '/remote/workspace/.janissary/temp',
      });
    } finally {
      processes.killAll();
    }
  });

  it('trusts the remote delegated Codex child workspace on the execution host', async () => {
    const workspaceDir = mkdtempSync(path.join(tmpdir(), 'codex-run-'));
    const processes = new RemoteProcesses(vi.fn(), '/remote/caller-workspace', 'remote-caller');
    try {
      await processes.spawn({
        type: 'spawn', id: 'child', program: 'codex', command: 'codex --model gpt-5', mode: 'pty',
        harness: 'codex', cols: 80, rows: 24, mcp: true,
      }, { workspaceDir, child: { runId: 'child', title: 'codex child', caller: 'caller' } });
      const args = vi.mocked(spawnNativePty).mock.lastCall?.[1];
      expect(args).toContain(
        `codex --model gpt-5 -c 'projects={${JSON.stringify(realpathSync(workspaceDir))}={trust_level="trusted"}}'`,
      );
      expect(vi.mocked(spawnNativePty).mock.lastCall?.[2]?.cwd).toBe(workspaceDir);
    } finally {
      processes.killAll();
      rmSync(workspaceDir, { recursive: true, force: true });
    }
  });
});

describe('HarnessTabSpawn MCP environment', () => {
  it('injects the three variables and the command fragment on a local launch', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser')).toBeUndefined();
    const args = spawnArgs(managers);
    expect(args[6]).toMatchObject({
      JANISSARY_TAB: 'claude', JANISSARY_MCP_URL: MCP.url,
      JANISSARY_MCP_TOKEN: mocks.spawnEnvCalls[0]?.mcp?.scope,
    });
    expect(args[2]).toContain('--mcp-config');
    expect(tabs.at(-1)).toMatchObject({ mcp: true });
  });

  it('retains a different memory store id on each fresh local launch and keeps it off the view', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    const harness = new HarnessManager(managers);
    expect(harness.run('harness claude --no-workspace --no-browser as first')).toBeUndefined();
    expect(harness.run('harness claude --no-workspace --no-browser as second')).toBeUndefined();
    const [first, second] = mocks.spawnEnvCalls.map((call) => call.mcp?.memory);
    expect(isMemoryStoreId(first ?? '')).toBe(true);
    expect(isMemoryStoreId(second ?? '')).toBe(true);
    expect(first).not.toBe(second);
    expect(tabs.filter((tab) => tab.label !== 'janus')).toHaveLength(2);
    const context: BuildTabViewContext = {
      busy: false, cwd: '/project', acp: undefined, connections: [], schedule: [], commandQueue: [],
      shorten: (value) => value,
    };
    for (const [index, tab] of tabs.slice(1).entries()) {
      expect(tab.memory).toBe(true);
      expect(tab.memoryStoreId).toBe(index === 0 ? first : second);
      expect(tab.memoryReady).toBe(false);
      const view = buildTabView(tab, context);
      expect(view).not.toHaveProperty('memoryStoreId');
      expect(view).not.toHaveProperty('memoryReady');
    }
    expect(MCP).not.toHaveProperty('memory');
  });

  it('passes the minted id as JANISSARY_MEMORY beside the three MCP variables', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser')).toBeUndefined();
    const memory = mocks.spawnEnvCalls[0].mcp?.memory;
    expect(spawnArgs(managers)[6]).toMatchObject({
      JANISSARY_MCP_URL: MCP.url,
      JANISSARY_MCP_TOKEN: mocks.spawnEnvCalls[0]?.mcp?.scope,
      JANISSARY_MEMORY: memory,
    });
  });

  it('mints one scoped bearer per MCP launch, registers it, and leaves the shared launch unchanged', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const harness = new HarnessManager(managers);
    expect(harness.run('harness claude --no-workspace --no-browser as first')).toBeUndefined();
    expect(harness.run('harness claude --no-workspace --no-browser as second')).toBeUndefined();

    const [first, second] = mocks.spawnEnvCalls.map((call) => call.mcp?.scope);
    expect(first).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(second).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(first).not.toBe(second);
    expect(first).not.toBe(MCP.token);
    expect(second).not.toBe(MCP.token);
    expect(mocks.scopeRegistrations).toEqual([
      { label: 'first', scope: first },
      { label: 'second', scope: second },
    ]);
    expect(MCP).not.toHaveProperty('scope');
  });

  it('registers no scoped bearer when local provisioning fails before the spawn', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { promise, reject } = Promise.withResolvers<void>();
    (managers.workspace as unknown as { create: () => { dir: string; ready: Promise<void> } }).create =
      () => ({ dir: '/workspace/claude', ready: promise });

    expect(new HarnessManager(managers).run('harness claude -w')).toBeUndefined();
    expect(mocks.scopeRegistrations).toEqual([]);

    reject(new Error('no origin remote'));
    await vi.advanceTimersByTimeAsync(0);

    expect(managers.pty.spawn).not.toHaveBeenCalled();
    expect(mocks.scopeRegistrations).toEqual([]);
  });

  it('registers the scoped bearer only when the workspace resolves and the PTY spawns', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { promise, resolve } = Promise.withResolvers<void>();
    (managers.workspace as unknown as { create: () => { dir: string; ready: Promise<void> } }).create =
      () => ({ dir: '/workspace/claude', ready: promise });

    expect(new HarnessManager(managers).run('harness claude -w')).toBeUndefined();
    expect(mocks.scopeRegistrations).toEqual([]);

    resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(managers.pty.spawn).toHaveBeenCalledTimes(1);
    expect(mocks.scopeRegistrations).toEqual([
      { label: 'claude', scope: mocks.spawnEnvCalls[0]?.mcp?.scope },
    ]);
  });

  it('mints no scoped bearer with --no-mcp', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser --no-mcp')).toBeUndefined();

    expect(mocks.spawnEnvCalls[0]?.mcp).toBeUndefined();
    expect(mocks.scopeRegistrations).toEqual([]);
  });

  it('passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser --NO-MEMORY')).toBeUndefined();
    expect(mocks.spawnEnvCalls[0].mcp).toMatchObject({ url: MCP.url, token: MCP.token });
    expect(mocks.spawnEnvCalls[0].mcp).not.toHaveProperty('memory');
    expect(mocks.spawnEnvCalls[0].mcp?.scope).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(spawnArgs(managers)[6]).not.toHaveProperty('JANISSARY_MEMORY');
    expect(tabs.at(-1)).toMatchObject({ mcp: true });
    expect(tabs.at(-1)).not.toHaveProperty('memory');
    expect(tabs.at(-1)).not.toHaveProperty('memoryStoreId');
    expect(tabs.at(-1)).not.toHaveProperty('memoryReady');
  });

  it('passes no MCP variables or fragment with --no-mcp', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser --no-mcp')).toBeUndefined();
    const args = spawnArgs(managers);
    expect(args[6]).toEqual({ CLAUDE_CODE_TMPDIR: '/project/.janissary/temp', DISABLE_AUTOUPDATER: '1' });
    expect(args[2]).not.toContain('--mcp-config');
    expect(tabs.at(-1)).toMatchObject({ mcp: false });
    expect(tabs.at(-1)).not.toHaveProperty('memory');
  });

  it('passes no MCP variables or fragment with --offline', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser --offline')).toBeUndefined();
    const args = spawnArgs(managers);
    expect(args[6]).toEqual({ CLAUDE_CODE_TMPDIR: '/project/.janissary/temp', DISABLE_AUTOUPDATER: '1' });
    expect(args[2]).not.toContain('--mcp-config');
  });

  it('passes no MCP variables or fragment while the local server is down', () => {
    const { managers } = makeManagers();
    withMcp(managers, undefined);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser')).toBeUndefined();
    const args = spawnArgs(managers);
    expect(args[6]).toEqual({ CLAUDE_CODE_TMPDIR: '/project/.janissary/temp', DISABLE_AUTOUPDATER: '1' });
    expect(args[2]).not.toContain('--mcp-config');
  });

  it('builds no local MCP variables for a remote launch', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.spawnEnvCalls).toHaveLength(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ command: expect.stringContaining('--mcp-config'), harness: 'claude' });
  });

  it('mints no memory id, sends the flag, and lights the tab flag for a fresh remote launch', async () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();
    expect(tabs.at(-1)).toMatchObject({ mcp: true, memory: true });
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.spawnEnvCalls).toHaveLength(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: true, memory: true });
    expect(JSON.stringify(args[2])).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it.each([
    ['--no-memory', MCP],
    ['--no-mcp', MCP],
    ['--offline', MCP],
    ['', undefined],
  ])('sends no memory and leaves the tab flag unset for a remote launch with %s', async (flag, launch) => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, launch);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run(`harness claude on devbox --no-browser ${flag}`)).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.spawnEnvCalls).toHaveLength(0);
    expect(tabs.at(-1)).not.toHaveProperty('memory');
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(Object.hasOwn(args[2] as object, 'memory')).toBe(false);
  });

  it('keeps MCP on and sends no memory for a remote launch with --no-memory', async () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser --no-memory')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    expect(tabs.at(-1)).toMatchObject({ mcp: true });
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: true });
  });

  it('creates no store file under the local project for a remote launch', async () => {
    const project = mkdtempSync(path.join(tmpdir(), 'remote-memory-'));
    try {
      const { managers } = makeManagers();
      managers.tab.cwdOf = () => project;
      withMcp(managers, MCP);
      const { ready } = remoteManagers(managers);
      expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();
      ready('/srv/ws');
      await vi.advanceTimersByTimeAsync(0);
      const directory = path.join(project, '.janissary', 'memory');
      const files = existsSync(directory) ? readdirSync(directory) : [];
      expect(files.filter((file) => file.endsWith('.sqlite'))).toEqual([]);
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });

  it('sets the tab memory flag only for an attach recorded with memory, and mints no id', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    remoteManagers(managers);
    const harness = new HarnessManager(managers);
    harness.attachRemote({ ...attachOptions(true, true), label: 'with' });
    harness.attachRemote({ ...attachOptions(true, false), label: 'without' });
    harness.attachRemote({ ...attachOptions(true), label: 'unrecorded' });
    expect(tabs.find((tab) => tab.label === 'with')).toMatchObject({ memory: true });
    expect(tabs.find((tab) => tab.label === 'without')).not.toHaveProperty('memory');
    expect(tabs.find((tab) => tab.label === 'unrecorded')).not.toHaveProperty('memory');
    expect(mocks.spawnEnvCalls).toHaveLength(0);
  });

  it('mints and registers a scoped bearer for a fresh remote MCP launch', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);

    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: true });
    expect((args[2] as { mcpScope: string }).mcpScope).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(mocks.scopeRegistrations).toEqual([
      { label: 'claude', scope: (args[2] as { mcpScope: string }).mcpScope },
    ]);
  });

  it('reuses a recorded scoped bearer on an adopt and mints none', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    new HarnessManager(managers).attachRemote({ ...attachOptions(true), mcpScope: 'recorded-scope' });
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);

    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: true, mcpScope: 'recorded-scope' });
    expect(mocks.scopeRegistrations).toEqual([{ label: 'claude', scope: 'recorded-scope' }]);
  });

  it('mints no scoped bearer for an adopt with no recorded value', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    new HarnessManager(managers).attachRemote(attachOptions(true));
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);

    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: true });
    expect(args[2]).not.toHaveProperty('mcpScope');
    expect(mocks.scopeRegistrations).toEqual([]);
  });

  it('forwards mcp false for a remote launch while the local server is down', async () => {
    const { managers } = makeManagers();
    withMcp(managers, undefined);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: false });
  });

  it('forwards mcp false for a remote launch with --offline', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser --offline')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: false });
  });

  it('keeps the MCP flag off for an attach recorded without MCP while the local server runs', async () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    new HarnessManager(managers).attachRemote(attachOptions(false));
    expect(tabs.at(-1)).toMatchObject({ label: 'claude', mcp: false });
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: false });
    expect(args[3]).toBe('rpty7');
  });

  it('shows the MCP flag for an attach recorded with MCP while the local server is down', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, undefined);
    remoteManagers(managers);
    new HarnessManager(managers).attachRemote(attachOptions(true));
    expect(tabs.at(-1)).toMatchObject({ label: 'claude', mcp: true });
  });

  it('forwards mcp true for a remote launch when the local MCP server is up', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ mcp: true });
  });
});

describe('HarnessTabSpawn harness identity', () => {
  function withKnownModels(managers: Managers): void {
    Object.assign(managers, { models: { isKnownModel: () => true } });
  }

  it('passes a local launch\'s model and effort to the spawn environment', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    withKnownModels(managers);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser --model claude-opus-5-5 --effort high')).toBeUndefined();
    expect(mocks.spawnEnvCalls[0]).toMatchObject({ name: 'claude', model: 'claude-opus-5-5', effort: 'high' });
  });

  it('passes no model or effort to the spawn environment for a launch that names neither', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    withKnownModels(managers);
    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser')).toBeUndefined();
    expect(mocks.spawnEnvCalls[0]?.model).toBeUndefined();
    expect(mocks.spawnEnvCalls[0]?.effort).toBeUndefined();
  });

  it('passes a remote launch\'s model and effort to the remote PTY', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    withKnownModels(managers);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser --model claude-opus-5-5 --effort high')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(args[2]).toMatchObject({ harness: 'claude', model: 'claude-opus-5-5', effort: 'high' });
  });

  it('sends a remote PTY no model or effort for a launch that names neither', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    withKnownModels(managers);
    const { registerRemotePty, ready } = remoteManagers(managers);
    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(Object.hasOwn(args[2] as object, 'model')).toBe(false);
    expect(Object.hasOwn(args[2] as object, 'effort')).toBe(false);
  });
});

describe('keep-alive view state at tab creation', () => {
  it('carries a launched keep-alive setting onto the harness view at waiting', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);

    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser --keep-alive 5 --keep-alive-limit 20')).toBeUndefined();

    expect(tabs.at(-1)!.harness?.keepAlive).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
  });

  it('installs a runtime carrying a waiting keep-alive module for a spawn with a setting', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);

    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser --keep-alive 5')).toBeUndefined();

    const keepAlive = managers.terminalRuntime.get('pty-1')?.keepAlive;
    expect(keepAlive).toBeDefined();
    expect(keepAlive?.state()).toBe('waiting');
    expect(keepAlive?.isKeepAliveTurn()).toBe(false);
  });

  it('installs a runtime with no keep-alive module for a spawn without a setting', () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);

    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser')).toBeUndefined();

    expect(managers.terminalRuntime.get('pty-1')?.keepAlive).toBeUndefined();
  });

  it('leaves no keepAlive property on a harness view launched without the setting', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);

    expect(new HarnessManager(managers).run('harness claude --no-workspace --no-browser')).toBeUndefined();

    const harness = tabs.at(-1)!.harness;
    expect(harness && 'keepAlive' in harness).toBe(false);
  });

  it('carries the setting at waiting for a remote launch through the same open', async () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);

    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser --keep-alive 5 --keep-alive-limit 20')).toBeUndefined();

    expect(tabs.at(-1)!.harness?.keepAlive).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });

    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect((args[2] as { keepAlive: unknown }).keepAlive).toEqual({ minutes: 5, limitMinutes: 20 });
  });

  it('sends a bare keep-alive setting on a remote launch\'s registration options', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);

    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser --keep-alive 5')).toBeUndefined();

    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    const keepAlive = (args[2] as { keepAlive: { minutes: number; limitMinutes?: number } }).keepAlive;
    expect(keepAlive).toEqual({ minutes: 5 });
    expect(Object.hasOwn(keepAlive, 'limitMinutes')).toBe(false);
  });

  it('sends no keep-alive field on a remote launch\'s registration options when none is given', async () => {
    const { managers } = makeManagers();
    withMcp(managers, MCP);
    const { registerRemotePty, ready } = remoteManagers(managers);

    expect(new HarnessManager(managers).run('harness claude on devbox --no-browser')).toBeUndefined();

    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    const args = (registerRemotePty as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    expect(Object.hasOwn(args[2] as object, 'keepAlive')).toBe(false);
  });

  it('carries the setting at waiting for a role attempt under its returned label', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);

    const result = new HarnessManager(managers).openRoleAttempt({
      name: 'claude', workspace: true, offline: false, autoApprove: true, autoResume: true,
      browser: true, mcp: true, memory: true, keepAlive: { minutes: 5, limitMinutes: 20 },
    });

    expect(result).toEqual({ label: 'claude' });
    expect(tabs.find((tab) => tab.label === 'claude')?.harness?.keepAlive)
      .toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
  });

  it('keeps its own copy of an attachRemote setting when the caller mutates theirs', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    remoteManagers(managers);
    const setting = { minutes: 5, limitMinutes: 20 };

    new HarnessManager(managers).attachRemote({ ...attachOptions(true), keepAlive: setting });
    setting.minutes = 99;
    setting.limitMinutes = 100;

    const stored = tabs.at(-1)!.harness?.keepAlive;
    expect(stored).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
    expect(stored?.setting).not.toBe(setting);
  });
});

describe('memoryOn', () => {
  it.each([
    [true, undefined, true],
    [true, true, true],
    [true, false, false],
    [false, undefined, false],
    [false, true, false],
  ])('with mcp %s and memory %s is %s', (mcp, memory, expected) => {
    expect(memoryOn(mcp, memory)).toBe(expected);
  });
});

describe('HarnessTabSpawn background launch', () => {
  const SUPPLIED_MEMORY_ID = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
  const RUN_ID = '3f104f01-327c-4a5b-82dd-0123456789ab';
  const viewContext: BuildTabViewContext = {
    busy: false, cwd: '/project', acp: undefined, connections: [], schedule: [], commandQueue: [],
    shorten: (value) => value,
  };

  function backgroundManagers(): { managers: Managers; tabs: Tab[] } {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    return { managers, tabs };
  }

  function openBackground(
    managers: Managers,
    options: Pick<SpawnTabOptions, 'memoryId' | 'model' | 'effort' | 'keepAlive'> & { name?: string; callerLabel?: string; incarnation?: string } = {},
  ): void {
    const { callerLabel, incarnation, ...launchOptions } = options;
    const error = new HarnessManager(managers).openDelegated(
      {
        name: 'claude', workspace: true, offline: false, autoApprove: true, autoResume: true,
        browser: true, mcp: true, memory: true,
        ...launchOptions,
      },
      {
        runId: RUN_ID, invocationId: RUN_ID,
        caller: {
          label: callerLabel ?? 'janus', cwd: '/project', context: [],
          ...(incarnation !== undefined && { incarnation }),
        },
        signal: new AbortController().signal,
      },
      { report: () => {} },
    );
    expect(error).toBeUndefined();
  }

  it('skips the Codex update check and preserves the delegated launch arguments', () => {
    const { managers } = backgroundManagers();
    openBackground(managers, { name: 'codex', model: 'gpt-5', effort: 'high' });

    const command = spawnArgs(managers)[2];
    expect(command).toContain('-c check_for_update_on_startup=false');
    expect(command).toContain("--model 'gpt-5'");
    expect(command).toContain("-c 'model_reasoning_effort=high'");
    expect(command).toContain(mcpArgs('codex'));
  });

  it('carries a delegated launch\'s model and effort onto the child tab payload', () => {
    const { managers, tabs } = backgroundManagers();
    openBackground(managers, { model: 'claude-opus-5-5', effort: 'high' });

    expect(tabs.at(-1)!.harness).toMatchObject({ model: 'claude-opus-5-5', effort: 'high' });
  });

  it('carries a delegated launch\'s keep-alive setting onto the child tab at waiting', () => {
    const { managers, tabs } = backgroundManagers();
    openBackground(managers, { keepAlive: { minutes: 7 } });

    expect(tabs.at(-1)!.harness?.keepAlive).toEqual({ setting: { minutes: 7 }, state: 'waiting' });
    expect(tabs.at(-1)!.harness?.keepAlive?.setting).not.toHaveProperty('limitMinutes');
  });

  it('creates the session before spawning a delegated OpenCode child that names a model', async () => {
    vi.useRealTimers();
    const binDir = mkdtempSync(path.join(tmpdir(), 'fake-opencode-create-'));
    const fake = path.join(binDir, 'opencode');
    writeFileSync(fake, '#!/bin/sh\nprintf \'%s\\n\' \'{"data":{"id":"ses-created-1"}}\'\n');
    chmodSync(fake, 0o755);
    vi.stubEnv('PATH', `${binDir}:${process.env.PATH ?? ''}`);
    const wsDir = mkdtempSync(path.join(tmpdir(), 'delegated-opencode-'));
    try {
      const { managers } = backgroundManagers();
      (managers.workspace as unknown as { create: () => { dir: string; ready: Promise<void> } }).create =
        () => ({ dir: wsDir, ready: Promise.resolve() });
      const reports: HarnessLaunchOutcome[] = [];
      const error = new HarnessManager(managers).openDelegated(
        {
          name: 'opencode', workspace: true, offline: false, autoApprove: true, autoResume: true,
          browser: true, mcp: true, memory: true, model: 'opencode/big-pickle', effort: 'high',
        },
        {
          runId: RUN_ID, invocationId: RUN_ID,
          caller: { label: 'janus', cwd: '/project', context: [] },
          signal: new AbortController().signal,
        },
        { report: (outcome) => { reports.push(outcome); } },
      );
      expect(error).toBeUndefined();
      await vi.waitFor(() => {
        expect(reports).toContainEqual(expect.objectContaining({ type: 'started', sessionId: 'ses-created-1' }));
      });
      expect(spawnArgs(managers)[2]).toContain("-s 'ses-created-1'");
    } finally {
      vi.unstubAllEnvs();
      rmSync(binDir, { recursive: true, force: true });
      rmSync(wsDir, { recursive: true, force: true });
    }
  });

  it('keeps the Codex update setting for an interactive launch with MCP enabled', () => {
    const { managers } = backgroundManagers();
    expect(new HarnessManager(managers).run('harness codex --no-workspace --no-browser')).toBeUndefined();

    const command = spawnArgs(managers)[2];
    expect(command).toContain(mcpArgs('codex'));
    expect(command).not.toContain('check_for_update_on_startup');
  });

  it('reports the tab and PTY without focusing it, keeping every delegated flag on', () => {
    const { managers, tabs } = makeManagers();
    withMcp(managers, MCP);
    (managers.workspace as unknown as { create: (label: string) => { dir: string } }).create =
      (label: string) => ({ dir: `/workspace/${label}` });
    const reports: HarnessLaunchOutcome[] = [];
    const error = new HarnessManager(managers).openDelegated(
      {
        name: 'claude', workspace: true, offline: false, autoApprove: true, autoResume: true,
        browser: true, mcp: true, memory: true,
      },
      {
        runId: RUN_ID, invocationId: RUN_ID,
        caller: { label: 'janus', cwd: '/project', context: [] },
        signal: new AbortController().signal,
      },
      { report: (outcome) => { reports.push(outcome); } },
    );

    expect(error).toBeUndefined();
    expect(managers.tab.setActiveTab).not.toHaveBeenCalled();
    expect(reports).toEqual([
      { type: 'tab', label: '0123456789ab' },
      { type: 'started', label: '0123456789ab', ptyId: 'pty-1' },
    ]);
    expect(tabs.at(-1)).toMatchObject({
      browser: true, mcp: true, memory: true, autoApprove: true, autoResume: true,
      workspaceDir: '/workspace/0123456789ab',
    });
    expect((spawnArgs(managers)[6] as Record<string, string>).JANISSARY_TAB).toBe(tabs.at(-1)?.label);
  });

  it('passes a delegated launch the supplied memory id and keeps it on the tab, off the view', () => {
    const { managers, tabs } = backgroundManagers();
    openBackground(managers, { memoryId: SUPPLIED_MEMORY_ID });

    expect(mocks.spawnEnvCalls.at(-1)?.mcp?.memory).toBe(SUPPLIED_MEMORY_ID);
    expect((spawnArgs(managers)[6] as Record<string, string>).JANISSARY_MEMORY).toBe(SUPPLIED_MEMORY_ID);
    const tab = tabs.at(-1)!;
    expect(tab).toMatchObject({ memory: true, memoryStoreId: SUPPLIED_MEMORY_ID, memoryReady: false });
    const view = buildTabView(tab, viewContext);
    expect(view).not.toHaveProperty('memoryStoreId');
    expect(view).not.toHaveProperty('memoryReady');
  });

  it('starts a delegated child ready when it shares an already-ready store id', () => {
    const { managers, tabs } = backgroundManagers();
    tabs[0].memoryStoreId = SUPPLIED_MEMORY_ID;
    tabs[0].memoryReady = true;

    openBackground(managers, { memoryId: SUPPLIED_MEMORY_ID });

    expect(tabs.at(-1)).toMatchObject({ memoryStoreId: SUPPLIED_MEMORY_ID, memoryReady: true });
  });

  it('starts a delegated child not ready when its store id matches no ready tab', () => {
    const { managers, tabs } = backgroundManagers();
    tabs[0].memoryStoreId = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a48';
    tabs[0].memoryReady = true;

    openBackground(managers, { memoryId: SUPPLIED_MEMORY_ID });

    expect(tabs.at(-1)).toMatchObject({ memoryStoreId: SUPPLIED_MEMORY_ID, memoryReady: false });
  });

  it('mints a distinct fresh memory id for each delegated launch that supplies none', () => {
    const { managers, tabs } = backgroundManagers();
    openBackground(managers);
    openBackground(managers);

    const ids = mocks.spawnEnvCalls.map((call) => call.mcp?.memory);
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(isMemoryStoreId(id ?? '')).toBe(true);
    expect(ids[0]).not.toBe(ids[1]);
    expect(tabs.slice(1).map((tab) => tab.memoryStoreId)).toEqual(ids);
  });

  it('carries the three MCP variables together with the delegated memory id', () => {
    const { managers } = backgroundManagers();
    openBackground(managers);

    const passed = mocks.spawnEnvCalls.at(-1)?.mcp;
    expect(passed?.memory).toBeDefined();
    expect(spawnArgs(managers)[6]).toMatchObject({
      JANISSARY_TAB: '0123456789ab',
      JANISSARY_MCP_URL: MCP.url,
      JANISSARY_MCP_TOKEN: passed?.scope,
      JANISSARY_MEMORY: passed?.memory,
    });
  });

  it('nests a delegated child under its live caller once it has started', () => {
    const { managers, tabs } = backgroundManagers();
    const caller = tabs[0]!;
    openBackground(managers, { incarnation: tabIncarnation(caller) });

    const child = tabs.at(-1)!;
    expect(child.parentIncarnation).toBe(tabIncarnation(caller));
    expect(child.harness).toMatchObject({ status: 'running' });
    expect(buildTabView(child, viewContext).parentIdentity)
      .toBe(buildTabView(caller, viewContext).tabIdentity);
  });

  it('publishes a delegated child in its caller pane and group without focusing it', () => {
    const { managers, tabs } = backgroundManagers();
    const caller = tabs[0]!;
    caller.pane = 'right';
    caller.group = 3;
    tabRuntime(caller).incarnation = 'caller-incarnation';
    openBackground(managers, { incarnation: 'caller-incarnation' });

    const child = tabs.at(-1)!;
    expect(child).toMatchObject({
      pane: 'right', group: 3, parentIncarnation: tabIncarnation(caller),
    });
    expect(child.harness).toMatchObject({ status: 'running' });
    expect(managers.tab.setActiveTab).not.toHaveBeenCalled();
  });

  it('nests a grandchild under the child that launched it', () => {
    const { managers, tabs } = backgroundManagers();
    const caller = tabs[0]!;
    openBackground(managers, { incarnation: tabIncarnation(caller) });
    const child = tabs.at(-1)!;
    openBackground(managers, { callerLabel: child.label, incarnation: tabIncarnation(child) });

    const grandchild = tabs.at(-1)!;
    expect(child.parentIncarnation).toBe(tabIncarnation(caller));
    expect(grandchild.parentIncarnation).toBe(tabIncarnation(child));
  });

  it('appends a child created after a prior reorder to its parent siblings', () => {
    const { managers, tabs } = backgroundManagers();
    const caller = tabs[0]!;
    openBackground(managers, { incarnation: tabIncarnation(caller) });
    const first = tabs.at(-1)!;
    tabs.splice(0, 2, first, caller);
    openBackground(managers, { incarnation: tabIncarnation(caller) });

    const second = tabs.at(-1)!;
    expect(directChildrenOf(tabs, caller).map((child) => child.label)).toEqual([first.label, second.label]);
  });

  it('opens a delegated child as a root when the caller carries no incarnation', () => {
    const { managers, tabs } = backgroundManagers();
    openBackground(managers);

    expect(tabs.at(-1)?.parentIncarnation).toBeUndefined();
  });

  it('opens a delegated child as a root for a same-label replacement caller', () => {
    const { managers, tabs } = backgroundManagers();
    openBackground(managers, { incarnation: 'stale-incarnation' });

    const child = tabs.at(-1)!;
    expect(child.label).not.toBe('janus');
    expect(child.parentIncarnation).toBeUndefined();
  });

  it('opens a delegated child as a root when the caller is closing', () => {
    const { managers, tabs } = backgroundManagers();
    const caller = tabs[0]!;
    tabRuntime(caller).closing = true;
    openBackground(managers, { incarnation: tabIncarnation(caller) });

    expect(tabs.at(-1)?.parentIncarnation).toBeUndefined();
  });

  it('opens no tab when the delegated caller is gone', () => {
    const { managers, tabs } = backgroundManagers();
    openBackground(managers, { callerLabel: 'gone', incarnation: 'gone-incarnation' });

    expect(tabs).toHaveLength(1);
  });

  it('does not nest a child from an ordinary typed launch', () => {
    const { managers, tabs } = backgroundManagers();
    const caller = tabs[0]!;
    const error = new HarnessManager(managers).run('harness claude --no-workspace --no-browser', {
      runId: RUN_ID, invocationId: RUN_ID,
      caller: { label: 'janus', incarnation: tabIncarnation(caller), cwd: '/project', context: [] },
      signal: new AbortController().signal,
    });

    expect(error).toBeUndefined();
    expect(tabs.at(-1)?.parentIncarnation).toBeUndefined();
  });
});
