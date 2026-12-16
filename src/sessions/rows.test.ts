import { describe, expect, it } from 'vitest';
import { composeSessionRows, type SessionChannel, type SessionsSnapshot } from './rows.js';
import type { RemoteSessionRecord } from './store.js';

function snapshot(overrides: Partial<SessionsSnapshot> = {}): SessionsSnapshot {
  return { channels: [], ssh: [], detached: [], terminated: [], ...overrides };
}

function channel(overrides: Partial<SessionChannel> = {}): SessionChannel {
  return {
    launchLabel: 'claude',
    host: 'devbox',
    destination: 'devbox',
    workspace: '/srv/proj/.janissary/workspace/claude',
    session: '11111111-2222-3333-4444-555555555555',
    provisioning: false,
    reconnecting: false,
    members: [{ label: 'claude', name: 'claude', kind: 'harness', activity: 100 }],
    ...overrides,
  };
}

function record(overrides: Partial<RemoteSessionRecord> = {}): RemoteSessionRecord {
  return {
    session: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    address: 'devbox',
    destination: 'devbox',
    host: 'devbox',
    workspaceLabel: 'claude-2',
    workspaceDir: '/srv/proj/.janissary/workspace/claude-2',
    launchLabel: 'claude-2',
    launchKind: 'harness',
    processes: [{ id: 'spawn-1', label: 'claude-2', kind: 'harness' }],
    activity: 50,
    ...overrides,
  };
}

describe('composeSessionRows live channels', () => {
  it('reads a channel with a landed workspace as active', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel()] }));
    expect(row.state).toBe('active');
    expect(row.kind).toBe('harness');
    expect(row.host).toBe('devbox');
    expect(row.name).toBe('claude');
  });

  it('reads a channel whose clone has not landed as provisioning', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel({ provisioning: true })] }));
    expect(row.state).toBe('provisioning');
  });

  // Separating this from active is what explains an unresponsive remote tab: the tabs are open, the
  // transport is gone, and janissary is already retrying.
  it('reads a channel mid-backoff as reconnecting', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel({ reconnecting: true })] }));
    expect(row.state).toBe('reconnecting');
  });

  // Decision 10: on a row that is already retrying, attach means "try now" — the same verb as a
  // parked session's, because it is the same request, and the state is what says which wait it ends.
  it('offers attach on a reconnecting row, beside the detach and terminate controls it still has', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel({ reconnecting: true })] }));
    expect(row.actions).toEqual(['focus', 'attach', 'detach', 'diff', 'terminate']);
  });

  it('offers no attach on a row whose transport is healthy', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel()] }));
    expect(row.actions).not.toContain('attach');
  });

  it('leaves a joined row of a reconnecting channel with focus and close alone', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({
        reconnecting: true,
        members: [
          { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
          { label: 'bekir', name: 'bekir', kind: 'shell', activity: 90 },
        ],
      })],
    }));
    expect(rows[1].actions).toEqual(['focus', 'close', 'diff']);
  });

  it('carries the full destination and workspace path for the tooltip', () => {
    const [row] = composeSessionRows(snapshot({
      channels: [channel({ destination: 'admin@devbox', workspace: '/srv/ws' })],
    }));
    expect(row.destination).toBe('admin@devbox');
    expect(row.workspace).toBe('/srv/ws');
  });

  it('puts the channel\'s saved launch name on the launching row and every joined row', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({
        hostName: 'lab',
        members: [
          { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
          { label: 'bekir', name: 'bekir', kind: 'shell', activity: 90 },
        ],
      })],
    }));
    expect(rows.map((row) => row.hostName)).toEqual(['lab', 'lab']);
  });

  it('keeps the saved launch name on a reconnecting channel row', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel({ hostName: 'lab', reconnecting: true })] }));
    expect(row.hostName).toBe('lab');
  });

  it('leaves the saved launch name off a channel launched by a literal destination', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel()] }));
    expect(row.hostName).toBeUndefined();
  });

  it('offers focus, detach, and terminate on the launching row', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel()] }));
    expect(row.actions).toEqual(['focus', 'detach', 'diff', 'terminate']);
    expect(row.joined).toBe(false);
  });

  // The control stays where the eye expects it while the clone lands; the row's state is what says
  // it cannot be pressed yet.
  it('keeps detach on a provisioning row rather than making the control appear later', () => {
    const [row] = composeSessionRows(snapshot({ channels: [channel({ provisioning: true })] }));
    expect(row.actions).toContain('detach');
    expect(row.actions).not.toContain('terminate');
  });

  it('offers focus and close on a joined row, never detach', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({
        members: [
          { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
          { label: 'bekir', name: 'bekir', kind: 'shell', activity: 90 },
        ],
      })],
    }));
    expect(rows[1].actions).toEqual(['focus', 'close', 'diff']);
    expect(rows[1].joined).toBe(true);
  });

  // A child tab live on the channel is a joined row under its parent — the row that returns on
  // reattach after being hidden while the parent was detached.
  it('shows a live child harness tab as a joined row under the launching row', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({
        members: [
          { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
          { label: 'opencode-run-1', name: 'opencode-run-1', kind: 'harness', activity: 95 },
        ],
      })],
    }));
    expect(rows[1]).toMatchObject({ label: 'opencode-run-1', kind: 'harness', joined: true });
    expect(rows[1].actions).toEqual(['focus', 'close', 'diff']);
  });

  it('marks a navigator riding the channel as joined and closable', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({
        members: [
          { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
          { label: 'files', name: '$workspace/claude', kind: 'navigator', activity: 80 },
        ],
      })],
    }));
    expect(rows[1].kind).toBe('navigator');
    expect(rows[1].actions).toEqual(['focus', 'close', 'diff']);
  });
});

