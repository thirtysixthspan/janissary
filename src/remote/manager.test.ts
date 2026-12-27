import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RemoteManager, type RemoteLaunchHandlers } from './manager.js';
import { remoteCaptureCommand, remoteServeCommand } from './entry-factory.js';
import { parseRemoteAddress, type RemoteAddress } from './address.js';
import { decodeFrame, encodeFrame, encodeHandshake, HANDSHAKE_SENTINEL, REMOTE_PROTOCOL_VERSION } from './protocol.js';
import type { ClientFrame, ServerFrame } from './protocol-frames.js';
import type { RemoteChannel } from './channel/index.js';
import { createRemotePtySession } from './pty-session.js';
import { Questions } from '../questions.js';
import { notify } from '../notifications/index.js';
import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import { clearRemoteFileCacheForWorkspace } from '../file-navigator/remote/file-cache.js';
import { REMOTE_SHUTDOWN_DRAIN_MS } from './shutdown-drain.js';
import { isEstablished } from './attach.js';

vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));
vi.mock('../file-navigator/remote/file-cache.js', () => ({ clearRemoteFileCacheForWorkspace: vi.fn() }));

function address(token: string): RemoteAddress {
  const parsed = parseRemoteAddress(token);
  if ('error' in parsed) throw new Error(parsed.error);
  return parsed;
}

function savedAddress(token: string, fields: Partial<RemoteAddress>): RemoteAddress {
  return { ...address(token), ...fields };
}

describe('remoteServeCommand', () => {
  it('runs remote-serve through an interactive shell so rc-file PATH setup applies', () => {
    expect(remoteServeCommand(address('devbox'))).toBe(`ssh -t devbox '$SHELL -ic "janus remote-serve"'`);
  });

  it('puts the remote path inside the interactive shell command', () => {
    expect(remoteServeCommand(address('devbox:/srv/proj')))
      .toBe(`ssh -t devbox '$SHELL -ic "janus remote-serve /srv/proj"'`);
  });

  it('keeps the user@host destination outside the quoted command, as ssh\'s own argument', () => {
    expect(remoteServeCommand(address('admin@devbox')))
      .toBe(`ssh -t admin@devbox '$SHELL -ic "janus remote-serve"'`);
  });

  // Single quotes, so the local `$SHELL -lc` that spawnPty builds cannot expand `$SHELL` before ssh
  // sees it: the expansion has to happen on the remote, where the user's own shell is.
  it('leaves $SHELL single-quoted for the remote to expand', () => {
    expect(remoteServeCommand(address('devbox'))).toContain(`'$SHELL -ic`);
  });

  // The inner double quotes are consumed by the remote login shell, so the interactive shell parses
  // `~/dev/proj` unquoted and expands it — as it did before the wrapper existed.
  it('leaves a home-relative path unquoted inside the inner command so the remote expands it', () => {
    expect(remoteServeCommand(address('admin@devbox:~/dev/proj')))
      .toBe(`ssh -t admin@devbox '$SHELL -ic "janus remote-serve ~/dev/proj"'`);
  });

  it('adds a saved port among the ssh options before the destination and keeps the path', () => {
    expect(remoteServeCommand(savedAddress('devbox:/srv/proj', { port: 2222, hostName: 'devbox' })))
      .toBe(`ssh -p 2222 -t -- devbox '$SHELL -ic "janus remote-serve /srv/proj"'`);
  });

  it('puts -- before a saved destination beginning with a hyphen when no port is present', () => {
    expect(remoteServeCommand(savedAddress('-devbox', { hostName: '-devbox' })))
      .toBe(`ssh -t -- -devbox '$SHELL -ic "janus remote-serve"'`);
  });
});

describe('remoteCaptureCommand', () => {
  it('disables interactive SSH authentication while retaining the remote shell command', () => {
    expect(remoteCaptureCommand(address('devbox:/srv/proj')))
      .toBe(`ssh -o BatchMode=yes -o NumberOfPasswordPrompts=0 -o ConnectTimeout=10 -t devbox '$SHELL -ic "janus remote-serve /srv/proj"'`);
  });

  it('uses the remote login-directory project lookup for a pathless agent target', () => {
    expect(remoteCaptureCommand(address('build-box')))
      .toBe(`ssh -o BatchMode=yes -o NumberOfPasswordPrompts=0 -o ConnectTimeout=10 -t build-box '$SHELL -ic "janus remote-serve"'`);
  });

  it('keeps the capture flags and adds a saved port before the destination', () => {
    expect(remoteCaptureCommand(savedAddress('devbox:/srv/proj', { port: 2222, hostName: 'devbox' })))
      .toBe(`ssh -o BatchMode=yes -o NumberOfPasswordPrompts=0 -o ConnectTimeout=10 -p 2222 -t -- devbox '$SHELL -ic "janus remote-serve /srv/proj"'`);
  });
});

function managerHarness(
  ready = true, session?: string, nonInteractive = false,
  handshake = encodeHandshake(session), addr = address('devbox'),
) {
  let transport: { onData: (data: string) => void; onExit: () => void } | undefined;
  const kill = vi.fn();
  const write = vi.fn();
  const reassignTransports = vi.fn();
  const closeTab = vi.fn();
  const dropSession = vi.fn();
  const spawnTransport = vi.fn((_label, _program, _command, _cwd, handlers) => {
    transport = handlers;
    return { id: 'ssh1', program: 'ssh', write, resize: vi.fn(), kill };
  });
  const managers = {
    pty: {
      spawnTransport,
      reassignTransports,
    },
    models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) },
    sessions: { dropSession },
    tab: {
      findIndex: vi.fn(() => -1),
      closeTab,
      tabs: [],
      byLabel: vi.fn(),
      cur: () => ({ label: 'creator' }),
    },
  } as unknown as Managers;
  const remote = new RemoteManager(managers);
  const handlers: RemoteLaunchHandlers = { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn(), onNameRefused: vi.fn() };
  remote.create('creator', addr, '/local', handlers, undefined, { nonInteractive });
  transport?.onData(`${handshake}\n`);
  if (ready) transport?.onData(`${encodeFrame({ type: 'workspace-ready', dir: '/remote/ws' })}\n`);
  return { remote, handlers, kill, write, reassignTransports, closeTab, dropSession, spawnTransport, transport: () => transport };
}

