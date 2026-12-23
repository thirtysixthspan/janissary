import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import type { ClientFrame } from '../protocol-frames.js';
import type { RemoteEntry } from './attach.js';
import { CaptureRequestTracker } from './channel/capture.js';
import { ChannelRequests } from './channel/requests.js';
import { RemoteMemoryTabs, restoreReadiness, storeReady } from './memory-tabs.js';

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
  const releaseRemoteFilesystem = vi.fn();
  const clearRemoteTarget = vi.fn();
  const discardSqlArtifacts = vi.fn();
  const findIndex = vi.fn((label: string) => tabs.findIndex((candidate) => candidate.label === label));
  const managers = {
    tab: { tabs, closeTab, findIndex, byLabel: (label: string) => tabs.find((candidate) => candidate.label === label) },
    plugins: { releaseRemoteFilesystem },
    remote: {
      release, clearRemoteTarget,
      entryForSession: () => ({ channel: { requests: { discardSqlArtifacts } } }),
    },
  } as unknown as Managers;
  const entry = { channel: { sessionId: SESSION }, labels: new Set(['harness']) } as unknown as RemoteEntry;
  return { managers, entry, tabs, closeTab, release, releaseRemoteFilesystem, clearRemoteTarget, discardSqlArtifacts };
}

async function completedTransfer() {
  const requests = new ChannelRequests(new CaptureRequestTracker());
  const send: (frame: ClientFrame) => void = () => {};
  const pending = requests.sqlRequest(true, { session: SESSION, process: PROCESS, request: 'q1' }, 'store', { action: 'schema' }, send);
  requests.resolve({
    type: 'sql-reply', id: PROCESS, request: 'q1',
    result: { kind: 'export', requestId: 'q1', database: 'store', path: '', name: 'orders.csv', size: '3 B', rows: 1 },
  });
  const text = 'a,b';
  requests.sqlArtifactChunk({
    type: 'sql-artifact-chunk', id: PROCESS, request: 'q1', index: 0, total: 1,
    length: Buffer.byteLength(text), bytes: Buffer.from(text).toString('base64'), final: true,
  });
  const reply = await pending;
  return { requests, staged: (reply.result as { path: string }).path };
}

function managersFor(requests: ChannelRequests): Managers {
  const tabs = [
    harness('harness'),
    tab('sql-1', { session: SESSION, process: PROCESS, key: 'sqlite:remote:store' }),
  ];
  return {
    tab: {
      tabs,
      closeTab: vi.fn((index: number) => { tabs.splice(index, 1); }),
      findIndex: vi.fn((label: string) => tabs.findIndex((candidate) => candidate.label === label)),
      byLabel: (label: string) => tabs.find((candidate) => candidate.label === label),
    },
    remote: {
      release: vi.fn(),
      clearRemoteTarget: vi.fn(),
      entryForSession: () => ({ channel: { requests } }),
    },
    plugins: { releaseRemoteFilesystem: vi.fn() },
  } as unknown as Managers;
}

function remoteEntry(): RemoteEntry {
  return { channel: { sessionId: SESSION }, labels: new Set(['harness']) } as unknown as RemoteEntry;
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
    expect(f.clearRemoteTarget).toHaveBeenCalledWith(f.tabs[1]);
    expect(f.releaseRemoteFilesystem).toHaveBeenCalledWith('sql-1');
    expect(f.releaseRemoteFilesystem).toHaveBeenCalledBefore(f.release);
    expect(f.tabs[1]?.memorySqlSource).toBeUndefined();
    expect(f.closeTab).not.toHaveBeenCalled();
    expect(f.discardSqlArtifacts).toHaveBeenCalledExactlyOnceWith(PROCESS);
  });

  it('discards staged artifacts when the channel ends', () => {
    const f = fixture();
    new RemoteMemoryTabs(f.managers).channelEnded(f.entry);
    expect(f.discardSqlArtifacts).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it('deletes a completed transfer\'s staged directory on tab release and on channel end', async () => {
    const released = await completedTransfer();
    expect(existsSync(released.staged)).toBe(true);
    new RemoteMemoryTabs(managersFor(released.requests)).tabReleased('sql-1', remoteEntry());
    expect(existsSync(released.staged)).toBe(false);

    const ended = await completedTransfer();
    expect(existsSync(ended.staged)).toBe(true);
    new RemoteMemoryTabs(managersFor(ended.requests)).channelEnded(remoteEntry());
    expect(existsSync(ended.staged)).toBe(false);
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