// The channel survives its launching tab's closure while joined tabs keep it alive; the destroy-only
// path this replaces closed the last tab and took the park option with it.
describe('composeSessionRows channels without their launching member', () => {
  function launchAbsent(overrides: Partial<SessionChannel> = {}): SessionChannel {
    return channel({
      members: [{ label: 'bekir', name: 'bekir', kind: 'shell', activity: 90 }],
      ...overrides,
    });
  }

  it('offers the park path on a surviving row of a launch-member-less channel', () => {
    const [row] = composeSessionRows(snapshot({ channels: [launchAbsent()] }));
    expect(row.actions).toEqual(['focus', 'detach', 'diff', 'terminate']);
    expect(row.joined).toBe(true);
  });

  it('offers try-now detach on a surviving row while the channel is reconnecting', () => {
    const [row] = composeSessionRows(snapshot({ channels: [launchAbsent({ reconnecting: true })] }));
    expect(row.actions).toEqual(['focus', 'attach', 'detach', 'diff', 'terminate']);
  });

  it('keeps a channel with its launching member present at per-member actions', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({
        members: [
          { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
          { label: 'bekir', name: 'bekir', kind: 'shell', activity: 90 },
        ],
      })],
    }));
    expect(rows[0].actions).toEqual(['focus', 'detach', 'diff', 'terminate']);
    expect(rows[1].actions).toEqual(['focus', 'close', 'diff']);
  });

  // The control stays where the eye expects it while the clone lands; the row's state is what says
  // it cannot be pressed yet, which is the treatment `detach` already has.
  it('offers diff on a row whose workspace has not landed, with the state carrying the wait', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({ workspace: '', provisioning: true, members: [
        { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
        { label: 'bekir', name: 'bekir', kind: 'shell', activity: 90 },
      ] })],
    }));
    expect(rows[0].actions).toContain('diff');
    expect(rows[0].state).toBe('provisioning');
    expect(rows[1].actions).toEqual(['focus', 'close', 'diff']);
    expect(rows[1].state).toBe('provisioning');
  });
});

describe('composeSessionRows ssh tabs', () => {
  it('lists an ssh tab as its own active row with no session', () => {
    const [row] = composeSessionRows(snapshot({
      ssh: [{ label: 'build-01', host: 'build-01', destination: 'build-01', activity: 70 }],
    }));
    expect(row).toMatchObject({ kind: 'ssh', name: 'ssh', state: 'active', joined: false });
    expect(row.session).toBeUndefined();
  });

  // No janissary peer behind it, so there is nothing to park and nothing to come back to.
  it('offers an ssh row focus and close and nothing else', () => {
    const [row] = composeSessionRows(snapshot({
      ssh: [{ label: 'build-01', host: 'build-01', destination: 'build-01', activity: 70 }],
    }));
    expect(row.actions).toEqual(['focus', 'close']);
  });

  it('carries the saved launch name of an ssh tab opened from a saved host', () => {
    const [row] = composeSessionRows(snapshot({
      ssh: [{ label: 'build-01', host: 'build-01', hostName: 'lab', destination: 'build-01', activity: 70 }],
    }));
    expect(row.hostName).toBe('lab');
  });

  it('leaves the saved launch name off an ssh tab opened from a literal destination', () => {
    const [row] = composeSessionRows(snapshot({
      ssh: [{ label: 'build-01', host: 'build-01', destination: 'build-01', activity: 70 }],
    }));
    expect(row.hostName).toBeUndefined();
  });
});