describe('RemoteManager shared channels', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  it('notifies when a remote launch rejects a mismatched protocol version', () => {
    const version = 999;
    const h = managerHarness(false, undefined, false,
      `__JANUS_REMOTE__ ${JSON.stringify({ version })}`);

    expect(notify).toHaveBeenCalledWith(
      expect.anything(), 'launch-refused', 'creator',
      expect.stringContaining(`Remote janissary speaks protocol version ${version}`),
    );
    expect(notify).toHaveBeenCalledTimes(1);
    h.remote.dispose();
  });

  it('notifies when a remote launch refuses an old Node version', () => {
    const refusal = 'Remote Node.js is 24.9.0. Update it to 24.10.0 or later.';
    const h = managerHarness(false, undefined, false,
      `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: REMOTE_PROTOCOL_VERSION, refusal })}`);

    expect(notify).toHaveBeenCalledWith(expect.anything(), 'launch-refused', 'creator', refusal);
    expect(notify).toHaveBeenCalledTimes(1);
    h.remote.dispose();
  });

  it('notifies when a remote launch refuses in unfamiliar wording', () => {
    const refusal = 'This host cannot serve a launch today.';
    const h = managerHarness(false, undefined, false,
      `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: REMOTE_PROTOCOL_VERSION, refusal })}`);

    expect(notify).toHaveBeenCalledWith(expect.anything(), 'launch-refused', 'creator', refusal);
    expect(notify).toHaveBeenCalledTimes(1);
    h.remote.dispose();
  });

  it('does not notify for an unrelated SSH connection failure', () => {
    const h = managerHarness(false);
    vi.clearAllMocks();
    h.transport()?.onExit();

    expect(notify).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  // A channel provisions once, so the one `workspace-ready` it hears is the one that settles it.
  it('exposes the remote home reported by workspace-ready', () => {
    const h = managerHarness(false);
    h.transport()?.onData(`${encodeFrame({ type: 'workspace-ready', dir: '/remote/ws', home: '/home/remote' })}\n`);
    expect(h.remote.homeOf('creator')).toBe('/home/remote');
    h.remote.dispose();
  });

  it('uses batch-mode SSH for run-owned host overrides without changing shell launches', () => {
    const h = managerHarness(false, undefined, true);
    expect(h.spawnTransport).toHaveBeenCalledWith(
      'creator', 'ssh', expect.stringContaining('BatchMode=yes'), '/local', expect.any(Object),
    );
    h.remote.dispose();
  });

  it('promotes the live launch label only to a tab on the same workspace', () => {
    const h = managerHarness();
    h.remote.attach('shell', 'creator');

    expect(h.remote.promoteLaunchLabel('creator', 'shell')).toBe(true);
    expect(h.remote.entryOf('shell')?.launchLabel).toBe('shell');
    expect(h.remote.workspaceLabelOf('shell')).toBe('creator');
    expect(h.remote.promoteLaunchLabel('creator', 'missing')).toBe(false);
    h.remote.dispose();
  });

  it('keeps an ephemeral agent reference after the last tab releases its shared workspace', async () => {
    const h = managerHarness();
    const release = h.remote.acquireAgentLease('creator', 'run-1');

    h.remote.release('creator');

    expect(h.write.mock.calls.join('')).not.toContain('"type":"shutdown"');
    await release();
    expect(h.write.mock.calls.join('')).toContain('"type":"shutdown"');
  });

  it('closes an orphaned run-only channel during manager disposal', () => {
    const h = managerHarness();
    h.remote.acquireAgentLease('creator', 'run-1');
    h.remote.release('creator');

    h.remote.dispose();

    expect(h.write.mock.calls.join('')).toContain('"type":"shutdown"');
  });

  it('retains joined tabs and cached files when an established peer transport drops', () => {
    vi.useFakeTimers();
    const h = managerHarness(true, '12345678-1234-1234-1234-123456789abc');
    h.remote.attach('joined', 'creator');
    const channel = h.remote.get('creator');
    h.transport()?.onExit();
    expect(h.remote.get('joined')).toBe(channel);
    expect(h.remote.workspaceOf('joined')).toBe('/remote/ws');
    expect(h.handlers.onClosed).not.toHaveBeenCalled();
    expect(clearRemoteFileCacheForWorkspace).not.toHaveBeenCalled();
    h.remote.dispose();
  });

  it('detaches survivors before callbacks after creator release and repeated exit', () => {
    const h = managerHarness();
    const onClosed = vi.fn(() => {
      expect(h.remote.get('joined')).toBeUndefined();
      expect(h.remote.release('joined')).toBe(false);
      h.transport()?.onExit();
    });
    h.remote.attach('joined', 'creator', { onReady: vi.fn(), onFailed: vi.fn(), onClosed });
    h.remote.release('creator');
    h.transport()?.onExit();
    h.transport()?.onExit();
    expect(onClosed).toHaveBeenCalledOnce();
    expect(h.handlers.onClosed).not.toHaveBeenCalled();
    expect(h.remote.readyOf('joined')).toBeUndefined();
    expect(h.remote.addressOf('joined')).toBeUndefined();
    expect(h.remote.transcriptSource('joined')).toBeUndefined();
    expect(clearRemoteFileCacheForWorkspace).toHaveBeenCalledExactlyOnceWith({
      destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator',
    });
    expect(notify).toHaveBeenCalledWith(expect.anything(), 'remote-session-terminated', 'joined', expect.any(String));
  });

  it('keeps readiness and teardown on the old entry after creator-label reuse', async () => {
    const h = managerHarness(false);
    const oldTransport = h.transport();
    h.remote.attach('joined', 'creator');
    const oldReady = h.remote.readyOf('joined');
    h.remote.release('creator');
    const replacementHandlers = { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() };
    const replacement = h.remote.create('creator', address('otherhost'), '/local', replacementHandlers);
    oldTransport?.onData(`${encodeFrame({ type: 'workspace-ready', dir: '/old/ws' })}\n`);
    await expect(oldReady).resolves.toBe('/old/ws');
    expect(h.remote.workspaceOf('creator')).toBeUndefined();
    expect(h.handlers.onReady).not.toHaveBeenCalled();
    oldTransport?.onExit();
    oldTransport?.onExit();
    expect(h.remote.get('joined')).toBeUndefined();
    expect(h.remote.get('creator')).toBe(replacement);
    expect(replacementHandlers.onClosed).not.toHaveBeenCalled();
    h.transport()?.onData(`${encodeHandshake()}\n${encodeFrame({ type: 'workspace-ready', dir: '/new/ws' })}\n`);
    await expect(h.remote.readyOf('creator')).resolves.toBe('/new/ws');
  });

  it.each(['workspace failure', 'protocol error'])('isolates %s after creator-label reuse', async (failure) => {
    const h = managerHarness(false);
    const oldTransport = h.transport();
    h.remote.attach('joined', 'creator');
    const oldReady = h.remote.readyOf('joined');
    h.remote.release('creator');
    const replacementHandlers = { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() };
    h.remote.create('creator', address('otherhost'), '/local', replacementHandlers);
    // A frame outside the union, not a line that simply is not one: far-side output the remote
    // printed rather than framed is ignored now, so it would fault nothing to isolate.
    oldTransport?.onData(failure === 'workspace failure'
      ? `${encodeFrame({ type: 'workspace-failed', message: 'provision failed' })}\n`
      : `${JSON.stringify({ type: 'exec', id: 'r1' })}\n`);
    await expect(oldReady).rejects.toThrow();
    expect(h.handlers.onFailed).not.toHaveBeenCalled();
    expect(replacementHandlers.onFailed).not.toHaveBeenCalled();
    h.transport()?.onData(`${encodeHandshake()}\n${encodeFrame({ type: 'workspace-ready', dir: '/new/ws' })}\n`);
    await expect(h.remote.readyOf('creator')).resolves.toBe('/new/ws');
  });

  it('settles readiness and reaches onNameRefused, not onFailed, on a name-in-use answer', async () => {
    const h = managerHarness(false);
    const ready = h.remote.readyOf('creator');
    h.transport()?.onData(`${encodeFrame({ type: 'name-in-use', label: 'creator' })}\n`);
    await expect(ready).rejects.toThrow('"creator" is in use on devbox');
    expect(h.handlers.onNameRefused).toHaveBeenCalledWith({ type: 'name-in-use', label: 'creator' });
    expect(h.handlers.onFailed).not.toHaveBeenCalled();
    h.remote.release('creator');
    expect(h.handlers.onClosed).not.toHaveBeenCalled();
  });

  // The far side answers every refusal with `workspace-failed`. Once the workspace is ready that frame
  // is one turned-away request, not a failed launch, so it must not reach the handler that closes the tab.
  it('reports a refusal after workspace-ready and keeps the tab and channel open', () => {
    const h = managerHarness();
    const channel = h.remote.get('creator');
    h.transport()?.onData(`${encodeFrame({ type: 'workspace-failed', message: 'Unexpected remote frame "capture-request".' })}\n`);
    expect(h.handlers.onFailed).not.toHaveBeenCalled();
    expect(h.handlers.onClosed).not.toHaveBeenCalled();
    expect(h.closeTab).not.toHaveBeenCalled();
    expect(h.kill).not.toHaveBeenCalled();
    expect(h.remote.get('creator')).toBe(channel);
    expect(h.remote.workspaceOf('creator')).toBe('/remote/ws');
    expect(notify).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'remote-refused', 'creator',
      'Remote janus on devbox refused a request: Unexpected remote frame "capture-request".');
  });

  it('reports a post-ready refusal on a surviving joined tab once the creator is released', () => {
    const h = managerHarness();
    h.remote.attach('joined', 'creator');
    h.remote.release('creator');
    h.transport()?.onData(`${encodeFrame({ type: 'workspace-failed', message: 'No remote workspace has been provisioned.' })}\n`);
    expect(notify).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'remote-refused', 'joined', expect.stringContaining('devbox'));
    expect(h.remote.get('joined')).toBeDefined();
  });

  it('still fails the launch on a refusal before workspace-ready, without a refusal report', async () => {
    const h = managerHarness(false);
    const ready = h.remote.readyOf('creator');
    h.transport()?.onData(`${encodeFrame({ type: 'workspace-failed', message: 'provision failed' })}\n`);
    await expect(ready).rejects.toThrow('provision failed');
    expect(h.handlers.onFailed).toHaveBeenCalledExactlyOnceWith('provision failed');
    expect(notify).not.toHaveBeenCalled();
  });

  it('hands a removed leftover\'s path to onReady', () => {
    const h = managerHarness(false);
    h.transport()?.onData(`${encodeFrame({ type: 'workspace-ready', dir: '/remote/ws', cleaned: '/remote/ws' })}\n`);
    expect(h.handlers.onReady).toHaveBeenCalledWith('/remote/ws', undefined, '/remote/ws', undefined);
  });

  it('settles readiness and clears the cache once on final-owner release', async () => {
    const h = managerHarness(false);
    const ready = h.remote.readyOf('creator');
    h.remote.release('creator');
    await expect(ready).rejects.toThrow('ended before its workspace was ready');
    h.transport()?.onExit();
    expect(clearRemoteFileCacheForWorkspace).not.toHaveBeenCalled();
    expect(h.kill).not.toHaveBeenCalled();
    expect(h.handlers.onClosed).not.toHaveBeenCalled();
  });

  // What the metadata row's attach control is offered from. Read off the channel rather than
  // marked onto the tab, so it cannot report a recovery that has already finished.
  it('reports a remote channel as connected only while its transport is live', () => {
    const h = managerHarness(true);
    expect(h.remote.connectedOf('creator')).toBe(true);
    h.transport()?.onExit();
    expect(h.remote.connectedOf('creator')).toBe(false);
  });

  it('reports a channel mid-backoff as reconnecting and a healthy one as not', () => {
    vi.useFakeTimers();
    const h = managerHarness(true, '12345678-1234-1234-1234-123456789abc');
    expect(h.remote.reconnectingOf('creator')).toBe(false);
    expect(h.remote.reconnectingOf('nothing-here')).toBe(false);
    h.transport()?.onExit();
    expect(h.remote.reconnectingOf('creator')).toBe(true);
    h.remote.dispose();
  });

  // The `connect` callback closes over the resolved address, so the initial transport and an Attach
  // retry after a drop build the very same ssh command — port, saved-name separator, and path alike.
  it('uses the same resolved port and path on the initial connection and an Attach retry', () => {
    vi.useFakeTimers();
    const session = '12345678-1234-1234-1234-123456789abc';
    const resolved = savedAddress('devbox:/srv/proj', { port: 2222, hostName: 'devbox' });
    const h = managerHarness(true, session, false, encodeHandshake(session), resolved);
    const initialCommand = h.spawnTransport.mock.calls[0]?.[2] as string;
    const expected = `ssh -p 2222 -t -- devbox '$SHELL -ic "janus remote-serve /srv/proj"'`;
    expect(h.spawnTransport.mock.calls[0]?.[1]).toBe('ssh');
    expect(initialCommand).toBe(expected);
    h.transport()?.onExit();
    vi.advanceTimersByTime(250);
    expect(h.spawnTransport).toHaveBeenCalledTimes(2);
    expect(h.spawnTransport.mock.calls[1]?.[2] as string).toBe(initialCommand);
    h.remote.dispose();
  });

  it('aliases a joined tab onto the existing channel and readiness', async () => {
    const h = managerHarness();
    expect(h.remote.attach('joined', 'creator')).toBe(true);
    expect(h.remote.get('joined')).toBe(h.remote.get('creator'));
    expect(h.remote.workspaceLabelOf('joined')).toBe('creator');
    await expect(h.remote.readyOf('joined')).resolves.toBe('/remote/ws');
  });

  it('keeps the channel after the creator releases and closes it after the last release', () => {
    vi.useFakeTimers();
    const h = managerHarness();
    h.remote.attach('joined', 'creator');
    expect(h.remote.release('creator')).toBe(true);
    expect(h.kill).not.toHaveBeenCalled();
    expect(h.reassignTransports).toHaveBeenCalledWith('creator', 'joined');
    expect(h.remote.get('joined')).toBeDefined();
    h.remote.release('joined');
    vi.advanceTimersByTime(REMOTE_SHUTDOWN_DRAIN_MS);
    expect(h.kill).toHaveBeenCalledOnce();
  });

  it('drains a shutdown frame before killing the transport on the last release', () => {
    vi.useFakeTimers();
    const h = managerHarness();
    h.remote.release('creator');
    const shutdownIndex = h.write.mock.calls.findIndex(([data]: [string]) => data.includes('"type":"shutdown"'));
    expect(shutdownIndex).toBeGreaterThanOrEqual(0);
    expect(h.kill).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REMOTE_SHUTDOWN_DRAIN_MS);
    expect(h.kill).toHaveBeenCalledOnce();
    expect(h.kill.mock.invocationCallOrder[0]).toBeGreaterThan(h.write.mock.invocationCallOrder[shutdownIndex]);
  });

  // The session record outlives a launch so it can be attached or ended — but not outlive the
  // session itself. Without the drop, a closed harness leaves a detached row behind a peer that was
  // actually shut down, and the same session reads as two lines in the list.
  it('drops the session record when the last release ends the channel', () => {
    const h = managerHarness(true, '12345678-1234-1234-1234-123456789abc');
    h.remote.release('creator');
    expect(h.dropSession).toHaveBeenCalledWith('12345678-1234-1234-1234-123456789abc');
  });

  it('drops no record when the channel was never given a session id', () => {
    const h = managerHarness();
    h.remote.release('creator');
    expect(h.dropSession).not.toHaveBeenCalled();
  });

  it('drops the session record on an explicit close', () => {
    const h = managerHarness(true, '12345678-1234-1234-1234-123456789abc');
    h.remote.close('creator');
    expect(h.dropSession).toHaveBeenCalledWith('12345678-1234-1234-1234-123456789abc');
  });

  it('drains a shutdown frame before killing every transport on closeAll', () => {
    vi.useFakeTimers();
    const h = managerHarness();
    h.remote.closeAll();
    const shutdownIndex = h.write.mock.calls.findIndex(([data]: [string]) => data.includes('"type":"shutdown"'));
    expect(shutdownIndex).toBeGreaterThanOrEqual(0);
    expect(h.kill).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REMOTE_SHUTDOWN_DRAIN_MS);
    expect(h.kill).toHaveBeenCalledOnce();
    expect(h.kill.mock.invocationCallOrder[0]).toBeGreaterThan(h.write.mock.invocationCallOrder[shutdownIndex]);
  });

  it('notifies every registered owner once when the transport drops', () => {
    const h = managerHarness();
    const joinedHandlers: RemoteLaunchHandlers = {
      onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn(),
    };
    h.remote.attach('joined', 'creator', joinedHandlers);
    h.transport()?.onExit();
    expect(h.handlers.onClosed).toHaveBeenCalledOnce();
    expect(joinedHandlers.onClosed).toHaveBeenCalledOnce();
    expect(h.remote.get('creator')).toBeUndefined();
    expect(h.remote.get('joined')).toBeUndefined();
  });

  // `connections close ssh:<id>` is the user ending the session, not something that happened to it,
  // so the tabs go rather than sitting open in an exited state and the feed records nothing.
  it('closes every tab on the channel without announcing an ended session', () => {
    const h = managerHarness(true, '12345678-1234-1234-1234-123456789abc');
    const joinedHandlers: RemoteLaunchHandlers = { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() };
    h.remote.attach('joined', 'creator', joinedHandlers);
    expect(h.remote.close('creator')).toBe(true);
    expect(notify).not.toHaveBeenCalled();
    expect(h.handlers.onClosed).toHaveBeenCalledOnce();
    expect(joinedHandlers.onClosed).toHaveBeenCalledOnce();
    expect(h.remote.get('creator')).toBeUndefined();
    expect(h.remote.get('joined')).toBeUndefined();
  });

  // The sessions list has to notice a launch, a workspace arriving, a process starting, a join, and
  // a release on its own. Waiting for Refresh made an open list look live while saying nothing, and
  // a session launched with the tab shut was never recorded at all.
  it('signals the sessions channel at every move of the live set', () => {
    let signals = 0;
    const subscription = messageBus.on('sessions', 'changed', () => { signals += 1; });
    try {
      const h = managerHarness(false);
      const afterOpen = signals;
      expect(afterOpen).toBeGreaterThan(0);

      h.transport()?.onData(`${encodeFrame({ type: 'workspace-ready', dir: '/remote/ws' })}\n`);
      const afterReady = signals;
      expect(afterReady).toBeGreaterThan(afterOpen);

      h.remote.get('creator')?.send({
        type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude',
        mode: 'pty', harness: 'claude', cols: 80, rows: 24,
      });
      const afterSpawn = signals;
      expect(afterSpawn).toBeGreaterThan(afterReady);

      h.remote.attach('joined', 'creator');
      const afterAttach = signals;
      expect(afterAttach).toBeGreaterThan(afterSpawn);

      h.remote.release('joined');
      expect(signals).toBeGreaterThan(afterAttach);
    } finally {
      subscription.unsubscribe();
    }
  });

  // The opposite of `detach`: an explicit close finishes the peer off instead of parking it.
  it('drains a shutdown frame on an explicit close before killing the transport', () => {
    vi.useFakeTimers();
    const h = managerHarness(true, '12345678-1234-1234-1234-123456789abc');
    h.remote.close('creator');
    const shutdownIndex = h.write.mock.calls.findIndex(([data]: [string]) => data.includes('"type":"shutdown"'));
    expect(shutdownIndex).toBeGreaterThanOrEqual(0);
    expect(h.kill).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REMOTE_SHUTDOWN_DRAIN_MS);
    expect(h.kill).toHaveBeenCalledOnce();
    expect(h.kill.mock.invocationCallOrder[0]).toBeGreaterThan(h.write.mock.invocationCallOrder[shutdownIndex]);
  });
});

