import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import { runSessionAction, type SessionActionResult } from './actions.js';
import { restoredOnAttach } from './restore-tabs.js';
import { terminateParkedSession } from './terminate-session.js';
import type { RemoteSessionRecord } from './store.js';

vi.mock('./terminate-session.js', async (importOriginal) => ({
  ...await importOriginal(),
  terminateParkedSession: vi.fn(),
}));
vi.mock('./restore-tabs.js', async (importOriginal) => {
  const actual: { restoredOnAttach: (pluginId: string) => boolean } = await importOriginal();
  return { ...actual, restoredOnAttach: vi.fn(actual.restoredOnAttach) };
});
vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));

const SESSION = '11111111-2222-3333-4444-555555555555';

function record(): RemoteSessionRecord {
  return {
    session: SESSION, address: 'devbox', destination: 'devbox', host: 'devbox',
    workspaceLabel: 'claude', workspaceDir: '/srv/proj/.janissary/workspace/claude',
    launchLabel: 'claude', launchKind: 'harness', processes: [], activity: Date.now(),
  } as unknown as RemoteSessionRecord;
}

function managers(): Managers {
  return {
    remote: { liveEntries: () => [], entryOf: () => {}, entryForSession: () => {} },
    tab: { tabs: [], cur: () => ({ label: 'janus' }) },
  } as unknown as Managers;
}

beforeEach(() => { vi.clearAllMocks(); });

describe('runSessionAction terminate', () => {
  it('raises the terminating marker synchronously before the attempt settles', () => {
    vi.mocked(terminateParkedSession).mockReturnValue(new Promise(() => {}));
    const result = runSessionAction(managers(), { recordFor: () => record() }, { kind: 'terminate', session: SESSION }, vi.fn());
    expect(result).toEqual({ ran: true, terminating: SESSION });
  });

  it('clears the marker and drops the record when the attempt resolves terminated', async () => {
    vi.mocked(terminateParkedSession).mockResolvedValue({ terminated: true });
    const apply = vi.fn();
    runSessionAction(managers(), { recordFor: () => record() }, { kind: 'terminate', session: SESSION }, apply);

    await vi.waitFor(() => expect(apply).toHaveBeenCalledOnce());

    expect(apply).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      ran: true, drop: SESSION, clearFailure: SESSION, terminatingDone: SESSION,
    }));
    expect(notify).toHaveBeenCalledOnce();
  });

  it('clears the marker and reports a failure when the attempt resolves not terminated', async () => {
    vi.mocked(terminateParkedSession).mockResolvedValue({ terminated: false, reason: 'devbox: timed out' });
    const apply = vi.fn();
    runSessionAction(managers(), { recordFor: () => record() }, { kind: 'terminate', session: SESSION }, apply);

    await vi.waitFor(() => expect(apply).toHaveBeenCalledOnce());

    expect(apply).toHaveBeenCalledExactlyOnceWith({
      ran: true, terminatingDone: SESSION, failure: { session: SESSION, reason: 'devbox: timed out' },
    } satisfies SessionActionResult);
  });

  // The booked bug: a rejection from `terminateParkedSession` — reachable when opening the far-side
  // channel throws synchronously — left the row's `terminating` marker set for the life of the
  // process, with no attach control, no terminate control, and no failure line.
  it('clears the marker and reports a failure when the attempt rejects', async () => {
    vi.mocked(terminateParkedSession).mockRejectedValue(new Error('spawn ENOENT'));
    const apply = vi.fn();
    runSessionAction(managers(), { recordFor: () => record() }, { kind: 'terminate', session: SESSION }, apply);

    await vi.waitFor(() => expect(apply).toHaveBeenCalledOnce());

    expect(apply).toHaveBeenCalledExactlyOnceWith({
      ran: true, terminatingDone: SESSION, failure: { session: SESSION, reason: 'spawn ENOENT' },
    } satisfies SessionActionResult);
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      expect.anything(), 'remote-session', 'janus',
      expect.stringContaining('could not be terminated: spawn ENOENT'),
    );
  });
});