describe('composeSessionRows detached records', () => {
  it('contributes one row per process still alive on the peer', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{
        record: record({
          processes: [
            { id: 'spawn-1', label: 'claude-2', kind: 'harness' },
            { id: 'spawn-2', label: 'bekir-2', kind: 'shell' },
          ],
        }),
      }],
    }));
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.state)).toEqual(['detached', 'detached']);
    expect(rows.map((row) => row.name)).toEqual(['claude-2', 'bekir-2']);
  });

  // A child tab rides its parent's connection and returns from the far side's inventory on
  // reattach, so while the parent is parked it gets no row of its own — grandchildren likewise.
  it('shows no row for a detached session\'s child or grandchild harness processes', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{
        record: record({
          processes: [
            { id: 'spawn-1', label: 'claude-2', kind: 'harness', harness: 'claude' },
            { id: 'spawn-2', label: 'opencode-run-1', kind: 'harness', harness: 'opencode' },
            { id: 'spawn-3', label: 'codex-run-1', kind: 'harness', harness: 'codex' },
          ],
        }),
      }],
    }));
    expect(rows.map((row) => row.name)).toEqual(['claude-2']);
    expect(rows[0].actions).toEqual(['attach', 'terminate']);
  });

  // Records written before a child process carried its own label name it with the launch label a
  // second time; the duplicate must not read as a second row for the parent.
  it('shows one harness row for a legacy record naming a child with the launch label', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{
        record: record({
          processes: [
            { id: 'spawn-1', label: 'claude-2', kind: 'harness', harness: 'claude' },
            { id: 'spawn-2', label: 'claude-2', kind: 'harness', harness: 'opencode' },
          ],
        }),
      }],
    }));
    expect(rows.map((row) => row.id)).toEqual(['aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:spawn-1']);
  });

  it('still lists a detached shell beside the launching harness when a child harness is hidden', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{
        record: record({
          processes: [
            { id: 'spawn-1', label: 'claude-2', kind: 'harness', harness: 'claude' },
            { id: 'spawn-2', label: 'opencode-run-1', kind: 'harness', harness: 'opencode' },
            { id: 'spawn-3', label: 'bekir-2', kind: 'shell', shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/srv/ws' },
          ],
        }),
      }],
    }));
    expect(rows.map((row) => row.name)).toEqual(['claude-2', 'bekir-2']);
    expect(rows[1]).toMatchObject({ kind: 'shell', joined: true, actions: ['attach'] });
  });

  it('lists a detached shell with kind shell', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{
        record: record({
          launchKind: 'shell',
          processes: [{
            id: 'spawn-shell', label: 'shell-2', kind: 'shell', shell: { nonce: 'a'.repeat(32) },
            offline: true, cwd: '/srv/ws/src',
          }],
        }),
      }],
    }));

    expect(rows[0]).toMatchObject({ kind: 'shell', name: 'shell-2', label: 'shell-2' });
  });

  it('keys each row on the session and the spawn id, so two peers never collide', () => {
    const rows = composeSessionRows(snapshot({ detached: [{ record: record() }] }));
    expect(rows[0].id).toBe('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:spawn-1');
    expect(rows[0].session).toBe('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  });

  it('carries the saved launch name from the record onto a detached row', () => {
    const [row] = composeSessionRows(snapshot({ detached: [{ record: record({ hostName: 'lab' }) }] }));
    expect(row.hostName).toBe('lab');
  });

  it('leaves the saved launch name off a detached row without one', () => {
    const [row] = composeSessionRows(snapshot({ detached: [{ record: record() }] }));
    expect(row.hostName).toBeUndefined();
  });

  it('offers attach and end on the launching row', () => {
    const rows = composeSessionRows(snapshot({ detached: [{ record: record() }] }));
    expect(rows[0].actions).toEqual(['attach', 'terminate']);
  });

  // One ssh connection serves the whole session, so the rows are a view of one thing: pressing
  // attach on any of them brings the peer back.
  it('offers attach alone on a joined row', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{
        record: record({
          processes: [
            { id: 'spawn-1', label: 'claude-2', kind: 'harness' },
            { id: 'spawn-2', label: 'bekir-2', kind: 'shell' },
          ],
        }),
      }],
    }));
    expect(rows[1].actions).toEqual(['attach']);
  });

  // "Forget this" must not be the easy way past a session that is merely slow to answer.
  it('offers no trash button until an attempt has failed to reach the host', () => {
    const rows = composeSessionRows(snapshot({ detached: [{ record: record() }] }));
    expect(rows[0].actions).not.toContain('forget');
    expect(rows[0].failure).toBeUndefined();
  });

  it('earns the trash button once an attempt has failed, and reports what failed', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{ record: record(), failure: 'devbox: Connection timed out' }],
    }));
    expect(rows[0].actions).toEqual(['attach', 'terminate', 'forget']);
    expect(rows[0].failure).toBe('devbox: Connection timed out');
  });

  it('leaves a joined row of a failed session with attach alone', () => {
    const rows = composeSessionRows(snapshot({
      detached: [{
        record: record({
          processes: [
            { id: 'spawn-1', label: 'claude-2', kind: 'harness' },
            { id: 'spawn-2', label: 'bekir-2', kind: 'shell' },
          ],
        }),
        failure: 'devbox: Connection timed out',
      }],
    }));
    expect(rows[1].actions).toEqual(['attach']);
  });
});

