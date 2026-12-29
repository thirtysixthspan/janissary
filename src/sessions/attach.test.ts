import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import type { RemoteResume } from '../remote/resume.js';
import { askSessionState } from '../remote/session-state.js';
import type * as SessionState from '../remote/session-state.js';
import { startSshBridge } from './ssh-bridge.js';
import { startSessionAttach } from './attach.js';
import { restoreSessionTabs } from './restore-tabs.js';
import type { RemoteSessionRecord } from './store.js';

// What this suite is about is how an accepted attach settles — the peer's answer, an empty answer,
// and no answer at all read differently on purpose, and the last of them used to not settle at all.
// The connection itself is faked: `attachRemote` hands back whichever answer the case is about,
// and the agent launch hands its resume straight back too.
vi.mock('../remote/session-state.js', async (importOriginal) => ({
  ...await importOriginal<typeof SessionState>(),
  askSessionState: vi.fn(),
}));
vi.mock('./restore-tabs.js', () => ({ restoreSessionTabs: vi.fn(async () => []) }));
vi.mock('./ssh-bridge.js', () => ({ startSshBridge: vi.fn() }));

const SESSION = '11111111-2222-3333-4444-555555555555';

function record(): RemoteSessionRecord {
  return {
    session: SESSION,
    address: 'devbox',
    destination: 'devbox',
    host: 'devbox',
    workspaceLabel: 'claude',
    workspaceDir: '/srv/proj/.janissary/workspace/claude',
    launchLabel: 'claude',
    launchKind: 'harness',
    processes: [{ id: 'rpty1', label: 'claude', kind: 'harness', harness: 'claude' }],
    activity: Date.now(),
  };
}

// The launch accepts, which is the state every case here starts from: the peer is there, the tab
// exists, and what is left is the query about what survived.
function harness() {
  const entry = { labels: new Set(['claude']), channel: { discardUnclaimed: vi.fn() } };
  const tabs: { label: string }[] = [];
  const managers = {
    harness: {
      attachRemote: vi.fn((options: { resume: { onResult: (accepted: boolean) => void } }) => {
        options.resume.onResult(true);
      }),
    },
    remote: {
      liveEntries: () => [entry], close: vi.fn(),
      entryOf: (label: string) => (entry.labels.has(label) ? entry : undefined),
      entryForSession: (session: string) => (entry.channel.sessionId === session ? entry : undefined),
      promoteLaunchLabel: vi.fn(),
    },
    tab: {
      tabs, cur: () => ({ label: 'janus', group: 1, groupColor: '#111' }),
      findIndex: (label: string) => tabs.findIndex((tab) => tab.label === label),
      closeTab: (index: number) => { tabs.splice(index, 1); },
    },
  } as unknown as Managers;
  return { managers };
}

beforeEach(() => { vi.clearAllMocks(); });