// A remote `-b` tab's browser dying is reported by the far side as a `browser-exited` frame. The
// tab it names is resolved from the frame's session id, not the channel's label — joined tabs share
// a channel, so the channel label would name the wrong one.
function browserHarness(tabs: Tab[]) {
  let transport: { onData: (data: string) => void; onExit: () => void } | undefined;
  const closeTab = vi.fn();
  const append = vi.fn();
  const managers = {
    pty: {
      spawnTransport: vi.fn((_label, _program, _command, _cwd, handlers) => {
        transport = handlers;
        return { id: 'ssh1', program: 'ssh', write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
      }),
      reassignTransports: vi.fn(),
    },
    models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) },
    tab: {
      findIndex: vi.fn(() => -1),
      closeTab,
      append,
      tabs,
      byLabel: (label: string) => tabs.find((t) => t.label === label),
      harnessTabByPtyId: (ptyId: string) => tabs.find((t) => t.harness?.ptyId === ptyId),
      cur: () => ({ label: 'creator' }),
    },
  } as unknown as Managers;
  const remote = new RemoteManager(managers);
  remote.create('creator', address('devbox'), '/local', { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() });
  transport?.onData(`${encodeHandshake()}\n${encodeFrame({ type: 'workspace-ready', dir: '/remote/ws' })}\n`);
  return {
    managers,
    closeTab,
    append,
    send: (id: string, message?: string) => transport?.onData(
      `${encodeFrame({ type: 'browser-exited', id, ...(message !== undefined && { message }) })}\n`,
    ),
    start: (id: string) => transport?.onData(`${encodeFrame({ type: 'browser-started', id })}\n`),
  };
}