describe('composeSessionRows terminated sessions', () => {
  it('lists a terminated session with nothing on offer but clearing the row', () => {
    const [row] = composeSessionRows(snapshot({
      terminated: [{
        session: 'cccccccc-dddd-eeee-ffff-000000000000',
        host: 'devbox',
        destination: 'devbox',
        workspace: '/srv/ws',
        label: 'claude-3',
        name: 'claude-3',
        kind: 'harness',
        activity: 10,
      }],
    }));
    expect(row.state).toBe('terminated');
    expect(row.actions).toEqual(['forget']);
  });

  it('carries the saved launch name onto a terminated row', () => {
    const [row] = composeSessionRows(snapshot({
      terminated: [{
        session: 'cccccccc-dddd-eeee-ffff-000000000000',
        host: 'devbox', hostName: 'lab', destination: 'devbox', workspace: '/srv/ws',
        label: 'claude-3', name: 'claude-3', kind: 'harness', activity: 10,
      }],
    }));
    expect(row.hostName).toBe('lab');
  });
});

describe('composeSessionRows ordering', () => {
  it('orders groups by their launching row, newest first', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({ launchLabel: 'old', members: [{ label: 'old', name: 'old', kind: 'harness', activity: 10 }] })],
      ssh: [{ label: 'newer', host: 'build-01', destination: 'build-01', activity: 500 }],
    }));
    expect(rows.map((row) => row.label)).toEqual(['newer', 'old']);
  });

  // Sorting every row by its own activity would scatter a group across the list and hide exactly
  // what a single detach would take with it.
  it('keeps a group\'s members under their launching row regardless of their own activity', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({
        members: [
          { label: 'claude', name: 'claude', kind: 'harness', activity: 100 },
          { label: 'bekir', name: 'bekir', kind: 'shell', activity: 900 },
        ],
      })],
      ssh: [{ label: 'build-01', host: 'build-01', destination: 'build-01', activity: 500 }],
    }));
    expect(rows.map((row) => row.label)).toEqual(['build-01', 'claude', 'bekir']);
  });

  it('interleaves live, detached, and terminated groups on one activity ordering', () => {
    const rows = composeSessionRows(snapshot({
      channels: [channel({ members: [{ label: 'claude', name: 'claude', kind: 'harness', activity: 300 }] })],
      detached: [{ record: record({ activity: 400 }) }],
      terminated: [{
        session: 'cccccccc-dddd-eeee-ffff-000000000000',
        host: 'devbox', destination: 'devbox', workspace: '/srv/ws',
        label: 'gone', name: 'gone', kind: 'harness', activity: 200,
      }],
    }));
    expect(rows.map((row) => row.state)).toEqual(['detached', 'active', 'terminated']);
  });

  it('composes nothing from an empty snapshot', () => {
    expect(composeSessionRows(snapshot())).toEqual([]);
  });

  it('drops a channel that holds no tabs at all rather than emitting a headless group', () => {
    expect(composeSessionRows(snapshot({ channels: [channel({ members: [] })] }))).toEqual([]);
  });
});
