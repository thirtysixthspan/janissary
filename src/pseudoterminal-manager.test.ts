import { describe, it, expect, vi, beforeEach } from 'vitest';
import { spawnPty } from './pty.js';
import { PseudoterminalManager } from './pseudoterminal-manager.js';
import { makeTab } from './tab/index.js';
import { messageBus } from './bus.js';
import type { Managers } from './managers.js';
import type { Tab } from './tab/types.js';
import type { WriteLease } from './harness/write-boundary.js';
import type { RemoteChannel } from './remote/channel/index.js';

// Mock spawnPty so tests never spawn a real process (mirrors controller.test.ts).
vi.mock('./pty.js');

function makeManagers(tabs: Tab[]): { managers: Managers } {
  const managers = {
    tab: {
      tabs,
      byLabel: (label: string) => tabs.find((t: Tab) => t.label === label),
      cwdOf: vi.fn(() => '/repo'),
    },
  } as unknown as Managers;
  return { managers };
}

// Take a boundary lease for `id` and type through the manager while it is held.
function holdTyping(manager: PseudoterminalManager, id: string, data = 'typed'): WriteLease {
  let lease: WriteLease | undefined;
  manager.boundary.acquire(id, (acquired) => { lease = acquired; });
  manager.humanInput(id, data);
  return lease!;
}