function harnessTab(label: string, ptyId: string): Tab {
  return { label, harness: { name: 'claude', program: 'claude', ptyId, status: 'running' } } as unknown as Tab;
}

describe('RemoteManager browser-exited frames', () => {
  beforeEach(() => vi.clearAllMocks());

  it('notifies against the tab owning that session id', () => {
    const h = browserHarness([harnessTab('creator', 'rpty1')]);
    h.send('rpty1');
    expect(notify).toHaveBeenCalledWith(h.managers, 'e2e-browser-gone', 'creator', expect.stringContaining('remote'));
  });

  // The channel label is `creator`; naming the tab from it would report the wrong tab entirely.
  it('names the joined tab that owns the session, not the channel\'s own label', () => {
    const h = browserHarness([harnessTab('creator', 'rpty1'), harnessTab('joined', 'rpty2')]);
    h.send('rpty2');
    expect(notify).toHaveBeenCalledWith(h.managers, 'e2e-browser-gone', 'joined', expect.any(String));
  });

  it('drops a frame for an already-closed tab', () => {
    const h = browserHarness([harnessTab('creator', 'rpty1')]);
    h.send('gone-session');
    expect(notify).not.toHaveBeenCalled();
  });

  // The frame is a report about the tab, not a channel-level fault: it must not tear the transport
  // down the way an unexpected frame would.
  it('keeps the channel open', () => {
    const h = browserHarness([harnessTab('creator', 'rpty1')]);
    h.send('rpty1');
    expect(h.closeTab).not.toHaveBeenCalled();
  });

  // Only the far side saw the browser's own output, so what it composed is what the tab is told —
  // the fixed string is a fallback for a frame that carries nothing, not a replacement for one.
  it('reports the message the remote composed', () => {
    const h = browserHarness([harnessTab('creator', 'rpty1')]);
    h.send('rpty1', 'e2e browser exited\nlaunch failed: no such executable');
    expect(notify).toHaveBeenCalledWith(
      h.managers, 'e2e-browser-gone', 'creator', 'e2e browser exited\nlaunch failed: no such executable',
    );
  });

  it('does not put the report on the tab itself', () => {
    const tab = harnessTab('creator', 'rpty1');
    const h = browserHarness([tab]);
    h.send('rpty1', 'e2e browser exited\nlaunch failed');
    expect(tab.harness).not.toHaveProperty('browserError');
    expect(h.append).not.toHaveBeenCalled();
  });

  it('falls back to naming the remote when the frame carries no message', () => {
    const tab = harnessTab('creator', 'rpty1');
    const h = browserHarness([tab]);
    h.send('rpty1');
    expect(notify).toHaveBeenCalledWith(h.managers, 'e2e-browser-gone', 'creator', 'e2e browser stopped on the remote host');
  });

  it('reports nothing on a tab the frame does not name', () => {
    const tab = harnessTab('creator', 'rpty1');
    browserHarness([tab]).send('gone-session', 'e2e browser exited');
    expect(notify).not.toHaveBeenCalled();
  });

  it('clears the browser-in-use mark a started browser left', () => {
    const tab = harnessTab('creator', 'rpty1');
    const h = browserHarness([tab]);
    h.start('rpty1');
    h.send('rpty1');
    expect(tab.harness?.browserRunning).toBeUndefined();
  });
});