describe('runSessionAction detach', () => {
  // A remote session holding a shell `claude` and a web server tab `serve`, both owning a terminal.
  function detachFixture(held: string[] = ['claude', 'serve']) {
    const order: string[] = [];
    const labels = new Set(held);
    const entry = {
      labels, launchLabel: 'claude', workspaceLabel: 'claude', workspaceDir: '/srv/w',
      address: { host: 'devbox' }, channel: { sessionId: SESSION },
    };
    const tabs = [
      { label: 'claude', view: 'plugin', plugin: { id: 'shell' } },
      { label: 'serve', view: 'plugin', plugin: { id: 'serve' } },
    ].filter((tab) => labels.has(tab.label));
    const fake = {
      remote: {
        entryOf: () => entry,
        detach: vi.fn((label: string) => {
          if (!labels.has(label)) return false;
          order.push('park'); labels.clear(); return true;
        }),
      },
      pty: { terminalIdFor: (label: string) => `pty-${label}` },
      tab: {
        tabs,
        cur: () => ({ label: 'janus' }),
        byLabel: (label: string) => tabs.find((tab) => tab.label === label),
        findIndex: (label: string) => tabs.findIndex((tab) => tab.label === label),
        closeTab: vi.fn((index: number) => {
          const [closed] = tabs.splice(index, 1);
          if (closed) { order.push(`close ${closed.label}`); labels.delete(closed.label); }
        }),
      },
    };
    return { fake: fake as unknown as Managers, order };
  }

  afterEach(() => { vi.mocked(restoredOnAttach).mockRestore(); });

  it('closes nothing before parking when Attach restores every held plugin', () => {
    vi.mocked(restoredOnAttach).mockReturnValue(true);
    const { fake, order } = detachFixture();

    const result = runSessionAction(fake, { recordFor: () => record() }, { kind: 'detach', label: 'claude' }, vi.fn());

    expect(result.ran).toBe(true);
    expect(order).toEqual(['park', 'close claude', 'close serve']);
    expect(restoredOnAttach).toHaveBeenCalledWith('serve');
  });

  it('closes a terminal-owning plugin tab Attach cannot restore before parking, and the shell after', () => {
    const { fake, order } = detachFixture();

    const result = runSessionAction(fake, { recordFor: () => record() }, { kind: 'detach', label: 'claude' }, vi.fn());

    expect(result.ran).toBe(true);
    expect(order).toEqual(['close serve', 'park', 'close claude']);
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      expect.anything(), 'remote-session', 'janus', expect.stringContaining('detached.'),
    );
  });

  it('closes nothing early when the session has no record to detach to', () => {
    const { fake, order } = detachFixture();

    runSessionAction(fake, { recordFor: () => {} }, { kind: 'detach', label: 'claude' }, vi.fn());

    expect(order).toEqual([]);
  });

  it('parks the session when Detach is pressed on the server tab it closes first', () => {
    const { fake, order } = detachFixture();

    const result = runSessionAction(fake, { recordFor: () => record() }, { kind: 'detach', label: 'serve' }, vi.fn());

    expect(result.ran).toBe(true);
    expect(order).toEqual(['close serve', 'park', 'close claude']);
    expect(fake.remote.detach).toHaveBeenCalledExactlyOnceWith('claude');
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      expect.anything(), 'remote-session', 'janus', expect.stringContaining('detached.'),
    );
  });

  it('refuses with a reason and closes nothing when only server tabs hold the session', () => {
    const { fake, order } = detachFixture(['serve']);

    const result = runSessionAction(fake, { recordFor: () => record() }, { kind: 'detach', label: 'serve' }, vi.fn());

    expect(result.ran).toBe(false);
    expect(order).toEqual([]);
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      expect.anything(), 'remote-session', 'janus', expect.stringContaining('claude on devbox cannot be detached'),
    );
  });
});