describe('PseudoterminalManager', () => {
  let capturedHandlers: { onData: (id: string, data: string) => void; onExit: (id: string, exitCode: number) => void } | null;
  let write: ReturnType<typeof vi.fn>;
  let resize: ReturnType<typeof vi.fn>;
  let kill: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    capturedHandlers = null;
    write = vi.fn();
    resize = vi.fn();
    kill = vi.fn();
    vi.mocked(spawnPty).mockReset();
    vi.mocked(spawnPty).mockImplementation((program, _command, _cwd, handlers) => {
      capturedHandlers = handlers;
      return { id: 'pty1', program, write, resize, kill };
    });
  });

  it('spawn registers the session and returns its id', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);

    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    expect(id).toBe('pty1');
    expect(manager.terminalsFor('main')).toEqual(['vim']);
    expect(vi.mocked(spawnPty)).toHaveBeenCalledWith(
      'vim', 'vim file.txt', '/repo', expect.anything(), 80, 24, expect.anything(), undefined,
      undefined,
    );
  });

  // The sandbox options carry no browser field at all: the profile denies the whole reserved port
  // band statically, so a `-b` spawn and a plain one are confined identically.
  it('builds the PTY sandbox options without any browser field', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);

    manager.spawn('main', 'claude', 'claude', '/repo', '/workspace', false, undefined);

    const options = vi.mocked(spawnPty).mock.calls[0]?.[6];
    expect(options).toMatchObject({ workspaceDir: '/workspace', offline: false });
    expect(options).not.toHaveProperty('browserPort');
  });

  it('resize changes the dimensions used for subsequently spawned PTYs', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);

    manager.resize(120, 40);
    manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    expect(vi.mocked(spawnPty)).toHaveBeenCalledWith(
      'vim', 'vim file.txt', '/repo', expect.anything(), 120, 40, expect.anything(), undefined,
      undefined,
    );
  });

  it('input forwards keystrokes to the matching PTY', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    manager.input(id, 'hello');

    expect(write).toHaveBeenCalledWith('hello');
  });

  it('input on an unknown id is a no-op', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    expect(() => manager.input('ghost', 'x')).not.toThrow();
  });

  it('resizeOne resizes the matching PTY', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    manager.resizeOne(id, 100, 30);

    expect(resize).toHaveBeenCalledWith(100, 30);
  });

  it('kill kills the matching PTY', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    manager.kill(id);

    expect(kill).toHaveBeenCalledTimes(1);
  });

  it('terminalsFor lists program names owned by a tab, empty for one with none', () => {
    const { managers } = makeManagers([makeTab('main', 'red'), makeTab('other', 'blue')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    expect(manager.terminalsFor('main')).toEqual(['vim']);
    expect(manager.terminalsFor('other')).toEqual([]);
  });

  it('terminalIdFor answers the id of a tab\'s own terminal, and nothing for a tab with none', () => {
    const { managers } = makeManagers([makeTab('main', 'red'), makeTab('other', 'blue')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('', 'zsh', '', '/repo');
    manager.adopt(id, 'main');

    expect(manager.terminalIdFor('main')).toBe(id);
    expect(manager.terminalIdFor('other')).toBeUndefined();
  });

  it('killTerminal kills the tab\'s PTY running that program', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    expect(manager.killTerminal('main', 'vim')).toBe(true);
    expect(kill).toHaveBeenCalledTimes(1);
  });

  it('killTerminal leaves another tab\'s PTY and a different program alone', () => {
    const { managers } = makeManagers([makeTab('main', 'red'), makeTab('other', 'blue')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    expect(manager.killTerminal('other', 'vim')).toBe(false);
    expect(manager.killTerminal('main', 'top')).toBe(false);
    expect(kill).not.toHaveBeenCalled();
  });

  it('killTerminal never matches a transport', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawnTransport('main', 'ssh', 'ssh host', '/repo', { onData: vi.fn(), onExit: vi.fn() });

    expect(manager.killTerminal('main', 'ssh')).toBe(false);
    expect(kill).not.toHaveBeenCalled();
  });

  // A plugin tab's label does not exist while its payload factory runs, so the terminal is spawned
  // against a stand-in and adopted afterwards. Adopting is what puts it under the ordinary per-tab
  // release walk, so a closed shell tab takes its zsh with it rather than needing its own teardown.
  it('adopt moves a session onto a tab label so closeTab reaches it', () => {
    const { managers } = makeManagers([makeTab('shell', 'red')]);
    const manager = new PseudoterminalManager(managers);

    const id = manager.spawn('', 'zsh', '', '/repo', undefined, undefined, undefined,
      { shell: '/bin/zsh', args: [] });
    manager.adopt(id, 'shell');

    expect(manager.terminalsFor('shell')).toEqual(['zsh']);
    manager.closeTab('shell');
    expect(kill).toHaveBeenCalledTimes(1);
  });

  it('adopt on an unknown id is a no-op', () => {
    const { managers } = makeManagers([makeTab('shell', 'red')]);
    const manager = new PseudoterminalManager(managers);

    expect(() => { manager.adopt('ghost', 'shell'); }).not.toThrow();
  });

  // Pty ids come from a plain counter, so a plugin holding one could enumerate them and learn which
  // other processes in the window are alive. `isRunningFor` is the scoped answer, and it reads the
  // owner from the registry rather than from a set tracked beside it — so it cannot answer for a tab
  // that has closed.
  it('isRunningFor answers only for a session one of the given labels owns', () => {
    const { managers } = makeManagers([makeTab('shell', 'red'), makeTab('main', 'blue')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawn('', 'zsh', '', '/repo', undefined, undefined, undefined, { shell: '/bin/zsh', args: [] });
    manager.adopt('pty1', 'shell');

    expect(manager.isRunningFor('pty1', ['shell'])).toBe(true);
    expect(manager.isRunningFor('pty1', ['shell', 'shell2'])).toBe(true);
    expect(manager.isRunningFor('pty1', ['main'])).toBe(false);
    expect(manager.isRunningFor('pty1', [])).toBe(false);
    expect(manager.isRunningFor('ghost', ['shell'])).toBe(false);
  });

  it('isRunningFor stops answering once closeTab has reaped the session', () => {
    const { managers } = makeManagers([makeTab('shell', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('shell', 'zsh', '', '/repo');

    expect(manager.isRunningFor(id, ['shell'])).toBe(true);
    manager.closeTab('shell');

    // The plugin tab still holds the payload of the shell that just exited, and this is how it finds
    // out. A tracked set beside the tab manager would have to be pruned here to say the same thing.
    expect(manager.isRunningFor(id, ['shell'])).toBe(false);
  });

  it('ownerOf names the tab that owns a spawned or remote-registered process', () => {
    const { managers } = makeManagers([makeTab('main', 'red'), makeTab('remote', 'blue')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    const channel = { attach: vi.fn(), send: vi.fn() };
    const remoteId = manager.registerRemotePty(
      'remote', channel as unknown as RemoteChannel, { program: 'claude', command: 'claude' }, 'rpty7',
    );

    expect(manager.ownerOf(id)).toBe('main');
    expect(manager.ownerOf(remoteId)).toBe('remote');
    expect(manager.ownerOf('ghost')).toBeUndefined();
  });

  it('ownerOf answers nothing for a transport or for a session closeTab has reaped', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const transport = manager.spawnTransport('main', 'ssh', 'ssh host', '/repo', { onData: vi.fn(), onExit: vi.fn() });
    expect(manager.ownerOf(transport.id)).toBeUndefined();

    vi.mocked(spawnPty).mockImplementationOnce((program) => ({ id: 'pty2', program, write, resize, kill }));
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    expect(manager.ownerOf(id)).toBe('main');
    manager.closeTab('main');
    expect(manager.ownerOf(id)).toBeUndefined();
  });

  it('closeTab kills and forgets only the PTYs owned by that tab', () => {
    const { managers } = makeManagers([makeTab('main', 'red'), makeTab('other', 'blue')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    const otherKill = vi.fn();
    vi.mocked(spawnPty).mockImplementationOnce((program, _c, _cwd, handlers) => {
      capturedHandlers = handlers;
      return { id: 'pty2', program, write: vi.fn(), resize: vi.fn(), kill: otherKill };
    });
    manager.spawn('other', 'top', 'top', '/repo');

    manager.closeTab('main');

    expect(kill).toHaveBeenCalledTimes(1);
    expect(otherKill).not.toHaveBeenCalled();
    expect(manager.terminalsFor('main')).toEqual([]);
    expect(manager.terminalsFor('other')).toEqual(['top']);
  });

  it('closeAll kills every PTY and clears the registry', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    manager.closeAll();

    expect(kill).toHaveBeenCalledTimes(1);
    expect(manager.terminalsFor('main')).toEqual([]);
  });

  it.each(['closeTab', 'closeAll'] as const)('%s leaves remote-owned transports to remote teardown', (method) => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    managers.remote = { get: vi.fn(() => ({ ptyId: 'pty1' })) } as unknown as Managers['remote'];
    const manager = new PseudoterminalManager(managers);
    manager.spawnTransport('main', 'ssh', 'ssh host', '/repo', { onData: vi.fn(), onExit: vi.fn() });
    manager[method]('main');
    expect(kill).not.toHaveBeenCalled();
    manager.input('pty1', 'shutdown');
    expect(write).toHaveBeenCalledWith('shutdown');
    vi.mocked(managers.remote.get).mockReturnValue(undefined);
    manager.closeAll();
    expect(kill).toHaveBeenCalledOnce();
  });

  // Every path that ends a session drops the channel from `RemoteManager`'s table before closing its
  // tabs, so the lookup above answers "not a transport" exactly while the shutdown drain is running.
  // Killing the ssh PTY there discarded the shutdown frame that stops the far side's work.
  it('closeTab leaves a transport alive even once its channel has left the remote table', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    managers.remote = { get: vi.fn() } as unknown as Managers['remote'];
    const manager = new PseudoterminalManager(managers);
    manager.spawnTransport('main', 'ssh', 'ssh host', '/repo', { onData: vi.fn(), onExit: vi.fn() });

    manager.closeTab('main');

    expect(kill).not.toHaveBeenCalled();
    manager.input('pty1', 'shutdown');
    expect(write).toHaveBeenCalledWith('shutdown');
  });

  it('routes a transport\'s keystrokes through its input handler instead of the PTY', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const onInput = vi.fn();
    manager.spawnTransport('main', 'ssh', 'ssh host', '/repo', { onData: vi.fn(), onExit: vi.fn(), onInput });

    manager.input('pty1', 'y');

    expect(onInput).toHaveBeenCalledWith('y');
    expect(write).not.toHaveBeenCalled();
  });

  it('writes a transport\'s keystrokes to the PTY when it has no input handler', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    manager.spawnTransport('main', 'ssh', 'ssh host', '/repo', { onData: vi.fn(), onExit: vi.fn() });

    manager.input('pty1', 'password\r');

    expect(write).toHaveBeenCalledWith('password\r');
  });

  it('closeTab still kills the tab\'s own PTYs while leaving its transport', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    managers.remote = { get: vi.fn() } as unknown as Managers['remote'];
    const manager = new PseudoterminalManager(managers);
    const harnessKill = vi.fn();
    vi.mocked(spawnPty).mockImplementationOnce((program, _command, _cwd, _handlers) => (
      { id: 'pty-harness', program, write, resize, kill: harnessKill }
    ));
    manager.spawn('main', 'claude', 'claude', '/repo');
    manager.spawnTransport('main', 'ssh', 'ssh host', '/repo', { onData: vi.fn(), onExit: vi.fn() });

    manager.closeTab('main');

    expect(harnessKill).toHaveBeenCalledOnce();
    expect(kill).not.toHaveBeenCalled();
  });

  it('handleExit updates an inline terminal card log entry', () => {
    const tab = makeTab('main', 'red');
    const { managers } = makeManagers([tab]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    tab.log = [{ input: 'vim file.txt', output: '', terminal: { ptyId: id, program: 'vim', status: 'running' } }];

    capturedHandlers!.onExit(id, 1);

    expect(tab.log[0].terminal).toEqual({ ptyId: id, program: 'vim', status: 'exited', exitCode: 1 });
  });

  it('handleExit reports the terminal card rewrite as entry:updated, not as a new entry', () => {
    const tab = makeTab('main', 'red');
    const { managers } = makeManagers([tab]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    tab.log = [{ input: 'vim file.txt', output: '', terminal: { ptyId: id, program: 'vim', status: 'running' } }];
    const emit = vi.spyOn(messageBus, 'emit');

    capturedHandlers!.onExit(id, 0);

    expect(emit).toHaveBeenCalledWith('transcript', { type: 'entry:updated', tabLabel: 'main', tab });
    expect(emit).not.toHaveBeenCalledWith('transcript', expect.objectContaining({ type: 'entry:appended' }));
    emit.mockRestore();
  });

  it('handleExit on an already-removed PTY does not touch tab logs', () => {
    const tab = makeTab('main', 'red');
    const { managers } = makeManagers([tab]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    manager.kill(id);
    manager.closeTab('main');
    tab.log = [{ input: 'vim file.txt', output: '', terminal: { ptyId: id, program: 'vim', status: 'running' } }];

    capturedHandlers!.onExit(id, 0);

    expect(tab.log[0].terminal?.status).toBe('running');
  });

  it('humanInput writes straight through when no automated write holds the PTY', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');

    manager.humanInput(id, 'hello');

    expect(write).toHaveBeenCalledWith('hello');
  });

  it('humanInput holds typing while a lease is held and replays it on release', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    let lease: WriteLease | undefined;
    manager.boundary.acquire(id, (acquired) => { lease = acquired; });

    manager.humanInput(id, 'typed');
    expect(write).not.toHaveBeenCalled();

    lease!.release();
    expect(write).toHaveBeenCalledWith('typed');
  });

  it('humanInput raises human-input while held and does not raise again on replay', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    let lease: WriteLease | undefined;
    manager.boundary.acquire(id, (acquired) => { lease = acquired; });
    const seen: Array<{ type: 'human-input'; id: string; data: string }> = [];
    const subscription = messageBus.on('pty', 'human-input', (event) => {
      if (event.type === 'human-input') seen.push(event);
    });

    try {
      manager.humanInput(id, 'typed');

      expect(seen).toEqual([{ type: 'human-input', id, data: 'typed' }]);
      expect(write).not.toHaveBeenCalled();

      lease!.release();

      expect(write).toHaveBeenCalledWith('typed');
      expect(seen).toEqual([{ type: 'human-input', id, data: 'typed' }]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('humanInput raises human-input exactly once when written straight through, and the raw path raises nothing', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    const seen: Array<{ type: 'human-input'; id: string; data: string }> = [];
    const subscription = messageBus.on('pty', 'human-input', (event) => {
      if (event.type === 'human-input') seen.push(event);
    });

    try {
      manager.humanInput(id, 'hello');

      expect(seen).toEqual([{ type: 'human-input', id, data: 'hello' }]);
      expect(write).toHaveBeenCalledWith('hello');

      manager.input(id, 'raw');

      expect(write).toHaveBeenCalledWith('raw');
      expect(seen).toEqual([{ type: 'human-input', id, data: 'hello' }]);
    } finally {
      subscription.unsubscribe();
    }
  });

  const invalidators: Array<[string, (manager: PseudoterminalManager, id: string) => void]> = [
    ['kill', (manager, id) => { manager.kill(id); }],
    ['closeTab', (manager) => { manager.closeTab('main'); }],
    ['closeAll', (manager) => { manager.closeAll(); }],
    ['handleExit', (_manager, id) => { capturedHandlers!.onExit(id, 0); }],
  ];

  it.each(invalidators)('%s invalidates the boundary so held typing is not replayed', (_name, invalidate) => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    const lease = holdTyping(manager, id);

    invalidate(manager, id);

    expect(manager.boundary.owns(lease)).toBe(false);

    lease.release();

    expect(write).not.toHaveBeenCalledWith('typed');
    expect(manager.boundary.hold(id, 'after')).toBe(false);
  });

  it('registerRemotePty invalidates a replaced PTY so held typing never reaches the replacement', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    const lease = holdTyping(manager, id);
    const channel = { attach: vi.fn(), send: vi.fn() };

    manager.registerRemotePty(
      'main', channel as unknown as RemoteChannel,
      { program: 'claude', command: 'claude' }, id,
    );

    expect(manager.boundary.owns(lease)).toBe(false);

    lease.release();

    expect(channel.send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'input', data: 'typed' }));
    expect(manager.boundary.hold(id, 'after')).toBe(false);
  });

  it('writes typing for a replaced PTY straight through while the stale lease is still outstanding', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const manager = new PseudoterminalManager(managers);
    const id = manager.spawn('main', 'vim', 'vim file.txt', '/repo');
    let lease: WriteLease | undefined;
    manager.boundary.acquire(id, (acquired) => { lease = acquired; });
    const channel = { attach: vi.fn(), send: vi.fn<(frame: { type: string }) => void>() };
    manager.registerRemotePty(
      'main', channel as unknown as RemoteChannel,
      { program: 'claude', command: 'claude' }, id,
    );

    manager.humanInput(id, 'fresh');

    const inputs = (): Array<{ type: string }> => channel.send.mock.calls
      .map(([frame]) => frame)
      .filter((frame) => frame.type === 'input');
    expect(inputs()).toEqual([{ type: 'input', id, data: 'fresh' }]);

    lease!.release();

    expect(inputs()).toEqual([{ type: 'input', id, data: 'fresh' }]);
  });
});
