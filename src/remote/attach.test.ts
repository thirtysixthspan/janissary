import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RemoteManager } from './manager.js';
import { Attach, isUsableEntry, remoteCacheOwner, settleEntryReady, type RemoteEntry } from './attach.js';
import { encodeFrame, encodeHandshake } from './protocol.js';
import { makeTab } from '../tab/index.js';
import { messageBus } from '../bus.js';
import { notify } from '../notifications/index.js';
import { clearRemoteFileCacheForWorkspace } from '../file-navigator/remote/file-cache.js';
import { ENDED_REASON } from '../file-navigator/remote/port/requests.js';
import { tabIncarnation, tabRuntime } from '../tab/runtime.js';
import { repairSelections as repairSelectionsOp, type TabSelectionPort } from '../tab/selection-operations.js';
import { placeBranchUnderCaller } from '../tab/branch-placement.js';
import { addBusy, clearBusy, deleteBusy } from '../tab/runtime-operations.js';
import type { Managers } from '../managers.js';
import type { RemoteProcessState, ServerFrame } from './protocol-frames.js';
import type { Tab } from '../tab/types.js';
import { HarnessManager } from '../harness/manager.js';
import { reportKeepAliveState } from '../harness/keep/alive/state.js';
import { remoteFileToolPort } from '../mcp/remote-file-port.js';

vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));
vi.mock('../file-navigator/remote/file-cache.js', () => ({ clearRemoteFileCacheForWorkspace: vi.fn() }));
vi.mock('../harness/observers.js', () => ({ harnessRuntime: vi.fn(() => ({ dispose: vi.fn() })) }));

const sessionId = '12345678-1234-1234-1234-123456789abc';

function setup() {
  const tab = makeTab('work', 'red', 1, [{ input: '', output: 'earlier work' }], [], undefined, 1, 'red');
  tab.log = [{ input: '', output: 'earlier work' }];
  tab.remote = { address: 'devbox', host: 'devbox' };
  tab.view = 'harness';
  tab.harness = { name: 'claude', program: 'claude', ptyId: 'r1', status: 'running' };
  const tabs = [tab];
  const events: string[] = [];
  const transports: Array<{ onData: (data: string) => void; onExit: () => void; write: ReturnType<typeof vi.fn>; kill: ReturnType<typeof vi.fn> }> = [];
  // The PTY registry a label's session lives in. Recorded only after the channel listener attaches,
  // exactly as `PseudoterminalManager.registerRemotePty` sets its map entry after the attach returns,
  // so a close that happens during the attach is observable as a leftover. The caller tab's own
  // process is registered from the start, under the id the far host names it by.
  const ptys = new Map<string, string>([['r1', tab.label]]);
  const managers = {
    pty: {
      spawnTransport: vi.fn((_label, _program, _command, _cwd, handlers) => {
        const transport = { ...handlers, write: vi.fn(), kill: vi.fn() };
        transports.push(transport);
        return { id: `ssh${transports.length}`, ...transport };
      }),
      registerRemotePty: vi.fn((label: string, channel: { attach: (id: string, listener: unknown) => void }, _options: unknown, recordedId?: string) => {
        const id = recordedId ?? `rpty-${label}`;
        channel.attach(id, {
          onOutput: (data: string) => messageBus.emit('pty', { type: 'data', id, data }),
          onExit: () => messageBus.emit('pty', { type: 'exit', id, exitCode: 0 }),
        });
        ptys.set(id, label);
        return id;
      }),
      spawnDimensions: () => ({ cols: 80, rows: 24 }),
      ownerOf: (id: string) => ptys.get(id),
      isRunning: (id: string) => ptys.has(id),
      closeTab: vi.fn((label: string) => {
        for (const [id, owner] of ptys) if (owner === label) ptys.delete(id);
      }),
      reassignTransports: vi.fn(),
    },
    tab: {
      tabs,
      byLabel: (label: string) => tabs.find((candidate) => candidate.label === label),
      cur: () => tabs[0],
      cwdOf: () => '/remote/work',
      launchDir: '/local',
      setCwd: vi.fn(),
      append: vi.fn(),
      addBusy: vi.fn(() => { events.push('busy'); }),
      deleteBusy: vi.fn(),
      clearBusy: vi.fn(() => { events.push('ready'); }),
      insertTabInGroup: (next: Tab) => { tabs.push(next); },
      findIndex: (label: string) => tabs.findIndex((candidate) => candidate.label === label),
      harnessTab: (label: string) => tabs.find((candidate) => candidate.label === label && candidate.harness !== undefined),
      setActiveTab: vi.fn(),
      closeTab: vi.fn((index: number) => {
        const closing = tabs[index];
        if (closing === undefined) return;
        tabs.splice(index, 1);
        managers.pty.closeTab(closing.label);
        remote.release(closing.label);
      }),
    },
    terminalRuntime: { install: vi.fn() },
    models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) },
  } as unknown as Managers;
  const tabPort = managers.tab as unknown as TabSelectionPort & { repairSelections: () => void };
  tabPort.activeTab = 0;
  tabPort.focusHistory = [];
  tabPort.secondaryTabLabel = undefined;
  tabPort.repairSelections = () => repairSelectionsOp(tabPort);
  (managers as unknown as { harness: HarnessManager }).harness = new HarnessManager(managers);
  const remote = new RemoteManager(managers);
  (managers as unknown as { remote: RemoteManager }).remote = remote;
  const handlers = { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() };
  const channel = remote.create(tab.label, { destination: 'devbox', host: 'devbox', address: 'devbox' }, '/local', handlers);
  transports[0].onData(`${encodeHandshake(sessionId)}\n`);
  const frame = (value: ServerFrame) => transports.at(-1)!.onData(`${encodeFrame(value)}\n`);
  frame({ type: 'workspace-ready', dir: '/remote/work' });
  return { tab, tabs, remote, channel, managers, handlers, transports, frame, events, ptys };
}