// The far side's browser coming up lights the tab's browser flag as in use. It is resolved by
// session id for the same reason the gone report is, and it is not news for the notifications feed.
describe('RemoteManager browser-started frames', () => {
  beforeEach(() => vi.clearAllMocks());

  it('marks the browser running on the joined tab that owns the session', () => {
    const creator = harnessTab('creator', 'rpty1');
    const joined = harnessTab('joined', 'rpty2');
    browserHarness([creator, joined]).start('rpty2');
    expect(joined.harness?.browserRunning).toBe(true);
    expect(creator.harness?.browserRunning).toBeUndefined();
  });

  it('notifies nothing and keeps the channel open', () => {
    const h = browserHarness([harnessTab('creator', 'rpty1')]);
    h.start('rpty1');
    expect(notify).not.toHaveBeenCalled();
    expect(h.closeTab).not.toHaveBeenCalled();
  });

  it('drops a frame for an already-closed tab', () => {
    const tab = harnessTab('creator', 'rpty1');
    browserHarness([tab]).start('gone-session');
    expect(tab.harness?.browserRunning).toBeUndefined();
  });
});

const RECORDED_SESSION = '12345678-1234-1234-1234-123456789abc';

// Opening with a record is an attach, and the whole point is that it is the same routine: the
// channel carries the session id from the start, so the handshake asks to attach instead of asking
// for a clone nobody wants a second copy of.
describe('RemoteManager attach from a record', () => {
  beforeEach(() => vi.clearAllMocks());

  function resumeHarness(origin?: string, terminate?: true) {
    let transport: { onData: (data: string) => void; onExit: () => void } | undefined;
    const write = vi.fn();
    const kill = vi.fn();
    const managers = {
      pty: {
        spawnTransport: vi.fn((_label, _program, _command, _cwd, handlers) => {
          transport = handlers;
          return { id: 'ssh1', program: 'ssh', write, resize: vi.fn(), kill };
        }),
        reassignTransports: vi.fn(),
      },
      models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) },
      workspace: { origin: () => origin },
      tab: { findIndex: vi.fn(() => -1), closeTab: vi.fn(), tabs: [], byLabel: vi.fn(), cur: () => ({ label: 'creator' }) },
    } as unknown as Managers;
    const remote = new RemoteManager(managers);
    const handlers: RemoteLaunchHandlers = { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() };
    const onResult = vi.fn();
    remote.create('creator', address('devbox'), '/remote/ws', handlers, {
      session: RECORDED_SESSION, workspaceDir: '/remote/ws', onResult, ...(terminate && { terminate }),
    });
    return { remote, handlers, onResult, write, kill, spawnTransport: managers.pty.spawnTransport, transport: () => transport };
  }

  it('starts resumed SSH locally while restoring the remote workspace on acceptance', async () => {
    const h = resumeHarness();
    expect(h.spawnTransport).toHaveBeenCalledWith(
      'creator', 'ssh', expect.any(String), process.cwd(), expect.any(Object),
    );
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    h.transport()?.onData(`${encodeFrame({ type: 'attach-result', accepted: true })}\n`);
    await expect(h.remote.readyOf('creator')).resolves.toBe('/remote/ws');
    expect(h.handlers.onReady).toHaveBeenCalledWith('/remote/ws');
    h.remote.dispose();
  });

  it('sends attach carrying the recorded session id, and never provision', () => {
    const h = resumeHarness();
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    const sent = h.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string });
    expect(sent.map((frame) => frame.type)).toEqual(['attach']);
    expect(sent[0]).toEqual({ type: 'attach', session: RECORDED_SESSION, restore: true });
  });

  it('marks the attach of a resume opened to terminate the session, and only that one', () => {
    const h = resumeHarness(undefined, true);
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    const sent = h.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string });
    expect(sent).toEqual([{ type: 'attach', session: RECORDED_SESSION, restore: true, terminate: true }]);
  });

  // The far side classifies the attach's root with it, so a session a launch rooted at
  // `<home>/<repo-name>` is found again.
  it('sends the launching project\'s origin, with its credential removed, on attach', () => {
    const h = resumeHarness('https://ghp_secret@github.com/owner/repo.git');
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    const sent = h.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string });
    expect(sent).toEqual([{
      type: 'attach', session: RECORDED_SESSION, restore: true, origin: 'https://github.com/owner/repo.git',
    }]);
  });

  // No `workspace-ready` ever comes for an attach, so the recorded directory is what settles the
  // placeholder tab. Without it the tab would sit as a placeholder and close over a live session.
  it('settles the tab from the recorded workspace directory on an accepted attach', async () => {
    const h = resumeHarness();
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    h.transport()?.onData(`${encodeFrame({ type: 'attach-result', accepted: true })}\n`);

    await expect(h.remote.readyOf('creator')).resolves.toBe('/remote/ws');
    expect(h.remote.workspaceOf('creator')).toBe('/remote/ws');
    expect(h.handlers.onReady).toHaveBeenCalledWith('/remote/ws');
    expect(h.onResult).toHaveBeenCalledExactlyOnceWith(true);
  });

  // A peer that answers is a peer that is there; refusing establishes the session is over, which is
  // a different fact from an unreachable host and has to be reported as one.
  it('reports a refused attach as refused rather than retrying it', () => {
    const h = resumeHarness();
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    h.transport()?.onData(`${encodeFrame({ type: 'attach-result', accepted: false })}\n`);

    expect(h.onResult).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('answers the caller once, leaving a later transport loss to the ordinary reconnect path', () => {
    const h = resumeHarness();
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    h.transport()?.onData(`${encodeFrame({ type: 'attach-result', accepted: true })}\n`);
    h.transport()?.onData(`${encodeFrame({ type: 'attach-result', accepted: true })}\n`);

    expect(h.onResult).toHaveBeenCalledTimes(1);
    h.remote.dispose();
  });

  it('sends the current catalog after an accepted attach and after workspace-ready', () => {
    const fixture = { claude: [{ id: 'fixture-model' }] };

    const h = resumeHarness();
    h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    h.write.mockClear();
    h.transport()?.onData(`${encodeFrame({ type: 'attach-result', accepted: true })}\n`);
    const sentAfterAttach = h.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string; catalog?: unknown });
    expect(sentAfterAttach).toEqual([{ type: 'models-catalog', catalog: fixture }]);

    const refused = resumeHarness();
    refused.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
    refused.write.mockClear();
    refused.transport()?.onData(`${encodeFrame({ type: 'attach-result', accepted: false })}\n`);
    const sentAfterRefusal = refused.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string });
    expect(sentAfterRefusal.map((frame) => frame.type)).not.toContain('models-catalog');

    const provision = managerHarness(false);
    provision.write.mockClear();
    provision.transport()?.onData(`${encodeFrame({ type: 'workspace-ready', dir: '/remote/ws' })}\n`);
    const sentAfterReady = provision.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string; catalog?: unknown });
    expect(sentAfterReady).toEqual([{ type: 'models-catalog', catalog: fixture }]);

    expect(notify).not.toHaveBeenCalledWith(expect.anything(), 'models-refresh', expect.anything(), expect.anything());

    h.remote.dispose();
    refused.remote.dispose();
    provision.remote.dispose();
  });

  it('asks for a clone when no record is supplied, exactly as before', () => {
    const h = managerHarness(false);
    const sent = h.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string });
    expect(sent.map((frame) => frame.type)).toEqual(['provision']);
  });
});