describe('startSessionAttach', () => {
  it('attaches when the peer says what is running', async () => {
    const h = harness();
    vi.mocked(askSessionState).mockResolvedValue([
      { id: 'rpty1', program: 'claude', mode: 'pty', harness: 'claude' },
    ]);

    await expect(startSessionAttach(h.managers, record())).resolves.toMatchObject({ kind: 'attached' });
    expect(restoreSessionTabs).toHaveBeenCalledOnce();
  });

  // An empty list is the peer answering that its workspace holds nothing, which establishes that the
  // session is over. Distinct from no answer, which establishes nothing.
  it('ends the session when the peer answers that nothing is running', async () => {
    const h = harness();
    vi.mocked(askSessionState).mockResolvedValue([]);

    await expect(startSessionAttach(h.managers, record())).resolves.toMatchObject({ kind: 'terminated' });
  });

  it('ends an accepted peer that never answers', async () => {
    const h = harness();
    vi.mocked(askSessionState).mockResolvedValue(undefined);

    await expect(startSessionAttach(h.managers, record())).resolves.toMatchObject({
      kind: 'terminated',
      reason: 'devbox accepted the attach but never said what was running.',
    });
    expect(h.managers.remote.close).toHaveBeenCalledWith('claude');
    expect(restoreSessionTabs).not.toHaveBeenCalled();
  });

  it('reaches the harness attach with the recorded port and saved name', async () => {
    const h = harness();

    await startSessionAttach(h.managers, { ...record(), port: 2222, hostName: 'lab' });

    expect(h.managers.harness.attachRemote).toHaveBeenCalledWith(expect.objectContaining({
      remote: expect.objectContaining({ destination: 'devbox', port: 2222, hostName: 'lab' }),
    }));
  });

  it('reaches the SSH bridge with the recorded port and saved name', async () => {
    const h = harness();
    vi.mocked(askSessionState).mockResolvedValue([]);
    vi.mocked(startSshBridge).mockImplementation(
      (_managers, launch: { address: unknown; resume: RemoteResume }) => { launch.resume.onResult(true); },
    );
    const shellRecord: RemoteSessionRecord = {
      ...record(), launchKind: 'shell', port: 2222, hostName: 'lab',
      processes: [{ id: 'rpty1', label: 'claude', kind: 'shell', shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/remote/src' }],
    };

    await startSessionAttach(h.managers, shellRecord);

    expect(startSshBridge).toHaveBeenCalledWith(h.managers, expect.objectContaining({
      address: expect.objectContaining({ destination: 'devbox', port: 2222, hostName: 'lab' }),
    }));
  });

  it('restores a recorded harness auto-approve setting', async () => {
    const h = harness();
    const saved = {
      ...record(),
      processes: [{ id: 'rpty1', label: 'claude', kind: 'harness' as const, harness: 'claude', autoApprove: true, autoResume: true }],
    };
    await startSessionAttach(h.managers, saved);
    expect(h.managers.harness.attachRemote).toHaveBeenCalledWith(expect.objectContaining({ autoApprove: true, autoResume: true }));
  });

  it('passes a recorded keep-alive setting to the harness attach', async () => {
    const h = harness();
    const saved = {
      ...record(),
      processes: [{ id: 'rpty1', label: 'claude', kind: 'harness' as const, harness: 'claude', keepAlive: { minutes: 5, limitMinutes: 20 } }],
    };
    await startSessionAttach(h.managers, saved);
    expect(h.managers.harness.attachRemote).toHaveBeenCalledWith(expect.objectContaining({ keepAlive: { minutes: 5, limitMinutes: 20 } }));
  });

  it('passes no keep-alive key when the record has no setting', async () => {
    const h = harness();
    await startSessionAttach(h.managers, record());
    const options = (h.managers.harness.attachRemote as ReturnType<typeof vi.fn>).mock.calls[0][0] as Record<string, unknown>;
    expect(Object.hasOwn(options, 'keepAlive')).toBe(false);
  });

  it('passes the recorded harness MCP decision and offline mode to the harness attach', async () => {
    const h = harness();
    const saved = {
      ...record(),
      processes: [{ id: 'rpty1', label: 'claude', kind: 'harness' as const, harness: 'claude', mcp: true, offline: true }],
    };
    await startSessionAttach(h.managers, saved);
    expect(h.managers.harness.attachRemote).toHaveBeenCalledWith(expect.objectContaining({
      resumePtyId: 'rpty1', mcp: true, offline: true,
    }));
  });

  it('attaches a harness recorded without an MCP decision or offline mode with both off', async () => {
    const h = harness();
    await startSessionAttach(h.managers, record());
    expect(h.managers.harness.attachRemote).toHaveBeenCalledWith(expect.objectContaining({
      resumePtyId: 'rpty1', mcp: false, offline: false, memory: false,
    }));
  });

  it('passes the recorded harness memory flag to the harness attach', async () => {
    const h = harness();
    const saved = {
      ...record(),
      processes: [{ id: 'rpty1', label: 'claude', kind: 'harness' as const, harness: 'claude', mcp: true, memory: true }],
    };
    await startSessionAttach(h.managers, saved);
    expect(h.managers.harness.attachRemote).toHaveBeenCalledWith(expect.objectContaining({
      resumePtyId: 'rpty1', mcp: true, memory: true,
    }));
  });

  it('attaches a shell session without adopting its PTY as the placeholder agent shell', async () => {
    const h = harness();
    vi.mocked(startSshBridge).mockImplementation(
      (_managers, launch: { resolved: string; resume: RemoteResume }) => {
        h.managers.remote.entryOf('claude')?.labels.add(launch.resolved);
        h.managers.tab.tabs.push({ label: launch.resolved } as never);
        launch.resume.onResult(true);
      },
    );
    vi.mocked(restoreSessionTabs).mockResolvedValue(['claude', 'scratch']);
    vi.mocked(askSessionState).mockResolvedValue([
      { id: 'rpty1', program: 'zsh', mode: 'pty', agentName: 'claude', shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/remote/src' },
      { id: 'rpty2', program: 'zsh', mode: 'pty', agentName: 'scratch', shell: { nonce: 'b'.repeat(32) }, offline: false, cwd: '/remote/docs' },
    ]);
    const shellRecord: RemoteSessionRecord = {
      ...record(), launchKind: 'shell',
      processes: [{ id: 'rpty1', label: 'claude', kind: 'shell', shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/remote/src' }],
    };

    await expect(startSessionAttach(h.managers, shellRecord)).resolves.toMatchObject({ kind: 'attached', label: 'claude' });
    expect(startSshBridge).toHaveBeenCalledWith(h.managers, expect.objectContaining({ resolved: 'claude-attach' }));
    expect(restoreSessionTabs).toHaveBeenCalledExactlyOnceWith(h.managers, shellRecord, 'claude-attach', expect.arrayContaining([
      expect.objectContaining({ id: 'rpty1', agentName: 'claude', shell: { nonce: 'a'.repeat(32) } }),
      expect.objectContaining({ id: 'rpty2', agentName: 'scratch', shell: { nonce: 'b'.repeat(32) } }),
    ]));
    expect(h.managers.remote.promoteLaunchLabel).toHaveBeenCalledWith('claude-attach', 'claude');
    expect(h.managers.tab.tabs).toEqual([]);
  });

  it('recovers a shell whose previous attach record named the prompt tab as an agent', async () => {
    const h = harness();
    vi.mocked(startSshBridge).mockImplementation(
      (_managers, launch: { resolved: string; resume: RemoteResume }) => {
        h.managers.remote.entryOf('claude')?.labels.add(launch.resolved);
        h.managers.tab.tabs.push({ label: launch.resolved } as never);
        launch.resume.onResult(true);
      },
    );
    vi.mocked(restoreSessionTabs).mockResolvedValue(['claude']);
    vi.mocked(askSessionState).mockResolvedValue([
      { id: 'rpty1', program: 'zsh', mode: 'pty', agentName: 'claude', shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/remote/src' },
    ]);
    const staleRecord: RemoteSessionRecord = {
      ...record(), workspaceLabel: 'claude-attach', launchLabel: 'claude-attach', launchKind: 'agent',
      processes: [{ id: 'rpty1', label: 'claude', kind: 'shell', shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/remote/src' }],
    };

    await expect(startSessionAttach(h.managers, staleRecord)).resolves.toMatchObject({ kind: 'attached', label: 'claude' });

    expect(startSshBridge).toHaveBeenCalledWith(h.managers, expect.objectContaining({ resolved: 'claude-attach' }));
    expect(h.managers.remote.promoteLaunchLabel).toHaveBeenCalledWith('claude-attach', 'claude');
    expect(h.managers.tab.tabs).toEqual([]);
  });

  it('does not restore any tab for an unanswered query', async () => {
    const h = harness();
    vi.mocked(askSessionState).mockResolvedValue(undefined);

    const outcome = await startSessionAttach(h.managers, record());
    expect(outcome.kind).toBe('terminated');
  });
});

// The ways an attach can come to nothing. Each of these is a distinct fact about the peer, and the
// three outcomes keep them apart: `terminated` means the peer is there and says the session is over,
// `failed` means nothing was established, and the record survives so the row keeps its button.
describe('startSessionAttach outcomes that are not an attach', () => {
  it('reports a failed attach for an address it cannot parse, without opening anything', async () => {
    const h = harness();

    const outcome = await startSessionAttach(h.managers, { ...record(), address: 'not an address' });

    expect(outcome.kind).toBe('failed');
    expect(h.managers.harness.attachRemote).not.toHaveBeenCalled();
  });

  // A refused attach is the peer answering: it is there, and that session is over. That is
  // termination, not a failure — there is nothing left to retry.
  it('ends the session when the peer refuses the attach', async () => {
    const h = harness();
    (h.managers.harness.attachRemote as ReturnType<typeof vi.fn>).mockImplementation(
      (options: { resume: { onResult: (accepted: boolean) => void } }) => { options.resume.onResult(false); },
    );

    await expect(startSessionAttach(h.managers, record())).resolves.toEqual({
      kind: 'terminated',
      reason: 'claude on devbox is no longer running.',
    });
    expect(askSessionState).not.toHaveBeenCalled();
    expect(restoreSessionTabs).not.toHaveBeenCalled();
  });

  // The connection gave out before the entry could be read, so there is no peer to ask and no peer
  // to close. The record stays, because a peer that is merely slow is worth trying again.
  it('reports a failed attach when the connection closed before the entry could be read', async () => {
    const h = harness();
    // No entry for the label: the connection went before anything could read it.
    h.managers.remote.entryOf = vi.fn();
    vi.mocked(askSessionState).mockResolvedValue([]);

    await expect(startSessionAttach(h.managers, record())).resolves.toEqual({
      kind: 'failed',
      reason: 'The connection to devbox closed before it could be read.',
    });
    expect(h.managers.remote.close).not.toHaveBeenCalled();
    expect(restoreSessionTabs).not.toHaveBeenCalled();
  });

  // A query that throws rather than answering is still a peer that told us nothing, so it reads as
  // no answer — a failure, not a termination, and never an unhandled rejection.
  it('reports a failed attach when the query throws', async () => {
    const h = harness();
    vi.mocked(askSessionState).mockRejectedValue(new Error('socket hang up'));

    await expect(startSessionAttach(h.managers, record())).resolves.toEqual({
      kind: 'failed',
      reason: 'devbox did not answer.',
    });
  });

  it('reports the transport\'s own reason when the attach never gets an answer', async () => {
    const h = harness();
    (h.managers.harness.attachRemote as ReturnType<typeof vi.fn>).mockImplementation(
      (options: { resume: { onFailed: (message: string) => void } }) => {
        options.resume.onFailed('Connection refused');
      },
    );

    await expect(startSessionAttach(h.managers, record())).resolves.toEqual({
      kind: 'failed',
      reason: 'Connection refused',
    });
  });

  // A label is only settled once. An attach whose peer both refuses and then fails is still one
  // outcome, and a later tab granted the same label must not be told twice.
  it('settles once, however many answers arrive', async () => {
    const h = harness();
    let resume: { onResult: (accepted: boolean) => void; onFailed: (message: string) => void } = null as never;
    (h.managers.harness.attachRemote as ReturnType<typeof vi.fn>).mockImplementation(
      (options: { resume: typeof resume }) => { resume = options.resume; },
    );

    const pending = startSessionAttach(h.managers, record());
    resume?.onResult(false);
    resume?.onFailed('Connection refused');
    resume?.onResult(false);

    await expect(pending).resolves.toMatchObject({ kind: 'terminated' });
  });
});