describe('remote attachment', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); messageBus.clear(); });

  type RemoteEnd = ReturnType<typeof setup>['remote'];
  it.each([
    ['release', (remote: RemoteEnd) => { remote.release('sibling'); }, 1],
    ['close', (remote: RemoteEnd) => { remote.close('sibling'); }, 1],
    ['closeAll', (remote: RemoteEnd) => { remote.closeAll(); }, 1],
    ['detach', (remote: RemoteEnd) => { remote.detach('sibling'); }, 0],
  ] as const)(
    'retires file-tool ports on %s after the source tab gives up its share',
    async (_ending, end, closeFrames) => {
      const h = setup();
      const entry = h.remote.entryOf(h.tab.label)!;
      const tool = remoteFileToolPort(h.managers, h.tab.label)!;
      const wire = h.transports[0].write;
      await vi.waitFor(() => expect(wire).toHaveBeenCalledWith(`${encodeFrame({ type: 'filesystem-open', session: tool.session })}\n`));

      expect(h.remote.attach('sibling', h.tab.label)).toBe(true);
      h.remote.release(h.tab.label);
      expect(entry.fileToolPorts?.get(tool.session)).toBe(tool);
      expect(entry.closed).toBe(false);
      wire.mockClear();

      end(h.remote);
      expect(entry.closed).toBe(true);
      expect(entry.fileToolPorts).toBeUndefined();
      expect(wire.mock.calls.filter(([frame]) => frame === `${encodeFrame({ type: 'filesystem-close', session: tool.session })}\n`))
        .toHaveLength(closeFrames);
      await expect(tool.port.writeFile('/remote/work', 'notes.txt', Buffer.from('change')))
        .resolves.toMatchObject({ ok: false, reason: ENDED_REASON });
      h.remote.dispose();
    },
  );

  it('replaces SSH, retains the channel and cache, and accepts the existing peer', () => {
    const h = setup();
    const output = vi.fn(), reply = vi.fn(), closed = vi.fn();
    h.channel.attach('r1', { onOutput: output, onExit: vi.fn() });
    h.channel.attachNavigator('files', { onReply: reply, onEvent: vi.fn(), onClose: closed });
    h.transports[0].onExit();
    expect(h.channel.attached).toBe(false);
    expect(h.handlers.onClosed).not.toHaveBeenCalled();
    expect(clearRemoteFileCacheForWorkspace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(h.transports).toHaveLength(2);
    expect(h.remote.get('work')).toBe(h.channel);
    h.transports[1].onData(`${encodeHandshake('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')}\n`);
    expect(h.transports[1].write).toHaveBeenCalledExactlyOnceWith(`${encodeFrame({ type: 'attach', session: sessionId })}\n`);
    h.channel.send({ type: 'input', id: 'r1', data: 'discard' });
    expect(h.transports[1].write).toHaveBeenCalledTimes(1);
    h.frame({ type: 'attach-result', accepted: true });
    h.frame({ type: 'output', id: 'r1', data: 'alive' });
    h.frame({ type: 'filesystem-reply', session: 'files', request: 'q', result: [] });
    expect(output).toHaveBeenCalledWith('alive'); expect(reply).toHaveBeenCalledOnce();
    expect(closed).not.toHaveBeenCalled();
    h.transports[0].onExit(); vi.advanceTimersByTime(60_000);
    expect(h.transports).toHaveLength(2);
    h.remote.dispose();
  });

  it('leaves a harness tab\'s log untouched on a truncated replay', () => {
    const h = setup(); h.transports[0].onExit(); vi.advanceTimersByTime(250);
    h.transports[1].onData(`${encodeHandshake(sessionId)}\n`);
    const before = h.tab.log.length;
    h.frame({ type: 'attach-result', accepted: true, truncated: true });
    expect(h.tab.log.length).toBe(before);
    h.remote.dispose();
  });

  it('appends a drop notice to a non-harness tab\'s log on a truncated replay', () => {
    const h = setup(); h.tab.view = 'agent'; h.tab.harness = undefined;
    h.transports[0].onExit(); vi.advanceTimersByTime(250);
    h.transports[1].onData(`${encodeHandshake(sessionId)}\n`);
    h.frame({ type: 'attach-result', accepted: true, truncated: true });
    expect(h.tab.log.at(-1)?.output).toContain('dropped to limit memory use');
    h.remote.dispose();
  });

  it('keeps retrying an unreachable peer without declaring it ended', () => {
    const h = setup(); h.transports[0].onExit();
    for (let attempt = 0; attempt < 8; attempt++) { vi.advanceTimersByTime(30_000); h.transports.at(-1)!.onExit(); }
    expect(h.transports.length).toBeGreaterThan(5);
    expect(h.tab.harness?.status).toBe('running');
    expect(notify).not.toHaveBeenCalled(); expect(clearRemoteFileCacheForWorkspace).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('stops on refusal, retains the ended tab and transcript, and notifies exactly once', () => {
    const h = setup(); h.transports[0].onExit(); vi.advanceTimersByTime(250);
    h.transports[1].onData(`${encodeHandshake(sessionId)}\n`);
    h.frame({ type: 'attach-result', accepted: false });
    h.transports[1].onExit(); vi.advanceTimersByTime(60_000);
    expect(h.transports).toHaveLength(2);
    expect(h.tab.harness).toMatchObject({ status: 'exited', sessionTerminated: 'Remote janus on devbox terminated.' });
    expect(h.tab.log[0].output).toBe('earlier work');
    expect(h.managers.tab.closeTab).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledOnce(); expect(clearRemoteFileCacheForWorkspace).toHaveBeenCalledOnce();
    expect(h.remote.get('work')?.attached).toBe(false);
    h.remote.dispose();
  });

  // Starts process r1 on the tab, as the harness it was set up with or as a plain shell.
  function startWork(h: ReturnType<typeof setup>, harness: boolean) {
    if (!harness) { h.tab.view = 'agent'; h.tab.harness = undefined; }
    const exited = vi.fn();
    h.channel.attach('r1', { onOutput: vi.fn(), onExit: exited });
    h.channel.send({ type: 'spawn', id: 'r1', program: 'work', command: 'work', mode: harness ? 'pty' : 'pipe',
      harness: harness ? 'claude' : undefined, agentName: 'work', cols: 80, rows: 24 });
    return exited;
  }

  it.each([true, false])('reports a terminated process with harness=%s and never recreates it', (harness) => {
    const h = setup();
    const exited = startWork(h, harness);
    h.frame({ type: 'exit', id: 'r1', exitCode: 3 });
    h.frame({ type: 'exit', id: 'r1', exitCode: 3 });
    h.transports[0].onExit(); vi.advanceTimersByTime(60_000);
    expect(exited).toHaveBeenCalledExactlyOnceWith(3);
    expect(h.tab.sessionTerminated).toContain(harness ? "Remote harness 'work'" : 'Remote shell');
    expect(notify).toHaveBeenCalledOnce(); expect(clearRemoteFileCacheForWorkspace).toHaveBeenCalledOnce();
    expect(h.managers.tab.closeTab).not.toHaveBeenCalled(); expect(h.transports).toHaveLength(1);
    h.remote.dispose();
  });

  it('clears active busy owners when a remote shell is terminated', () => {
    const h = setup();
    h.tab.view = 'agent';
    h.tab.harness = undefined;
    const tabs = [h.tab];
    const shellOwner = {};
    const acpOwner = {};
    h.managers.tab.clearBusy = vi.fn((label: string) => clearBusy(tabs, label));
    addBusy(tabs, h.tab.label, shellOwner);
    addBusy(tabs, h.tab.label, acpOwner);
    expect(h.tab.runtime?.busy).toBe(true);

    h.channel.attach('r1', { onOutput: vi.fn(), onExit: vi.fn() });
    h.channel.send({ type: 'spawn', id: 'r1', program: 'work', command: 'work', mode: 'pipe',
      agentName: 'work', cols: 80, rows: 24 });
    h.frame({ type: 'exit', id: 'r1', exitCode: 3 });

    expect(h.managers.tab.clearBusy).toHaveBeenCalledExactlyOnceWith(h.tab.label);
    expect(h.tab.runtime?.busy).toBe(false);
    expect(h.tab.runtime?.busyOwners?.size).toBe(0);
    deleteBusy(tabs, h.tab.label, shellOwner);
    expect(h.tab.runtime?.busy).toBe(false);
    expect(h.tab.runtime?.busyOwners?.size).toBe(0);
    h.remote.dispose();
  });

  // The ending is a statement, not a set of instructions: whatever rides the tab, the harness status
  // and the notification all read the same bare sentence, with no clause appended.
  it.each([true, false])('states a per-process termination without advice appended, harness=%s', (harness) => {
    const h = setup();
    startWork(h, harness);
    h.frame({ type: 'exit', id: 'r1', exitCode: 3 });
    const expected = harness ? "Remote harness 'work' on devbox terminated." : 'Remote shell on devbox terminated.';
    expect(h.tab.sessionTerminated).toBe(expected);
    expect(notify).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'remote-session-terminated', 'work', expected);
    h.remote.dispose();
  });

  it('leaves the cache and channel intact when one process ends but a joined tab is still live', () => {
    const tab = makeTab('work', 'red', 1, [], [], undefined, 1, 'red');
    tab.remote = { address: 'devbox', host: 'devbox' };
    tab.view = 'harness';
    tab.harness = { name: 'claude', program: 'claude', ptyId: 'r1', status: 'running' };
    const joined = makeTab('joined', 'blue', 2, [], [], undefined, 1, 'blue');
    joined.remote = { address: 'devbox', host: 'devbox' };
    joined.view = 'agent';
    const transports: Array<{ onData: (data: string) => void; onExit: () => void }> = [];
    const managers = {
      pty: { spawnTransport: vi.fn((_label, _program, _command, _cwd, handlers) => {
        transports.push(handlers);
        return { id: 'ssh1', write: vi.fn(), kill: vi.fn() };
      }) },
      models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) },
      tab: {
        tabs: [tab, joined],
        byLabel: (label: string) => [tab, joined].find((t) => t.label === label),
        closeTab: vi.fn(),
      },
    } as unknown as Managers;
    const remote = new RemoteManager(managers);
    const channel = remote.create('work', { destination: 'devbox', host: 'devbox', address: 'devbox' }, '/local',
      { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() });
    transports[0].onData(`${encodeHandshake(sessionId)}\n`);
    const frame = (value: ServerFrame) => transports.at(-1)!.onData(`${encodeFrame(value)}\n`);
    frame({ type: 'workspace-ready', dir: '/remote/work' });
    expect(remote.attach('joined', 'work')).toBe(true);
    channel.attach('r1', { onOutput: vi.fn(), onExit: vi.fn() });
    channel.send({ type: 'spawn', id: 'r1', program: 'work', command: 'work', mode: 'pty',
      harness: 'claude', agentName: 'work', cols: 80, rows: 24 });
    frame({ type: 'exit', id: 'r1', exitCode: 3 });
    expect(tab.sessionTerminated).toContain("Remote harness 'work'");
    expect(joined.sessionTerminated).toBeUndefined();
    expect(clearRemoteFileCacheForWorkspace).not.toHaveBeenCalled();
    expect(channel.attached).toBe(true);
    remote.dispose();
  });

  it.each([true, false])('does not report a locally requested kill as a termination, harness=%s', (harness) => {
    const h = setup();
    const exited = startWork(h, harness);
    h.channel.send({ type: 'kill', id: 'r1' });
    h.frame({ type: 'exit', id: 'r1', exitCode: 0 });
    expect(exited).toHaveBeenCalledExactlyOnceWith(0);
    expect(notify).not.toHaveBeenCalled();
    expect(h.tab.sessionTerminated).toBeUndefined();
    expect(h.transports[0].kill).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('leaves an attached channel alone on system resume', () => {
    const h = setup();
    messageBus.emit('system', { type: 'resumed', sleptMs: 60_000 });
    expect(h.transports).toHaveLength(1);
    expect(h.transports[0].kill).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('collapses the backoff wait immediately on system resume once a transport is already lost', () => {
    const h = setup();
    h.transports[0].onExit();
    messageBus.emit('system', { type: 'resumed', sleptMs: 60_000 });
    expect(h.transports).toHaveLength(2);
    h.remote.dispose();
    messageBus.emit('system', { type: 'resumed', sleptMs: 60_000 });
    expect(h.transports).toHaveLength(2);
  });

  it('retries a failed transport spawn and cancels all timers on stop', () => {
    const connect = vi.fn(() => { throw new Error('spawn failed'); });
    const retry = new Attach(connect, vi.fn());
    retry.lost(); vi.advanceTimersByTime(10_000);
    expect(connect.mock.calls.length).toBeGreaterThan(1);
    retry.stop(); const count = connect.mock.calls.length;
    vi.advanceTimersByTime(60_000); expect(connect).toHaveBeenCalledTimes(count);
  });
});

describe('delegated child projection', () => {
  afterEach(() => { vi.useRealTimers(); });
  const created = { type: 'child-created', id: 'child1', runId: 'run-1', title: 'opencode-run-1', harness: 'opencode', caller: 'r1' } as const;
  const started = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'started' } as const;
  const blocked = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'blocked' } as const;
  const resumed = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'resumed' } as const;
  const closed = { type: 'child-closed', id: 'child1', runId: 'run-1', status: 'completed' } as const;

  it('adds one tab in the caller group without selecting it', () => {
    const h = setup();
    h.frame(created);
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(h.tab.group);
    expect(h.tabs).toHaveLength(2);
    expect(h.managers.tab.setActiveTab).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('puts the launch model and effort on the projected tab', () => {
    const h = setup();
    h.frame({ ...created, model: 'opencode/big-pickle', effort: 'high' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.harness).toMatchObject({ model: 'opencode/big-pickle', effort: 'high' });
    h.remote.dispose();
  });

  it('puts the keep-alive setting on the projected tab at waiting', () => {
    const h = setup();
    h.frame({ ...created, keepAlive: { minutes: 5, limitMinutes: 20 } });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.harness?.keepAlive).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
    h.remote.dispose();
  });

  it('puts the keep-alive setting on a tab projected from the inventory', () => {
    const h = setup();
    h.frame({ type: 'session-state-result', processes: [
      {
        id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode',
        runId: 'run-1', title: 'opencode-run-1', caller: 'r1', keepAlive: { minutes: 5 },
      },
    ] });
    const child = h.tabs.find((candidate) => candidate.label === 'opencode-run-1');
    expect(child?.harness?.keepAlive).toEqual({ setting: { minutes: 5 }, state: 'waiting' });
    h.remote.dispose();
  });

  it('puts the five launch flags on the projected tab', () => {
    const h = setup();
    h.frame({
      ...created, autoApprove: true, autoResume: true, browser: true, mcp: true, memory: true,
    });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child).toMatchObject({
      autoApprove: true, autoResume: true, browser: true, mcp: true, memory: true,
    });
    h.remote.dispose();
  });

  it('puts the five launch flags on a tab projected from the inventory', () => {
    const h = setup();
    h.frame({ type: 'session-state-result', processes: [
      {
        id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode',
        runId: 'run-1', title: 'opencode-run-1', caller: 'r1',
        autoApprove: true, autoResume: true, browser: true, mcp: true, memory: true,
      },
    ] });
    const child = h.tabs.find((candidate) => candidate.label === 'opencode-run-1');
    expect(child).toMatchObject({
      autoApprove: true, autoResume: true, browser: true, mcp: true, memory: true,
    });
    h.remote.dispose();
  });

  it('clears a launch flag on a repeated creation frame that no longer carries it', () => {
    const h = setup();
    h.frame({ ...created, autoApprove: true, browser: true, mcp: true });
    h.frame({ ...created, autoApprove: true, mcp: true });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.browser).toBeFalsy();
    expect(child).toMatchObject({ autoApprove: true, mcp: true });
    h.remote.dispose();
  });

  it('replaces the projected tab model and effort on a repeated creation frame', () => {
    const h = setup();
    h.frame({ ...created, model: 'opencode/big-pickle', effort: 'high' });
    h.frame({ ...created, model: 'opencode/deepseek-v4-pro' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.harness?.model).toBe('opencode/deepseek-v4-pro');
    expect(child?.harness?.effort).toBeUndefined();
    h.remote.dispose();
  });

  it('puts the launch role on the projected tab and clears it on a repeated frame without one', () => {
    const h = setup();
    h.frame({ ...created, model: 'opencode/big-pickle', role: 'Planning' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.harness).toMatchObject({ role: 'Planning', model: 'opencode/big-pickle' });

    h.frame({ ...created, model: 'opencode/deepseek-v4-pro' });
    expect(child?.harness?.role).toBeUndefined();
    expect(child?.harness?.model).toBe('opencode/deepseek-v4-pro');
    h.remote.dispose();
  });

  it('replaces the keep-alive setting on a repeated frame and keeps the reported state', () => {
    const h = setup();
    h.frame({ ...created, keepAlive: { minutes: 5, limitMinutes: 20 } });
    reportKeepAliveState(h.managers, created.title, 'active');
    h.frame({ ...created, keepAlive: { minutes: 10 } });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.harness?.keepAlive).toEqual({ setting: { minutes: 10 }, state: 'active' });
    h.remote.dispose();
  });

  it('creates the keep-alive field at waiting on a repeated frame carrying a setting onto a tab that had none', () => {
    const h = setup();
    h.frame(created);
    h.frame({ ...created, keepAlive: { minutes: 5, limitMinutes: 20 } });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.harness?.keepAlive).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
    h.remote.dispose();
  });

  it('clears the keep-alive field on a repeated frame without a setting', () => {
    const h = setup();
    h.frame({ ...created, keepAlive: { minutes: 5, limitMinutes: 20 } });
    h.frame(created);
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.harness?.keepAlive).toBeUndefined();
    expect(child?.harness !== undefined && Object.hasOwn(child.harness, 'keepAlive')).toBe(false);
    h.remote.dispose();
  });

  it('puts the launch role on a tab projected from the inventory', () => {
    const h = setup();
    h.frame({ type: 'session-state-result', processes: [
      {
        id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode',
        runId: 'run-1', title: 'opencode-run-1', caller: 'r1', model: 'opencode/big-pickle', role: 'Planning',
      },
    ] });
    const child = h.tabs.find((candidate) => candidate.label === 'opencode-run-1');
    expect(child?.harness).toMatchObject({ role: 'Planning', model: 'opencode/big-pickle' });
    h.remote.dispose();
  });

  it('puts only the launch model on a tab projected from the inventory', () => {
    const h = setup();
    h.frame({ type: 'session-state-result', processes: [
      {
        id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode',
        runId: 'run-1', title: 'opencode-run-1', caller: 'r1', model: 'opencode/big-pickle',
      },
    ] });
    const child = h.tabs.find((candidate) => candidate.label === 'opencode-run-1');
    expect(child?.harness?.model).toBe('opencode/big-pickle');
    expect(child?.harness?.effort).toBeUndefined();
    h.remote.dispose();
  });

  it('uses the advertised label from inventory with a numeric suffix when taken', () => {
    const h = setup();
    const title = '0123456789ab';
    const runId = '3f104f01-327c-4a5b-82dd-0123456789ab';
    const existing = makeTab(title, 'blue', 2, [], [], undefined, 2, 'blue');
    h.tabs.push(existing);
    h.frame({ type: 'session-state-result', processes: [
      { id: runId, program: 'opencode', mode: 'pty', harness: 'opencode', runId, title, caller: 'r1' },
    ] });
    h.frame({ ...created, id: runId, runId, title });

    expect(h.tabs.map((tab) => tab.label)).toEqual([h.tab.label, title, `${title}-2`]);
    expect(h.remote.projectedChildOf(`${title}-2`)).toMatchObject({ processId: runId });
    h.remote.dispose();
  });

  it('resolves the caller by the process id a tab holding the same session owns', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    h.frame({ ...created, caller: 'r2' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(joined.group);
    expect(child?.group).not.toBe(h.tab.group);
    h.remote.dispose();
  });

  it.each([
    { caller: 'r9', named: 'the process id of a tab outside this session' },
    { caller: 'other', named: 'another tab\'s label' },
  ])('projects into the launch tab when the caller is $named', ({ caller }) => {
    const h = setup();
    const other = makeTab('other', 'green', 2, [], [], undefined, 3, 'green');
    h.tabs.push(other);
    h.ptys.set('r9', other.label);
    h.frame({ ...created, caller });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(h.tab.group);
    expect(h.remote.entryOf(created.title)).toBe(h.remote.entryOf(h.tab.label));
    h.remote.dispose();
  });

  it('streams the child output over the existing PTY', () => {
    const h = setup();
    h.frame(created);
    const received: Array<{ id: string; data: string }> = [];
    const subscription = messageBus.on('pty', 'data', (event) => {
      if (event.type === 'data') received.push({ id: event.id, data: event.data });
    });
    h.frame({ type: 'output', id: 'child1', data: 'child output' });
    subscription.unsubscribe();
    expect(received).toContainEqual({ id: 'child1', data: 'child output' });
    h.remote.dispose();
  });

  it('applies lifecycle edges to the projected tab in order', () => {
    const h = setup();
    h.frame(created);
    h.events.length = 0;
    h.frame(started);
    h.frame(blocked);
    h.frame(resumed);
    expect(h.events).toEqual(['ready', 'busy', 'ready']);
    h.remote.dispose();
  });

  it('closes the tab and releases it once on the terminal frame', () => {
    const h = setup();
    h.frame(created);
    h.frame(closed);
    h.frame(closed);
    expect(h.managers.tab.closeTab).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.managers.pty.closeTab).toHaveBeenCalledExactlyOnceWith(created.title);
    expect(h.tabs).toHaveLength(1);
    h.remote.dispose();
  });

  it('detaches a projected child when its tab is closed directly', () => {
    const h = setup();
    h.frame(created);
    const received: Array<{ id: string; data: string }> = [];
    const subscription = messageBus.on('pty', 'data', (event) => {
      if (event.type === 'data') received.push({ id: event.id, data: event.data });
    });
    h.frame({ type: 'output', id: 'child1', data: 'before release' });
    void h.managers.tab.closeTab(1);
    h.frame({ type: 'output', id: 'child1', data: 'after release' });
    h.frame(closed);
    subscription.unsubscribe();
    expect(received).toEqual([{ id: 'child1', data: 'before release' }]);
    expect(h.managers.tab.closeTab).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.tabs).toHaveLength(1);
    h.remote.dispose();
  });

  it('restores two children from the Attach inventory and creates no duplicates on a second attach', () => {
    const h = setup();
    const processes: RemoteProcessState[] = [
      { id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1' },
      { id: 'child2', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-2', title: 'opencode-run-2', caller: 'r1' },
    ];
    h.frame({ type: 'session-state-result', processes });
    expect(h.tabs).toHaveLength(3);
    h.frame({ type: 'session-state-result', processes });
    expect(h.tabs).toHaveLength(3);
    expect(h.managers.tab.setActiveTab).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('projects a child from the Attach inventory with its own run directory', () => {
    const h = setup();
    h.frame({ type: 'session-state-result', processes: [
      {
        id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode',
        runId: 'run-1', title: 'opencode-run-1', caller: 'r1', cwd: '/remote/run-1',
      },
    ] });

    expect(h.remote.projectedChildOf('opencode-run-1')).toMatchObject({
      processId: 'child1', directory: '/remote/run-1',
    });
    expect(h.managers.tab.setCwd).toHaveBeenCalledWith('opencode-run-1', '/remote/run-1');
    const callerTool = remoteFileToolPort(h.managers, h.tab.label);
    const tool = remoteFileToolPort(h.managers, 'opencode-run-1');
    expect(tool?.root).toBe('/remote/run-1');
    expect(tool?.root).not.toBe('/remote/work');
    expect(callerTool?.root).toBe('/remote/work');
    expect(remoteFileToolPort(h.managers, h.tab.label)).toBe(callerTool);
    h.remote.dispose();
  });

  it('projects a child from a creation frame with its own run directory', () => {
    const h = setup();
    h.frame({ ...created, directory: '/remote/run-1' });

    expect(h.remote.projectedChildOf(created.title)).toMatchObject({
      processId: 'child1', directory: '/remote/run-1',
    });
    expect(h.managers.tab.setCwd).toHaveBeenCalledWith(created.title, '/remote/run-1');
    h.remote.dispose();
  });

  it('keeps a projected child\'s run directory on a repeated frame without one and updates it on one with one', () => {
    const h = setup();
    h.frame({ ...created, directory: '/remote/run-1' });
    h.frame(created);
    expect(h.remote.projectedChildOf(created.title)?.directory).toBe('/remote/run-1');

    h.frame({ ...created, directory: '/remote/run-2' });
    expect(h.remote.projectedChildOf(created.title)?.directory).toBe('/remote/run-2');
    expect(h.managers.tab.setCwd).toHaveBeenCalledWith(created.title, '/remote/run-2');
    h.remote.dispose();
  });

  it('never roots a projected child\'s file port at the caller workspace before its run directory is known', () => {
    const h = setup();
    h.frame(created);

    expect(h.remote.projectedChildOf(created.title)).toMatchObject({ processId: 'child1' });
    expect(h.remote.projectedChildOf(created.title)?.directory).toBeUndefined();
    expect(remoteFileToolPort(h.managers, created.title)).toBeUndefined();
    h.remote.dispose();
  });

  it('routes transcript frames to the child source and the owner source by process id', () => {
    const h = setup();
    h.frame(created);
    const owner = h.remote.transcriptSource(h.tab.label, 'r1');
    const child = h.remote.transcriptSource(created.title, 'child1');
    expect(child).not.toBe(owner);

    h.frame({ type: 'transcript', id: 'child1', blocks: ['child block'] });
    h.frame({ type: 'transcript', id: 'r1', blocks: ['owner block'] });
    h.frame({ type: 'transcript', blocks: ['unaddressed block'] });

    expect(child?.poll()).toEqual(['child block']);
    expect(owner?.poll()).toEqual(['owner block', 'unaddressed block']);
    h.remote.dispose();
  });

  it('buffers a child\'s transcript frames that arrive before its tab is projected', () => {
    const h = setup();
    h.frame({ type: 'transcript', id: 'child1', blocks: ['early child block'] });
    h.frame(created);

    expect(h.remote.transcriptSource(created.title, 'child1')?.poll()).toEqual(['early child block']);
    h.remote.dispose();
  });

  it('drops a released child\'s transcript source', () => {
    const h = setup();
    h.frame(created);
    h.remote.transcriptSource(created.title, 'child1');
    const entry = h.remote.entryOf(h.tab.label)!;
    expect(entry.transcripts?.has('child1')).toBe(true);

    h.remote.release(created.title);

    expect(entry.transcripts?.has('child1')).toBe(false);
    h.remote.dispose();
  });

  it('reconciles the projected child set after a reconnect without duplicates', () => {
    vi.useFakeTimers();
    const h = setup();
    const child1: RemoteProcessState = {
      id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1',
    };
    const child2: RemoteProcessState = {
      id: 'child2', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-2', title: 'opencode-run-2', caller: 'r1',
    };
    h.frame({ type: 'session-state-result', processes: [child1, child2] });
    expect(h.tabs).toHaveLength(3);

    h.transports[0].onExit();
    vi.advanceTimersByTime(250);
    h.transports[1].onData(`${encodeHandshake('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')}\n`);
    h.frame({ type: 'attach-result', accepted: true });
    h.frame({ type: 'session-state-result', processes: [child2] });

    expect(h.tabs.map((tab) => tab.label)).toEqual([h.tab.label, child2.title]);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    expect(h.managers.tab.setActiveTab).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('closes a previously projected child missing from the inventory', () => {
    const h = setup();
    h.frame({ type: 'session-state-result', processes: [
      { id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1' },
    ] });
    h.frame({ type: 'session-state-result', processes: [] });
    expect(h.managers.tab.closeTab).toHaveBeenCalledOnce();
    expect(h.tabs).toHaveLength(1);
    h.remote.dispose();
  });

  // The far host can read its inventory after a run settled but before its child's process exited.
  // That inventory still naming the run must not reopen the closed tab or adopt the exiting process.
  it('does not re-project a closed child an inventory still lists', () => {
    const h = setup();
    h.frame(created);
    h.frame(closed);
    h.frame({ type: 'session-state-result', processes: [
      { id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1' },
    ] });
    expect(h.tabs).toHaveLength(1);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledOnce();
    expect(h.managers.tab.closeTab).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.remote.projectedChildOf(created.title)).toBeUndefined();
    h.remote.dispose();
  });

  it('refuses a created frame that reuses the caller\'s process id and leaves the caller untouched', () => {
    const h = setup();
    const callerOutput = vi.fn();
    h.channel.attach('r1', { onOutput: callerOutput, onExit: vi.fn() });
    h.frame({ ...created, id: 'r1' });
    expect(h.tabs).toHaveLength(1);
    expect(h.managers.pty.registerRemotePty).not.toHaveBeenCalled();
    expect(h.ptys.get('r1')).toBe(h.tab.label);
    expect(h.remote.projectedChildOf(created.title)).toBeUndefined();
    h.frame({ type: 'output', id: 'r1', data: 'caller output' });
    expect(callerOutput).toHaveBeenCalledWith('caller output');
    h.remote.dispose();
  });

  it('refuses an inventory child whose process id is already registered', () => {
    const h = setup();
    h.frame({ type: 'session-state-result', processes: [
      { id: 'r1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1' },
    ] });
    expect(h.tabs).toHaveLength(1);
    expect(h.managers.pty.registerRemotePty).not.toHaveBeenCalled();
    expect(h.ptys.get('r1')).toBe(h.tab.label);
    h.remote.dispose();
  });

  it('updates rather than duplicates a replayed created frame', () => {
    const h = setup();
    h.frame(created);
    h.frame(created);
    expect(h.tabs).toHaveLength(2);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledOnce();
    h.remote.dispose();
  });

  it('projects a held child frame the inventory never named when the attach settles', () => {
    vi.useFakeTimers();
    const h = setup();
    h.transports[0].onExit();
    vi.advanceTimersByTime(250);
    h.transports[1].onData(`${encodeHandshake('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')}\n`);
    h.frame({ type: 'session-state-result', processes: [] });
    h.frame(created);
    h.frame({ type: 'attach-result', accepted: true });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(h.tab.group);
    expect(h.tabs).toHaveLength(2);
    h.remote.dispose();
  });

  it('nets a held created and closed pair into one tab created and closed', () => {
    vi.useFakeTimers();
    const h = setup();
    h.transports[0].onExit();
    vi.advanceTimersByTime(250);
    h.transports[1].onData(`${encodeHandshake('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')}\n`);
    h.frame(created);
    h.frame(closed);
    h.frame({ type: 'attach-result', accepted: true });
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledOnce();
    expect(h.managers.tab.closeTab).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.tabs).toHaveLength(1);
    h.remote.dispose();
  });

  it('reaps the PTY a replayed close orphans while the projected tab is being created', () => {
    vi.useFakeTimers();
    const h = setup();
    h.transports[0].onExit();
    vi.advanceTimersByTime(250);
    h.transports[1].onData(`${encodeHandshake('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')}\n`);
    h.frame(created);
    h.frame(closed);
    h.frame({ type: 'session-state-result', processes: [
      { id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1' },
    ] });
    expect(h.managers.tab.closeTab).toHaveBeenCalledExactlyOnceWith(1);
    expect([...h.ptys.keys()]).toEqual(['r1']);
    h.remote.dispose();
  });

  it('nests a child under a same-session verified owner at creation, in the caller group with its incarnation as parent', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    h.frame({ ...created, caller: 'r2' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(joined.group);
    expect(child?.parentIncarnation).toBe(tabIncarnation(joined));
    h.remote.dispose();
  });

  it('projects a child with an unknown caller independent in the launch group with no parent reference', () => {
    const h = setup();
    h.frame({ ...created, caller: 'missing-pid' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(h.tab.group);
    expect(child?.parentIncarnation).toBeUndefined();
    h.remote.dispose();
  });

  it('nests the same tab under its caller when the caller is projected by a later live frame', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    h.frame({ ...created, caller: 'caller-pid' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(h.tab.group);
    expect(child?.parentIncarnation).toBeUndefined();
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(1);
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r2' });
    const callerTab = h.tabs.find((candidate) => candidate.label === 'caller-tab');
    const nested = h.tabs.find((candidate) => candidate.label === created.title);
    expect(nested?.label).toBe(child?.label);
    expect(nested?.parentIncarnation).toBe(tabIncarnation(callerTab!));
    expect(nested?.group).toBe(callerTab!.group);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    expect(h.tabs).toHaveLength(4);
    h.remote.dispose();
  });

  it('nests the same tab under its caller when a reconcile inventory lists the child before its caller', () => {
    const h = setup();
    const processes: RemoteProcessState[] = [
      { id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'caller-pid' },
      { id: 'caller-pid', program: 'claude', mode: 'pty', harness: 'claude', runId: 'run-caller', title: 'caller-tab', caller: 'r1' },
    ];
    h.frame({ type: 'session-state-result', processes });
    const callerTab = h.tabs.find((candidate) => candidate.label === 'caller-tab');
    const child = h.tabs.find((candidate) => candidate.label === 'opencode-run-1');
    expect(child?.parentIncarnation).toBe(tabIncarnation(callerTab!));
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    expect(h.tabs).toHaveLength(3);
    h.frame({ type: 'session-state-result', processes: processes.toReversed() });
    expect(h.tabs).toHaveLength(3);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    h.remote.dispose();
  });

  it.each([
    { caller: 'r9', named: 'the process id of a tab outside this session' },
    { caller: 'other', named: 'another tab\'s label' },
  ])('never nests a child whose caller is $named', ({ caller }) => {
    const h = setup();
    const other = makeTab('other', 'green', 2, [], [], undefined, 3, 'green');
    h.tabs.push(other);
    h.ptys.set('r9', other.label);
    h.frame({ ...created, caller });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(h.tab.group);
    expect(child?.parentIncarnation).toBeUndefined();
    h.remote.dispose();
  });

  it('never nests a child whose same-session owner tab is closing', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    tabRuntime(joined).closing = true;
    h.frame({ ...created, caller: 'r2' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.group).toBe(h.tab.group);
    expect(child?.parentIncarnation).toBeUndefined();
    h.frame(created);
    expect(h.tabs.find((candidate) => candidate.label === created.title)?.parentIncarnation).toBeUndefined();
    h.remote.dispose();
  });

  it('projects nothing with neither a verified caller nor a launch fallback, then projects nested when the caller appears', () => {
    const h = setup();
    h.remote.entryOf(h.tab.label)!.launchLabel = 'gone';
    h.frame({ type: 'session-state-result', processes: [
      {
        id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode',
        runId: 'run-1', title: 'opencode-run-1', caller: 'caller-pid', cwd: '/remote/run-1',
      },
    ] });
    expect(h.tabs).toHaveLength(1);
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r1' });
    const callerTab = h.tabs.find((candidate) => candidate.label === 'caller-tab');
    const child = h.tabs.find((candidate) => candidate.label === 'opencode-run-1');
    expect(child?.parentIncarnation).toBe(tabIncarnation(callerTab!));
    expect(h.remote.projectedChildOf('opencode-run-1')).toMatchObject({ processId: 'child1', directory: '/remote/run-1' });
    expect(h.tabs).toHaveLength(3);
    h.remote.dispose();
  });

  it('keeps a waiting child\'s caller and directory but clears settings omitted by the next inventory', () => {
    const h = setup();
    const entry = h.remote.entryOf(h.tab.label)!;
    delete entry.launchLabel;
    h.frame({
      ...created, caller: 'caller-pid', directory: '/remote/run-1',
      model: 'opus', effort: 'high', role: 'Planning', keepAlive: { minutes: 5 },
      autoApprove: true, autoResume: true, browser: true, mcp: true, memory: true,
    });
    h.frame({ type: 'session-state-result', processes: [
      { id: 'child1', runId: 'run-1', program: 'opencode', mode: 'pty', harness: 'opencode', title: created.title },
    ] });
    expect(h.tabs).toHaveLength(1);
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r1' });
    const caller = h.managers.tab.byLabel('caller-tab')!;
    const child = h.managers.tab.byLabel(created.title)!;
    expect(h.tabs).toHaveLength(3);
    expect(child.parentIncarnation).toBe(tabIncarnation(caller));
    expect(h.remote.projectedChildOf(created.title)?.directory).toBe('/remote/run-1');
    expect(child).toMatchObject({ autoApprove: false, autoResume: false, browser: false, mcp: false });
    expect(child).not.toHaveProperty('memory');
    expect(child.harness?.name).toBe('opencode');
    for (const key of ['model', 'effort', 'role', 'keepAlive']) {
      expect(child.harness).not.toHaveProperty(key);
    }
    h.remote.dispose();
  });

  it('opens no tab when a child-closed frame arrives before projection and an inventory later lists the run', () => {
    const h = setup();
    h.remote.entryOf(h.tab.label)!.launchLabel = 'gone';
    h.frame({ ...created, caller: 'caller-pid' });
    expect(h.tabs).toHaveLength(1);
    h.frame(closed);
    h.frame({ type: 'session-state-result', processes: [
      { id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1' },
    ] });
    expect(h.tabs).toHaveLength(1);
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r1' });
    expect(h.tabs.map((tab) => tab.label)).toEqual([h.tab.label, 'caller-tab']);
    h.remote.dispose();
  });

  it('clears a retained unprojected record absent from a reconcile inventory', () => {
    const h = setup();
    h.remote.entryOf(h.tab.label)!.launchLabel = 'gone';
    h.frame({ ...created, caller: 'caller-pid' });
    expect(h.tabs).toHaveLength(1);
    h.frame({ type: 'session-state-result', processes: [] });
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r1' });
    expect(h.tabs.map((tab) => tab.label)).toEqual([h.tab.label, 'caller-tab']);
    h.remote.dispose();
  });

  it('opens no tab for a closed run when its caller is projected after the projected tab was closed directly', () => {
    const h = setup();
    h.frame({ ...created, caller: 'caller-pid' });
    expect(h.tabs).toHaveLength(2);
    void h.managers.tab.closeTab(h.tabs.findIndex((candidate) => candidate.label === created.title));
    expect(h.tabs).toHaveLength(1);
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r1' });
    expect(h.tabs.map((tab) => tab.label)).toEqual([h.tab.label, 'caller-tab']);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    h.remote.dispose();
  });

  it('leaves no retained record for a creation frame reusing an already-running process id', () => {
    const h = setup();
    h.frame({ ...created, id: 'r1', caller: 'caller-pid' });
    expect(h.tabs).toHaveLength(1);
    expect(h.managers.pty.registerRemotePty).not.toHaveBeenCalled();
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r1' });
    expect(h.tabs.map((tab) => tab.label)).toEqual([h.tab.label, 'caller-tab']);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(1);
    h.remote.dispose();
  });

  it('opens no duplicate tab for replayed creation frames and a reordered inventory', () => {
    const h = setup();
    h.frame(created);
    h.frame(created);
    const child2: RemoteProcessState = {
      id: 'child2', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-2', title: 'opencode-run-2', caller: 'r1',
    };
    const child1: RemoteProcessState = {
      id: 'child1', program: 'opencode', mode: 'pty', harness: 'opencode', runId: 'run-1', title: 'opencode-run-1', caller: 'r1',
    };
    h.frame({ type: 'session-state-result', processes: [child2, child1] });
    h.frame({ type: 'session-state-result', processes: [child1, child2] });
    expect(h.tabs).toHaveLength(3);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    h.remote.dispose();
  });

  it('does not resurrect a child on its caller projecting after the terminal close frame cleared its record', () => {
    const h = setup();
    h.frame({ ...created, caller: 'caller-pid' });
    h.frame(closed);
    expect(h.managers.tab.closeTab).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.managers.pty.closeTab).toHaveBeenCalledExactlyOnceWith(created.title);
    expect(h.tabs).toHaveLength(1);
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r1' });
    expect(h.tabs.map((tab) => tab.label)).toEqual([h.tab.label, 'caller-tab']);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    h.remote.dispose();
  });

  it('nests a further child under the projected child that launched it, not under the root', () => {
    const h = setup();
    h.frame(created);
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    h.frame({ type: 'child-created', id: 'grandchild1', runId: 'run-grandchild', title: 'grandchild-tab', harness: 'opencode', caller: 'child1' });
    const grandchild = h.tabs.find((candidate) => candidate.label === 'grandchild-tab');
    expect(grandchild?.parentIncarnation).toBe(tabIncarnation(child!));
    expect(grandchild?.parentIncarnation).not.toBe(tabIncarnation(h.tab));
    h.remote.dispose();
  });

  it('carries the keep-alive setting on a child retained before its caller when later projected', () => {
    const h = setup();
    h.remote.entryOf(h.tab.label)!.launchLabel = 'gone';
    h.frame({ type: 'child-created', id: 'grandchild1', runId: 'run-grandchild', title: 'grandchild-tab', harness: 'opencode', caller: 'child1', keepAlive: { minutes: 5, limitMinutes: 20 } });
    expect(h.tabs).toHaveLength(1);
    h.frame(created);
    const grandchild = h.tabs.find((candidate) => candidate.label === 'grandchild-tab');
    expect(grandchild?.harness?.keepAlive).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
    expect(h.tabs).toHaveLength(3);
    h.remote.dispose();
  });

  it('settles a grandchild retained before its caller and the caller in the one handling', () => {
    const h = setup();
    h.remote.entryOf(h.tab.label)!.launchLabel = 'gone';
    h.frame({ type: 'child-created', id: 'grandchild1', runId: 'run-grandchild', title: 'grandchild-tab', harness: 'opencode', caller: 'child1' });
    expect(h.tabs).toHaveLength(1);
    h.frame(created);
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    const grandchild = h.tabs.find((candidate) => candidate.label === 'grandchild-tab');
    expect(child?.parentIncarnation).toBe(tabIncarnation(h.tab));
    expect(grandchild?.parentIncarnation).toBe(tabIncarnation(child!));
    expect(h.tabs).toHaveLength(3);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(2);
    h.remote.dispose();
  });

  it('never nests a child under itself on a repeat frame naming its own process id', () => {
    const h = setup();
    h.frame({ ...created, caller: 'missing-pid' });
    h.frame({ ...created, caller: 'child1' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.parentIncarnation).toBeUndefined();
    expect(h.tabs).toHaveLength(2);
    expect(h.managers.pty.registerRemotePty).toHaveBeenCalledTimes(1);
    h.remote.dispose();
  });

  it('never nests a child under its own descendant on a repeat frame naming the descendant', () => {
    const h = setup();
    h.frame({ ...created, caller: 'missing-pid' });
    h.frame({ type: 'child-created', id: 'descendant1', runId: 'run-descendant', title: 'descendant-tab', harness: 'opencode', caller: 'child1' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(h.tabs.find((candidate) => candidate.label === 'descendant-tab')?.parentIncarnation).toBe(tabIncarnation(child!));
    h.frame({ ...created, caller: 'descendant1' });
    expect(h.tabs.find((candidate) => candidate.label === created.title)?.parentIncarnation).toBeUndefined();
    h.remote.dispose();
  });

  it('borns a child with a verified owner in the right pane in that pane and group', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    joined.pane = 'right';
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    h.frame({ ...created, caller: 'r2' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child).toMatchObject({ pane: 'right', group: 2 });
    expect(child?.parentIncarnation).toBe(tabIncarnation(joined));
    expect(h.managers.tab.activeTab).toBe(0);
    expect(h.managers.tab.setActiveTab).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('does not take pane from the launch fallback for an unverified child', () => {
    const h = setup();
    h.tab.pane = 'right';
    h.frame({ ...created, caller: 'missing-pid' });
    const child = h.tabs.find((candidate) => candidate.label === created.title);
    expect(child?.parentIncarnation).toBeUndefined();
    expect(child?.group).toBe(h.tab.group);
    expect(child?.pane).toBeUndefined();
    h.remote.dispose();
  });

  it('shows the immediate parent in the destination and moves the branch when a displayed child becomes nested across panes', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    joined.pane = 'right';
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    h.frame({ ...created, caller: 'caller-pid' });
    h.frame({ type: 'child-created', id: 'grandchild1', runId: 'run-grandchild', title: 'grandchild-tab', harness: 'opencode', caller: 'child1' });
    const leftOther = makeTab('left-other', 'green', 3, [], [], undefined, 1, 'green');
    h.tabs.push(leftOther);
    h.managers.tab.activeTab = h.tabs.findIndex((candidate) => candidate.label === created.title);
    h.managers.tab.focusHistory = ['left-other'];
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r2' });
    const callerTab = h.tabs.find((candidate) => candidate.label === 'caller-tab')!;
    const child = h.tabs.find((candidate) => candidate.label === created.title)!;
    const grandchild = h.tabs.find((candidate) => candidate.label === 'grandchild-tab')!;
    expect(child.parentIncarnation).toBe(tabIncarnation(callerTab));
    expect(child).toMatchObject({ pane: 'right', group: callerTab.group });
    expect(grandchild).toMatchObject({ pane: 'right', group: callerTab.group });
    expect(grandchild.parentIncarnation).toBe(tabIncarnation(child));
    expect(h.tabs[h.managers.tab.activeTab]?.label).toBe('left-other');
    expect(h.managers.tab.secondaryTabLabel).toBe('caller-tab');
    h.remote.dispose();
  });

  it('keeps a displayed child displayed in the same pane when it becomes nested there, adopting the caller group', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    h.frame({ ...created, caller: 'caller-pid' });
    h.managers.tab.activeTab = h.tabs.findIndex((candidate) => candidate.label === created.title);
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r2' });
    const callerTab = h.tabs.find((candidate) => candidate.label === 'caller-tab')!;
    const child = h.tabs.find((candidate) => candidate.label === created.title)!;
    expect(child.parentIncarnation).toBe(tabIncarnation(callerTab));
    expect(child).toMatchObject({ group: callerTab.group });
    expect(child.pane).toBeUndefined();
    expect(h.tabs[h.managers.tab.activeTab]?.label).toBe(created.title);
    expect(h.managers.tab.secondaryTabLabel).toBeUndefined();
    h.remote.dispose();
  });

  it('leaves both displayed harnesses unchanged for a background late attachment while moving its branch', () => {
    const h = setup();
    const joined = makeTab('notes', 'blue', 2, [], [], undefined, 2, 'blue');
    joined.pane = 'right';
    h.tabs.push(joined);
    expect(h.remote.attach(joined.label, h.tab.label)).toBe(true);
    h.ptys.set('r2', joined.label);
    const otherRight = makeTab('other-right', 'green', 3, [], [], undefined, 1, 'green');
    otherRight.pane = 'right';
    h.tabs.push(otherRight);
    h.managers.tab.secondaryTabLabel = 'other-right';
    h.frame({ ...created, caller: 'caller-pid' });
    h.frame({ type: 'child-created', id: 'caller-pid', runId: 'run-caller', title: 'caller-tab', harness: 'claude', caller: 'r2' });
    const callerTab = h.tabs.find((candidate) => candidate.label === 'caller-tab')!;
    const child = h.tabs.find((candidate) => candidate.label === created.title)!;
    expect(child.parentIncarnation).toBe(tabIncarnation(callerTab));
    expect(child).toMatchObject({ pane: 'right', group: callerTab.group });
    expect(h.tabs[h.managers.tab.activeTab]?.label).toBe(h.tab.label);
    expect(h.managers.tab.secondaryTabLabel).toBe('other-right');
    h.remote.dispose();
  });

  it('shows the immediate parent as active when a displayed secondary child becomes nested into the focused pane', () => {
    const h = setup();
    const caller = makeTab('caller', 'blue', 2, [], [], undefined, 2, 'blue');
    h.tabs.push(caller);
    const child = makeTab('late-child', 'green', 3, [], [], undefined, 1, 'green');
    child.pane = 'right';
    h.tabs.push(child);
    const otherRight = makeTab('other-right', 'green', 4, [], [], undefined, 1, 'green');
    otherRight.pane = 'right';
    h.tabs.push(otherRight);
    h.managers.tab.activeTab = 0;
    h.managers.tab.secondaryTabLabel = 'late-child';
    h.managers.tab.focusHistory = [];
    expect(placeBranchUnderCaller(h.managers.tab, 'late-child', 'caller', tabIncarnation(caller))).toBe(true);
    const attached = h.tabs.find((candidate) => candidate.label === 'late-child')!;
    expect(attached.parentIncarnation).toBe(tabIncarnation(caller));
    expect(attached).toMatchObject({ group: 2 });
    expect(attached.pane).toBeUndefined();
    expect(h.tabs[h.managers.tab.activeTab]?.label).toBe('caller');
    expect(h.managers.tab.secondaryTabLabel).toBe('other-right');
    h.remote.dispose();
  });

  it('moves only the group when the late caller is not a center-action tab', () => {
    const h = setup();
    const caller = makeTab('docked-caller', 'blue', 2, [], [], undefined, 2, 'blue');
    caller.dock = 'left';
    caller.view = 'files';
    h.tabs.push(caller);
    const child = makeTab('late-child', 'green', 3, [], [], undefined, 1, 'green');
    child.pane = 'right';
    h.tabs.push(child);
    h.managers.tab.activeTab = 0;
    h.managers.tab.secondaryTabLabel = 'late-child';
    h.managers.tab.focusHistory = [];
    expect(placeBranchUnderCaller(h.managers.tab, 'late-child', 'docked-caller', tabIncarnation(caller))).toBe(true);
    const attached = h.tabs.find((candidate) => candidate.label === 'late-child')!;
    expect(attached.parentIncarnation).toBe(tabIncarnation(caller));
    expect(attached.group).toBe(2);
    expect(attached.pane).toBe('right');
    expect(h.tabs[h.managers.tab.activeTab]?.label).toBe(h.tab.label);
    expect(h.managers.tab.secondaryTabLabel).toBe('late-child');
    h.remote.dispose();
  });
});

// A bare entry record, for the helpers that read and settle one without a channel behind it.
function bareEntry(overrides: Partial<RemoteEntry> = {}): RemoteEntry {
  return {
    address: { address: 'user@devbox', destination: 'user@devbox', host: 'devbox' },
    channel: { attached: true },
    workspaceLabel: 'claude-2',
    settled: false,
    closed: false,
    resolveReady: vi.fn(),
    rejectReady: vi.fn(),
    ...overrides,
  } as unknown as RemoteEntry;
}

describe('settleEntryReady', () => {
  it('resolves once with the workspace and records its directory and home', () => {
    const entry = bareEntry();
    settleEntryReady(entry, { workspaceDir: '/srv/ws', home: '/home/user' });
    settleEntryReady(entry, { workspaceDir: '/srv/other' });
    expect(entry.resolveReady).toHaveBeenCalledTimes(1);
    expect(entry.resolveReady).toHaveBeenCalledWith('/srv/ws');
    expect(entry).toMatchObject({ settled: true, workspaceDir: '/srv/ws', home: '/home/user' });
  });

  it('rejects with the error it is given, and nothing settles it afterwards', () => {
    const entry = bareEntry();
    const error = new Error('no origin');
    settleEntryReady(entry, error);
    settleEntryReady(entry, { workspaceDir: '/srv/ws' });
    expect(entry.rejectReady).toHaveBeenCalledWith(error);
    expect(entry.resolveReady).not.toHaveBeenCalled();
    expect(entry.workspaceDir).toBeUndefined();
  });

  it('settles nothing on an entry that has already ended', () => {
    const entry = bareEntry({ closed: true });
    settleEntryReady(entry, new Error('late'));
    settleEntryReady(entry, { workspaceDir: '/srv/ws' });
    expect(entry.rejectReady).not.toHaveBeenCalled();
    expect(entry.resolveReady).not.toHaveBeenCalled();
    expect(entry.settled).toBe(false);
  });
});

describe('remoteCacheOwner', () => {
  it('names no owner until the workspace has landed', () => {
    expect(remoteCacheOwner(bareEntry())).toBeUndefined();
  });

  it('keys the cache by destination, workspace root, and workspace label', () => {
    expect(remoteCacheOwner(bareEntry({ workspaceDir: '/srv/ws' }))).toEqual({
      destination: 'user@devbox', workspaceRoot: '/srv/ws', workspaceLabel: 'claude-2',
    });
  });
});

describe('isUsableEntry', () => {
  it('accepts an open, attached entry whose workspace has landed', () => {
    expect(isUsableEntry(bareEntry({ workspaceDir: '/srv/ws' }))).toBe(true);
  });

  it.each([
    { state: 'ended', overrides: { workspaceDir: '/srv/ws', closed: true } },
    { state: 'detached', overrides: { workspaceDir: '/srv/ws', channel: { attached: false } } },
    { state: 'without a workspace', overrides: {} },
  ])('refuses an entry $state', ({ overrides }) => {
    expect(isUsableEntry(bareEntry(overrides as Partial<RemoteEntry>))).toBe(false);
  });
});