// The sessions feature asks these instead of re-deriving them from raw entries.
describe('RemoteManager lookups and the established predicate', () => {
  beforeEach(() => vi.clearAllMocks());

  it('finds an entry by any label riding it, and by its session id', () => {
    const h = managerHarness(true, RECORDED_SESSION);
    h.remote.attach('joined', 'creator');
    const entry = h.remote.liveEntries()[0];

    expect(h.remote.entryOf('creator')).toBe(entry);
    expect(h.remote.entryOf('joined')).toBe(entry);
    expect(h.remote.entryOf('nobody')).toBeUndefined();
    expect(h.remote.entryForSession(RECORDED_SESSION)).toBe(entry);
    expect(h.remote.entryForSession('another-session')).toBeUndefined();
  });

  it('stops finding a label once it is released', () => {
    const h = managerHarness(true, RECORDED_SESSION);
    h.remote.attach('joined', 'creator');
    h.remote.release('joined');
    expect(h.remote.entryOf('joined')).toBeUndefined();
    expect(h.remote.entryOf('creator')).toBeDefined();
  });

  it('routes a SQL request through the channel owned by the named session', async () => {
    const h = managerHarness(true, RECORDED_SESSION);
    const channel = h.remote.entryForSession(RECORDED_SESSION)?.channel;
    expect(channel).toBeDefined();

    const pending = channel!.requestSql({ session: RECORDED_SESSION, process: 'r1', request: 'q1' }, 'memory', { action: 'schema' });
    const written = JSON.parse(h.write.mock.calls.at(-1)?.[0] as string) as Record<string, unknown>;
    expect(decodeFrame(JSON.stringify(written))).toMatchObject({
      type: 'sql-request', session: RECORDED_SESSION, id: 'r1', request: 'q1', database: 'memory',
    });

    h.transport()?.onData(`${encodeFrame({ type: 'sql-reply', id: 'r1', request: 'q1' })}\n`);
    await expect(pending).resolves.toEqual({});
  });

  it('counts an entry as established only with both a session id and a workspace', () => {
    expect(isEstablished(managerHarness(true, RECORDED_SESSION).remote.entryOf('creator')!)).toBe(true);
    expect(isEstablished(managerHarness(false, RECORDED_SESSION).remote.entryOf('creator')!)).toBe(false);
    expect(isEstablished(managerHarness(true).remote.entryOf('creator')!)).toBe(false);
  });
});

describe('RemoteManager detach', () => {
  beforeEach(() => vi.clearAllMocks());

  // The frames `finish()` sends are exactly what a detach must not send: `kill` stops the processes
  // and `shutdown` removes the remote workspace, which is the session the user asked to keep.
  it('drops the transport without sending kill, acp-close, or shutdown', () => {
    const h = managerHarness(true, RECORDED_SESSION);
    h.write.mockClear();

    expect(h.remote.detach('creator')).toBe(true);
    expect(h.write).not.toHaveBeenCalled();
    expect(h.kill).toHaveBeenCalledOnce();
  });

  it('releases every label riding the channel', () => {
    const h = managerHarness(true, RECORDED_SESSION);
    h.remote.attach('joined', 'creator');
    expect([...h.remote.liveEntries()[0].labels]).toEqual(['creator', 'joined']);

    h.remote.detach('creator');
    expect(h.remote.get('creator')).toBeUndefined();
    expect(h.remote.get('joined')).toBeUndefined();
  });

  // The tab-close walk runs after the detach and must find nothing: a `release` that still saw the
  // entry would take the last-label branch and send the shutdown the detach withheld.
  it('leaves the tab-close walk nothing to release', () => {
    const h = managerHarness(true, RECORDED_SESSION);
    h.remote.detach('creator');
    h.write.mockClear();

    expect(h.remote.release('creator')).toBe(false);
    expect(h.write).not.toHaveBeenCalled();
  });

  it('reports no session-ended line, since the session did not end', () => {
    const h = managerHarness(true, RECORDED_SESSION);
    h.remote.detach('creator');
    expect(notify).not.toHaveBeenCalled();
  });

  // Decision 12: a session still provisioning has nothing to come back to, which is the same test
  // the automatic recovery applies before treating a lost transport as recoverable.
  it('refuses a session whose workspace is not ready', () => {
    const h = managerHarness(false, RECORDED_SESSION);
    expect(h.remote.detach('creator')).toBe(false);
    expect(h.remote.get('creator')).toBeDefined();
  });

  it('refuses a session the far side gave no id for', () => {
    const h = managerHarness(true);
    expect(h.remote.detach('creator')).toBe(false);
  });

  it('refuses a label it does not hold', () => {
    const h = managerHarness(true, RECORDED_SESSION);
    expect(h.remote.detach('nothing-here')).toBe(false);
  });
});

