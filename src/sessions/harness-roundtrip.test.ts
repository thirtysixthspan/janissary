import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../bus.js';
import { wireControllerEvents } from '../controller/events.js';
import { HarnessManager } from '../harness/manager.js';
import { TerminalRuntimeManager } from '../terminal-runtime/manager.js';
import { MANAGER_TAB_RELEASE, type Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import { PseudoterminalManager } from '../pseudoterminal-manager.js';
import { spawnPty, type PtyHandlers } from '../pty.js';
import { Questions } from '../questions.js';
import { RemoteManager } from '../remote/manager.js';
import { REMOTE_SHUTDOWN_DRAIN_MS } from '../remote/shutdown-drain.js';
import { decodeFrame, encodeFrame, encodeHandshake } from '../remote/protocol.js';
import type { ClientFrame, ServerFrame } from '../remote/protocol-frames.js';
import { RemoteProcesses } from '../remote/serve/processes/index.js';
import { TabManager } from '../tab/manager.js';
import { PROVISION_FAILURE_CLOSE_DELAY_MS } from '../workspace/provision-wire.js';
import { SessionsManager } from './manager.js';
import type { RemoteSessionRecord } from './store.js';
import { seedRootTab, seedTestTab } from '../tab/root-tab-test-fixture.js';

const saved = vi.hoisted(() => ({ records: [] as RemoteSessionRecord[] }));
vi.mock(import('./store.js'), async (importOriginal) => ({
  ...await importOriginal(),
  loadRemoteSessions: () => structuredClone(saved.records),
  saveRemoteSessions: (records: RemoteSessionRecord[]) => { saved.records = structuredClone(records); },
}));
vi.mock('../pty.js', () => ({ spawnPty: vi.fn() }));
vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));
const built = vi.hoisted(() => ({
  runtimes: [] as { dispose: ReturnType<typeof vi.fn> }[],
  farSides: [] as { restoreScope: ReturnType<typeof vi.fn> }[],
}));
vi.mock('../harness/observers.js', () => ({
  harnessRuntime: () => {
    const runtime = { dispose: vi.fn() };
    built.runtimes.push(runtime);
    return runtime;
  },
}));
vi.mock('../harness/scratch-dir.js', () => ({ harnessSpawnEnv: () => ({}) }));
vi.mock('../file/navigator/remote/file-cache.js', () => ({ clearRemoteFileCacheForWorkspace: vi.fn() }));
vi.mock('../remote/serve/mcp.js', () => ({
  FarSideMcp: class {
    launch = vi.fn().mockResolvedValue({ url: 'http://127.0.0.1:51234/mcp', token: 'far-test-token' });
    revoke = vi.fn();
    revokeAll = vi.fn();
    restoreScope = vi.fn();
    dispose = vi.fn();
    constructor() { built.farSides.push(this); }
  },
}));

const SESSION = '11111111-2222-3333-4444-555555555555';
const WORKSPACE = '/remote-only/project/.janissary/workspace/claude';
type Transport = { id: string; handlers: PtyHandlers; connected: boolean };
let managers: Managers;

