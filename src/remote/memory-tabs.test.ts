import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import type { RemoteEntry } from './attach.js';
import { RemoteMemoryTabs, restoreReadiness, storeReady } from './memory-tabs.js';
import { releasePluginRemoteResource } from '../plugins/remote-capabilities.js';

vi.mock('../plugins/remote-capabilities.js', () => ({ releasePluginRemoteResource: vi.fn() }));

const SESSION = 'session-1';
const PROCESS = 'remote-pty-1';

function tab(label: string, source?: { session: string; process: string; key: string }): Tab {
  return {
    label, number: 1, dotColor: '#fff',
    ...(source !== undefined && { memorySqlSource: source }),
  } as Tab;
}

function harness(label: string): Tab {
  return {
    ...tab(label), memory: true, remote: { address: 'devbox', host: 'devbox' },
    harness: { name: 'claude', program: 'claude', ptyId: PROCESS, status: 'running' },
  } as Tab;
}

function fixture() {
  const tabs = [
    harness('harness'),
    tab('sql-1', { session: SESSION, process: PROCESS, key: 'sqlite:remote:store' }),
  ];
  const closeTab = vi.fn((index: number) => { tabs.splice(index, 1); });
  const release = vi.fn();
  const clearRemoteTarget = vi.fn();
  const discardSqlArtifacts = vi.fn();
  const findIndex = vi.fn((label: string) => tabs.findIndex((candidate) => candidate.label === label));
  const managers = {
    tab: { tabs, closeTab, findIndex, byLabel: (label: string) => tabs.find((candidate) => candidate.label === label) },
    remote: {
      release, clearRemoteTarget,
      entryForSession: () => ({ channel: { requests: { discardSqlArtifacts } } }),
    },
  } as unknown as Managers;
  const entry = { channel: { sessionId: SESSION }, labels: new Set(['harness']) } as unknown as RemoteEntry;
  return { managers, entry, tabs, closeTab, release, clearRemoteTarget, discardSqlArtifacts };
}

describe('RemoteMemoryTabs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('closes the owned SQL tab when the channel ends or the process exits', () => {
    const channel = fixture();
    new RemoteMemoryTabs(channel.managers).channelEnded(channel.entry);
    expect(channel.closeTab).toHaveBeenCalledOnce();

    const process = fixture();
    new RemoteMemoryTabs(process.managers).processExited(SESSION, PROCESS);
    expect(process.closeTab).toHaveBeenCalledOnce();
  });

  it('leaves another process\'s SQL tab open', () => {
    const f = fixture();
    new RemoteMemoryTabs(f.managers).processExited(SESSION, 'other-process');
    expect(f.closeTab).not.toHaveBeenCalled();
  });

  it('closes the owned SQL tab when the harness tab is released', () => {
    const f = fixture();
    new RemoteMemoryTabs(f.managers).tabReleased('harness', f.entry);
    expect(f.closeTab).toHaveBeenCalledOnce();
  });

  it('releases the channel hold and remote target when the SQL tab itself closes', () => {
    const f = fixture();
    new RemoteMemoryTabs(f.managers).tabReleased('sql-1', f.entry);
    expect(f.release).toHaveBeenCalledWith('sql-1');
    expect(f.clearRemoteTarget).toHaveBeenCalled();
    expect(releasePluginRemoteResource).toHaveBeenCalledWith('sql-1');
    expect(f.tabs[1]?.memorySqlSource).toBeUndefined();
    expect(f.closeTab).not.toHaveBeenCalled();
    expect(f.discardSqlArtifacts).toHaveBeenCalledExactlyOnceWith(PROCESS);
  });

  it('discards staged artifacts when the channel ends', () => {
    const f = fixture();
    new RemoteMemoryTabs(f.managers).channelEnded(f.entry);
    expect(f.discardSqlArtifacts).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});

describe('remote memory readiness', () => {
  beforeEach(() => vi.clearAllMocks());

  it('marks the harness that owns the process ready from a store-ready frame', () => {
    const f = fixture();
    storeReady(f.managers, f.entry, { type: 'store-ready', id: PROCESS, store: 'store-1' });
    expect(f.tabs[0]).toMatchObject({ memoryStoreId: 'store-1', memoryReady: true });
  });

  it('restores and clears readiness from the far process list on attach', () => {
    const f = fixture();
    restoreReadiness(f.managers, f.entry, [{ id: PROCESS, program: 'claude', mode: 'pty', store: 'store-1' }]);
    expect(f.tabs[0]).toMatchObject({ memoryStoreId: 'store-1', memoryReady: true });

    restoreReadiness(f.managers, f.entry, [{ id: PROCESS, program: 'claude', mode: 'pty' }]);
    expect(f.tabs[0]).toMatchObject({ memoryStoreId: undefined, memoryReady: false });
  });
});