// A fresh launch whose host settles its project root: the origin it sends, the keystrokes the
// placeholder routes, the clone offer it answers, and the refusal or clone it hears back.
function rootHarness(origin: string | undefined, options?: { depth?: number }) {
  let transport: { onData: (data: string) => void; onExit: () => void; onInput?: (data: string) => void } | undefined;
  const write = vi.fn();
  const managers = {
    pty: {
      spawnTransport: vi.fn((_label, _program, _command, _cwd, handlers) => {
        transport = handlers;
        return { id: 'ssh1', program: 'ssh', write, resize: vi.fn(), kill: vi.fn() };
      }),
      reassignTransports: vi.fn(),
    },
    models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) },
    sessions: { dropSession: vi.fn() },
    workspace: { origin: () => origin },
    tab: { findIndex: vi.fn(() => -1), closeTab: vi.fn(), tabs: [], byLabel: vi.fn(), cur: () => ({ label: 'creator' }) },
  } as unknown as Managers;
  const terminal: string[] = [];
  const subscription = messageBus.on('pty', 'data', (event) => { if (event.id === 'ssh1') terminal.push(event.data); });
  const remote = new RemoteManager(managers);
  const handlers: RemoteLaunchHandlers = {
    onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn(), onNameRefused: vi.fn(), onRootRefused: vi.fn(),
  };
  remote.create('creator', address('devbox'), '/local', handlers, undefined, options);
  const sent = () => write.mock.calls.map(([data]: [string]) => data).join('');
  return {
    remote, handlers, write, terminal, sent, transport: () => transport!,
    dispose: () => { subscription.unsubscribe(); remote.dispose(); },
  };
}

describe('RemoteManager — settling the remote root', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends the launching project\'s origin, with its credential removed, on provision', () => {
    const h = rootHarness('https://ghp_secret@github.com/owner/repo.git');
    h.transport().onData(`${encodeHandshake()}\n`);
    expect(h.sent()).toContain('"origin":"https://github.com/owner/repo.git"');
    expect(h.sent()).not.toContain('ghp_secret');
    h.dispose();
  });

  it('sends no origin for a project without one', () => {
    const h = rootHarness(undefined);
    h.transport().onData(`${encodeHandshake()}\n`);
    expect(h.sent()).toContain('"type":"provision"');
    expect(h.sent()).not.toContain('origin');
    expect(h.sent()).not.toContain('depth');
    h.dispose();
  });

  it('sends the clone depth the launch asked for on provision', () => {
    const h = rootHarness(undefined, { depth: 10 });
    h.transport().onData(`${encodeHandshake()}\n`);
    expect(h.sent()).toContain('"depth":10');
    h.dispose();
  });

  it('sends the models snapshot on provision', () => {
    const h = rootHarness(undefined);
    h.transport().onData(`${encodeHandshake()}\n`);
    const sent = h.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) as { type: string; catalog?: unknown });
    expect(sent).toEqual([expect.objectContaining({
      type: 'provision',
      catalog: { claude: [{ id: 'fixture-model' }] },
    })]);
    h.dispose();
  });

  it('passes keystrokes to ssh before the handshake and drops them after it', () => {
    const h = rootHarness(undefined);
    h.transport().onInput?.('hunter2\r');
    expect(h.write).toHaveBeenCalledWith('hunter2\r');
    h.transport().onData(`${encodeHandshake()}\n`);
    h.write.mockClear();
    h.transport().onInput?.('stray keys');
    expect(h.write).not.toHaveBeenCalled();
    h.dispose();
  });

  it('draws a clone offer, answers it from a y, and shows the cloning line', () => {
    const h = rootHarness('git@github.com:owner/repo.git');
    h.transport().onData(`${encodeHandshake()}\n`);
    h.transport().onData(`${encodeFrame({ type: 'clone-offer', path: '/srv/proj', url: 'https://github.com/owner/repo.git' })}\n`);
    expect(h.terminal.join('')).toContain('/srv/proj is not a clone of this project. Clone https://github.com/owner/repo.git into /srv/proj? [y/N] ');
    h.write.mockClear();
    h.transport().onInput?.('x');
    expect(h.write).not.toHaveBeenCalled();
    h.transport().onInput?.('y');
    expect(h.sent()).toBe(`${encodeFrame({ type: 'clone-answer', accept: true })}\n`);
    expect(h.terminal.join('')).toContain('y\r\nCloning https://github.com/owner/repo.git into /srv/proj…');
    h.write.mockClear();
    h.transport().onInput?.('y');
    expect(h.write).not.toHaveBeenCalled();
    h.dispose();
  });

  it('answers a declining key with accept: false', () => {
    const h = rootHarness('git@github.com:owner/repo.git');
    h.transport().onData(`${encodeHandshake()}\n`);
    h.transport().onData(`${encodeFrame({ type: 'clone-offer', path: '/srv/proj', url: 'u' })}\n`);
    h.write.mockClear();
    h.transport().onInput?.('\r');
    expect(h.sent()).toBe(`${encodeFrame({ type: 'clone-answer', accept: false })}\n`);
    expect(h.terminal.join('')).toContain('n\r\n');
    h.dispose();
  });

  it('fails the launch with the composed refusal on root-refused', async () => {
    const h = rootHarness('git@github.com:owner/repo.git');
    const ready = h.remote.readyOf('creator');
    h.transport().onData(`${encodeHandshake()}\n`);
    const refusal = { kind: 'declined', path: '/srv/proj', url: 'u' } as const;
    h.transport().onData(`${encodeFrame({ type: 'root-refused', refusal })}\n`);
    await expect(ready).rejects.toThrow('Cannot launch "creator": /srv/proj on devbox is not a clone of this project — clone declined.');
    expect(h.handlers.onRootRefused).toHaveBeenCalledWith(refusal);
    expect(h.handlers.onFailed).not.toHaveBeenCalled();
    h.dispose();
  });

  it('hands a cloned root to onReady', () => {
    const h = rootHarness('git@github.com:owner/repo.git');
    h.transport().onData(`${encodeHandshake()}\n`);
    const cloned = { url: 'https://github.com/owner/repo.git', path: '/srv/proj' };
    h.transport().onData(`${encodeFrame({ type: 'workspace-ready', dir: '/srv/proj/ws', cloned })}\n`);
    expect(h.handlers.onReady).toHaveBeenCalledWith('/srv/proj/ws', undefined, undefined, cloned);
    h.dispose();
  });
});

describe('joined plugin tab remote target', () => {
  function makeRemote(): RemoteManager {
    return new RemoteManager({ tab: { findIndex: vi.fn(() => -1) } } as unknown as Managers);
  }

  it('setRemoteTarget writes the tab target and broadcasts dirty', () => {
    const remote = makeRemote();
    const tab = { label: 'search-1' } as Tab;
    const emit = vi.spyOn(messageBus, 'emit');

    remote.setRemoteTarget(tab, { address: 'dev@box', host: 'box' });

    expect(tab.remote).toEqual({ address: 'dev@box', host: 'box' });
    expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });
    emit.mockRestore();
  });

  it('clearRemoteTarget removes the tab target and broadcasts dirty', () => {
    const remote = makeRemote();
    const tab = { label: 'search-1', remote: { address: 'dev@box', host: 'box' } } as Tab;
    const emit = vi.spyOn(messageBus, 'emit');

    remote.clearRemoteTarget(tab);

    expect(tab.remote).toBeUndefined();
    expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });
    emit.mockRestore();
  });
});

type McpHarnessLaunch = Pick<Extract<ClientFrame, { type: 'spawn' }>, 'harness' | 'mcp' | 'offline'>;