function harness() {
  const transports: Transport[] = [];
  const frames: ClientFrame[] = [];
  const remoteKills = vi.fn();
  const remoteSpawns = vi.fn();
  let attachReplay: ServerFrame | undefined;
  const emit = (frame: ServerFrame) => {
    const transport = transports.at(-1);
    if (transport?.connected) transport.handlers.onData(transport.id, `${encodeFrame(frame)}\n`);
  };
  const processes = new RemoteProcesses(emit, WORKSPACE, 'claude');
  vi.mocked(spawnPty).mockImplementation((program, _command, cwd, handlers) => {
    if (program !== 'ssh') {
      remoteSpawns();
      return {
        id: 'remote-harness', program, write: vi.fn(), resize: vi.fn(),
        kill: () => { remoteKills(); handlers.onExit('remote-harness', 0); },
      };
    }
    expect(cwd).toBe(process.cwd());
    const transport: Transport = { id: `ssh-${transports.length}`, handlers, connected: true };
    transports.push(transport);
    setTimeout(() => {
      handlers.onData(transport.id, `${encodeHandshake(SESSION)}\n`);
    }, 0);
    return {
      id: transport.id, program, resize: vi.fn(),
      kill: () => {
        transport.connected = false;
        setTimeout(() => { handlers.onExit(transport.id, 0); }, 0);
      },
      write: (data: string) => {
        if (!transport.connected) return;
        const frame = decodeFrame(data.trim());
        if (!('type' in frame)) throw new Error(frame.error);
        frames.push(frame as ClientFrame);
        switch (frame.type) {
          case 'provision': { setTimeout(() => { emit({ type: 'workspace-ready', dir: WORKSPACE }); }, 0); break; }
          case 'attach': {
            setTimeout(() => {
              emit({ type: 'attach-result', accepted: true });
              const replay = attachReplay;
              attachReplay = undefined;
              if (replay) emit(replay);
            }, 0);
            break;
          }
          case 'session-state': { setTimeout(() => { emit({ type: 'session-state-result', processes: processes.states() }); }, 0); break; }
          case 'spawn': { processes.spawn(frame); break; }
          case 'kill': { processes.kill(frame.id); break; }
          case 'shutdown': { processes.killAll(); break; }
        }
      },
    };
  });
  managers = Object.fromEntries(MANAGER_TAB_RELEASE.map((key) => [key, { closeTab: vi.fn() }])) as unknown as Managers;
  managers.mcp = { closeTab: vi.fn(), registerScope: vi.fn(), localLaunch: vi.fn() } as unknown as Managers['mcp'];
  managers.models = { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) } as unknown as Managers['models'];
  managers.database.closeAll = vi.fn();
  managers.schedule.get = vi.fn(() => []);
  managers.tab = new TabManager(managers, process.cwd());
  seedRootTab(managers.tab);
  managers.pty = new PseudoterminalManager(managers);
  managers.remote = new RemoteManager(managers);
  managers.terminalRuntime = new TerminalRuntimeManager(managers);
  managers.harness = new HarnessManager(managers);
  managers.sessions = new SessionsManager(managers);
  managers.questions = new Questions();
  wireControllerEvents(managers, { emitState: vi.fn(), sendPty: vi.fn(), sendPtyExit: vi.fn() });
  return {
    transports, frames, processes, remoteKills, remoteSpawns, emit,
    replayOnAttach: (frame: ServerFrame) => { attachReplay = frame; },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  saved.records = [];
  built.runtimes = [];
  built.farSides = [];
});