function mcpHarness(launch?: McpHarnessLaunch, session?: string) {
  let transport: { onData: (data: string) => void; onExit: () => void } | undefined;
  const write = vi.fn();
  const tabs = [{
    label: 'asker',
    harness: { name: 'claude', program: 'claude', ptyId: 'rpty1', status: 'running' },
  }] as unknown as Tab[];
  const questions = new Questions();
  const managers = {
    pty: {
      spawnTransport: vi.fn((_label, _program, _command, _cwd, handlers) => {
        transport = handlers;
        return { id: 'ssh1', program: 'ssh', write, resize: vi.fn(), kill: vi.fn() };
      }),
      reassignTransports: vi.fn(),
    },
    models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) },
    sessions: { dropSession: vi.fn() },
    tab: {
      findIndex: vi.fn(() => -1), closeTab: vi.fn(), tabs, byLabel: vi.fn(), cur: () => ({ label: 'creator' }),
    },
    questions,
  } as unknown as Managers;
  const remote = new RemoteManager(managers);
  const channel = remote.create('creator', address('devbox'), '/local', { onReady: vi.fn(), onFailed: vi.fn(), onClosed: vi.fn() });
  transport?.onData(`${encodeHandshake(session)}\n${encodeFrame({ type: 'workspace-ready', dir: '/remote/ws' })}\n`);
  if (launch) {
    channel.send({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      agentName: 'creator', ...launch,
    });
  }
  write.mockClear();
  return {
    questions,
    killHarness: () => channel.send({ type: 'kill', id: 'rpty1' }),
    send: (frame: ServerFrame) => transport?.onData(`${encodeFrame(frame)}\n`),
    sent: () => write.mock.calls.map(([data]: [string]) => String(data)).join(''),
    transport: () => transport,
    dispose: () => remote.dispose(),
  };
}

describe('RemoteManager mcp-call dispatch', () => {
  beforeEach(() => vi.clearAllMocks());

  it('runs the local executor and answers with the correlated result', async () => {
    const h = mcpHarness({ harness: 'claude', mcp: true });
    const register = vi.spyOn(h.questions, 'register');
    h.send({
      type: 'mcp-call', call: 'call-9', tool: 'question',
      args: JSON.stringify({ tab: 'asker', kind: 'ask', question: 'Port?' }),
    });

    expect(register).toHaveBeenCalledOnce();
    const pending = h.questions.pendingFor('asker');
    expect(pending?.question).toBe('Port?');
    expect(h.questions.answer('asker', pending!.id, '4242')).toBe(true);
    await vi.waitFor(() => expect(h.sent()).toContain('"type":"mcp-result"'));
    expect(h.sent()).toContain('"call":"call-9"');
    expect(h.sent()).toContain(Buffer.from('4242').toString('base64'));
    h.dispose();
  });

  it.each([
    { peer: 'a peer reporting its pending ids', mcpPending: ['call-9'] },
    { peer: 'an earlier version-49 peer', mcpPending: undefined },
  ])('replays a settled question after a timed-out attach with $peer', async ({ mcpPending }) => {
    vi.useFakeTimers();
    const h = mcpHarness({ harness: 'claude', mcp: true }, RECORDED_SESSION);
    try {
      const call: ServerFrame = {
        type: 'mcp-call', call: 'call-9', tool: 'question',
        args: JSON.stringify({ tab: 'asker', kind: 'ask', question: 'Port?' }),
      };
      const register = vi.spyOn(h.questions, 'register');
      h.send(call);
      const pending = h.questions.pendingFor('asker');
      if (!pending) throw new Error('expected a pending question');
      h.transport()?.onExit();
      expect(h.questions.answer('asker', pending.id, '4242')).toBe(true);
      await vi.advanceTimersByTimeAsync(15_750);
      expect(h.sent()).not.toContain('"type":"mcp-result"');

      h.transport()?.onData(`${encodeHandshake(RECORDED_SESSION)}\n`);
      h.send({ type: 'attach-result', accepted: true, ...(mcpPending && { mcpPending }) });
      h.send(call);

      expect(h.sent()).toContain(encodeFrame({
        type: 'mcp-result', call: 'call-9', text: '4242', isError: false,
      }));
      expect(register).toHaveBeenCalledOnce();
      expect(h.questions.pendingFor('asker')).toBeUndefined();
    } finally {
      h.dispose();
      vi.useRealTimers();
    }
  });

  it('withdraws a pending question on a cancel frame and shows the next queued one', async () => {
    const h = mcpHarness({ harness: 'claude', mcp: true });
    h.send({
      type: 'mcp-call', call: 'call-10', tool: 'question',
      args: JSON.stringify({ tab: 'asker', kind: 'ask', question: 'First?' }),
    });
    h.send({
      type: 'mcp-call', call: 'call-11', tool: 'question',
      args: JSON.stringify({ tab: 'asker', kind: 'ask', question: 'Second?' }),
    });
    expect(h.questions.pendingFor('asker')?.question).toBe('First?');
    h.killHarness();
    h.send({
      type: 'mcp-call', call: 'after-kill', tool: 'question',
      args: JSON.stringify({ tab: 'asker', kind: 'ask', question: 'Still running?' }),
    });
    expect(h.sent()).toContain(encodeFrame({
      type: 'mcp-result', call: 'after-kill', text: 'MCP is not enabled for this remote session.', isError: true,
    }));

    h.send({ type: 'mcp-cancel', call: 'call-10' });

    await vi.waitFor(() => expect(h.sent()).toContain(encodeFrame({
      type: 'mcp-result', call: 'call-10', text: 'Question cancelled.', isError: false,
    })));
    expect(h.questions.pendingFor('asker')?.question).toBe('Second?');
    h.send({ type: 'mcp-cancel', call: 'call-11' });
    await vi.waitFor(() => expect(h.questions.pendingFor('asker')).toBeUndefined());
    h.dispose();
  });

  it.each([
    { scenario: 'no recorded launch' },
    { scenario: 'MCP turned off', launch: { harness: 'claude', mcp: false } },
    { scenario: 'an offline harness', launch: { harness: 'claude', mcp: true, offline: true } },
    { scenario: 'no harness process', launch: { mcp: true } },
  ])('refuses a question with $scenario before registration', ({ launch }) => {
    const h = mcpHarness(launch);
    const register = vi.spyOn(h.questions, 'register');

    h.send({
      type: 'mcp-call', call: 'refused', tool: 'question',
      args: JSON.stringify({ tab: 'asker', kind: 'ask', question: 'Port?' }),
    });

    expect(register).not.toHaveBeenCalled();
    expect(h.questions.pendingFor('asker')).toBeUndefined();
    expect(h.sent()).toContain(encodeFrame({
      type: 'mcp-result', call: 'refused', text: 'MCP is not enabled for this remote session.', isError: true,
    }));
    h.dispose();
  });
});

describe('remote spawn MCP flag', () => {
  function spawnFrames(flag?: boolean): ClientFrame[] {
    const frames: ClientFrame[] = [];
    const channel = {
      attach: vi.fn(),
      send: (frame: ClientFrame) => { frames.push(frame); },
    } as unknown as RemoteChannel;
    createRemotePtySession(channel, {} as Managers, {
      id: 'rpty1', program: 'claude', command: 'claude', harness: 'claude', cols: 80, rows: 24,
      ...(flag !== undefined && { mcp: flag }),
    }, () => {});
    return frames;
  }

  it('sends no mcp true in the spawn frame when the caller supplies a false flag', () => {
    const spawn = spawnFrames(false).find((frame) => frame.type === 'spawn');
    expect(spawn).toBeDefined();
    expect(spawn).not.toHaveProperty('mcp', true);
  });

  it('forwards a supplied true flag into the spawn frame', () => {
    const spawn = spawnFrames(true).find((frame) => frame.type === 'spawn');
    expect(spawn).toMatchObject({ mcp: true });
  });
});