afterEach(() => {
  messageBus.clear();
  managers.sessions.dispose();
  managers.terminalRuntime.dispose();
  managers.harness.dispose();
  managers.remote.dispose();
  managers.pty.dispose();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function launch(mcp = false, command = 'harness claude on devbox') {
  const fixture = harness();
  if (mcp) {
    managers.mcp = {
      closeTab: vi.fn(),
      registerScope: vi.fn(),
      localLaunch: () => ({ url: 'http://127.0.0.1:51235/mcp', token: 'local-test-token' }),
    } as unknown as Managers['mcp'];
  }
  expect(managers.harness.run(command)).toBeUndefined();
  await vi.advanceTimersByTimeAsync(10);
  expect(managers.tab.harnessTab('claude')?.harness.status).toBe('running');
  expect(managers.sessions.view()).toMatchObject([{ state: 'active', kind: 'harness' }]);
  return fixture;
}

describe('harness sessions round trip', () => {
  it('keeps a joined tab connected until its final release', async () => {
    const h = await launch();
    const creator = managers.tab.byLabel('claude')!;
    expect(managers.remote.attach('joined', 'claude')).toBe(true);
    const joined = seedTestTab(managers.tab, 'joined');
    joined.remote = creator.remote;
    managers.tab.setCwd(joined.label, WORKSPACE);
    h.frames.length = 0;
    managers.tab.closeTab(managers.tab.findIndex('claude'));
    await vi.advanceTimersByTimeAsync(10);
    expect(h.transports[0].connected).toBe(true);
    expect(managers.remote.get('joined')?.attached).toBe(true);
    expect(h.frames).not.toContainEqual({ type: 'shutdown' });
    managers.tab.closeTab(managers.tab.findIndex('joined'));
    await vi.advanceTimersByTimeAsync(REMOTE_SHUTDOWN_DRAIN_MS);
    expect(h.frames).toContainEqual({ type: 'shutdown' });
    expect(h.transports[0].connected).toBe(false);
  });

  it('retains the harness process, row, and record after local tab cleanup', async () => {
    const h = await launch();
    h.frames.length = 0;
    expect(managers.sessions.detach('claude')).toBe(true);
    await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
    expect(managers.tab.byLabel('claude')).toBeUndefined();
    expect(managers.sessions.view()).toMatchObject([{ state: 'detached', kind: 'harness', session: SESSION }]);
    expect(saved.records).toHaveLength(1);
    expect(h.processes.states()).toHaveLength(1);
    expect(h.remoteKills).not.toHaveBeenCalled();
    expect(h.frames).toEqual([]);
    expect(built.runtimes).toHaveLength(1);
    expect(built.runtimes[0].dispose).toHaveBeenCalledOnce();
  });

  it('restores the same harness through two cycles without closing the tab or losing its row', async () => {
    const h = await launch();
    const originalProcess = h.processes.states()[0];
    for (let cycle = 0; cycle < 2; cycle++) {
      expect(managers.sessions.detach('claude')).toBe(true);
      expect(managers.sessions.attach(SESSION)).toBe(true);
      await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
      expect(managers.tab.harnessTab('claude')?.harness).toMatchObject({ status: 'running', ptyId: originalProcess.id });
      expect(managers.tab.cwdOf('claude')).toBe(WORKSPACE);
      expect(managers.sessions.view()).toMatchObject([{ state: 'active', kind: 'harness', session: SESSION }]);
      expect(saved.records).toHaveLength(1);
      expect(h.processes.states()).toEqual([originalProcess]);
    }
    expect(h.remoteSpawns).toHaveBeenCalledOnce();
    expect(h.remoteKills).not.toHaveBeenCalled();
    expect(built.runtimes).toHaveLength(3);
    expect(built.runtimes[0].dispose).toHaveBeenCalledOnce();
    expect(built.runtimes[1].dispose).toHaveBeenCalledOnce();
    expect(built.runtimes[2].dispose).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalledWith(expect.anything(), 'remote-session-terminated', expect.anything(), expect.anything());
  });

  // Launched while the local server was down, so the far harness has no MCP config. A server that
  // comes up before the attach must not make the rebuilt tab, or the record written after it, claim one.
  it('keeps a harness launched without MCP flagged off through an attach once the local server runs', async () => {
    const h = await launch();
    expect(managers.tab.byLabel('claude')?.mcp).toBe(false);
    managers.mcp = {
      closeTab: vi.fn(),
      registerScope: vi.fn(),
      localLaunch: () => ({ url: 'http://127.0.0.1:51234/mcp', token: 'tok-123' }),
    } as unknown as Managers['mcp'];
    for (let cycle = 0; cycle < 2; cycle++) {
      expect(managers.sessions.detach('claude')).toBe(true);
      expect(saved.records[0]?.processes[0]).toMatchObject({ kind: 'harness', mcp: false });
      expect(managers.sessions.attach(SESSION)).toBe(true);
      await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
      expect(managers.tab.harnessTab('claude')?.harness.status).toBe('running');
      expect(managers.tab.byLabel('claude')?.mcp).toBe(false);
    }
    expect(h.processes.states()[0]).toMatchObject({ mcp: false });
    expect(h.remoteSpawns).toHaveBeenCalledOnce();
  });

  it('keeps a harness launched with memory flagged through two detach and attach cycles', async () => {
    const h = await launch(true);
    expect(managers.tab.byLabel('claude')?.memory).toBe(true);
    expect(h.processes.states()[0]).toMatchObject({ memory: true });
    for (let cycle = 0; cycle < 2; cycle++) {
      expect(managers.sessions.detach('claude')).toBe(true);
      expect(saved.records[0]?.processes[0]).toMatchObject({ kind: 'harness', mcp: true, memory: true });
      expect(managers.sessions.attach(SESSION)).toBe(true);
      await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
      expect(managers.tab.harnessTab('claude')?.harness.status).toBe('running');
      expect(managers.tab.byLabel('claude')?.memory).toBe(true);
    }
    expect(h.remoteSpawns).toHaveBeenCalledOnce();
  });

  it('keeps a harness launched with a keep-alive setting through two detach and attach cycles', async () => {
    const h = await launch(false, 'harness claude on devbox --keep-alive 5 --keep-alive-limit 20');
    expect(managers.tab.harnessTab('claude')?.harness.keepAlive)
      .toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
    expect(h.processes.states()[0]).toMatchObject({ keepAlive: { minutes: 5, limitMinutes: 20 } });
    for (let cycle = 0; cycle < 2; cycle++) {
      expect(managers.sessions.detach('claude')).toBe(true);
      expect(saved.records[0]?.processes[0]).toMatchObject({ kind: 'harness', keepAlive: { minutes: 5, limitMinutes: 20 } });
      expect(managers.sessions.attach(SESSION)).toBe(true);
      await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
      expect(managers.tab.harnessTab('claude')?.harness.status).toBe('running');
      expect(managers.tab.harnessTab('claude')?.harness.keepAlive)
        .toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
    }
    expect(h.remoteSpawns).toHaveBeenCalledOnce();
  });

  it('restores the recorded scoped bearer when an MCP harness is reattached', async () => {
    await launch(true);
    const scope = saved.records[0]?.processes[0]?.mcpScope;
    expect(scope).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(managers.mcp.registerScope).toHaveBeenCalledWith('claude', scope);

    expect(managers.sessions.detach('claude')).toBe(true);
    await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
    expect(saved.records[0]?.processes[0]).toMatchObject({ mcp: true, mcpScope: scope });

    expect(managers.sessions.attach(SESSION)).toBe(true);
    await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
    expect(managers.tab.harnessTab('claude')?.harness.status).toBe('running');
    expect(managers.mcp.registerScope).toHaveBeenCalledWith('claude', scope);
    expect(built.farSides.at(-1)?.restoreScope).toHaveBeenCalledWith(saved.records[0]?.processes[0]?.id, scope);
  });

  it('keeps a restored MCP harness targeting its rebuilt tab when its original label is occupied', async () => {
    const h = await launch(true);
    expect(h.processes.states()[0]).toMatchObject({ mcp: true });
    expect(managers.sessions.detach('claude')).toBe(true);
    await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
    seedTestTab(managers.tab, 'claude').title = 'claude-2';
    h.replayOnAttach({
      type: 'mcp-call', call: 'replay', tool: 'question',
      args: JSON.stringify({ tab: 'claude', kind: 'ask', question: 'While restoring?' }),
    });
    expect(managers.sessions.attach(SESSION)).toBe(true);
    await vi.advanceTimersByTimeAsync(10);
    expect(managers.tab.harnessTab('claude-2')?.harness.status).toBe('running');
    const replay = managers.questions.pendingFor('claude-2');
    expect(replay?.question).toBe('While restoring?');
    expect(managers.questions.answer('claude-2', replay!.id, 'Ready')).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.frames).toContainEqual({ type: 'mcp-result', call: 'replay', text: 'Ready', isError: false });
    seedTestTab(managers.tab, 'reviews').title = 'Review desk';

    h.emit({
      type: 'mcp-call', call: 'own', tool: 'question',
      args: JSON.stringify({ tab: 'CLAUDE', kind: 'ask', question: 'Which port?' }),
    });

    const pending = managers.questions.pendingFor('claude-2');
    expect(pending?.question).toBe('Which port?');
    expect(managers.questions.pendingFor('claude')).toBeUndefined();
    expect(managers.questions.answer('claude-2', pending!.id, '3000')).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.frames).toContainEqual({ type: 'mcp-result', call: 'own', text: '3000', isError: false });

    h.emit({
      type: 'mcp-call', call: 'other', tool: 'question',
      args: JSON.stringify({ tab: 'review desk', kind: 'ask', question: 'Ready?' }),
    });

    expect(managers.questions.pendingFor('reviews')?.question).toBe('Ready?');
    expect(managers.questions.pendingFor('claude-2')).toBeUndefined();
    expect(h.remoteSpawns).toHaveBeenCalledOnce();
  });

  it('ignores an old transport exit delivered after the harness has been restored', async () => {
    const h = await launch();
    const old = h.transports[0];
    managers.sessions.detach('claude');
    managers.sessions.attach(SESSION);
    await vi.advanceTimersByTimeAsync(10);
    old.handlers.onExit(old.id, 1);
    await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS + 10);
    expect(managers.tab.harnessTab('claude')?.harness.status).toBe('running');
    expect(managers.sessions.view()).toMatchObject([{ state: 'active', session: SESSION }]);
    expect(saved.records).toHaveLength(1);
    expect(h.remoteKills).not.toHaveBeenCalled();
  });
});
