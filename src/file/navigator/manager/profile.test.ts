import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { closeTabState } from './profile.js';
import { watchDir } from '../watch.js';
import { initRemoteFileCache, materializeRemoteFile, remoteFileFor } from '../remote/file-cache.js';
import type { FileSystemPort } from '../filesystem-port.js';
import type { FilesTabState } from '../state.js';
import type { Managers } from '../../../managers.js';
import type { Tab } from '../../../tab/types.js';

function tabFor(state: FilesTabState): Tab {
  return {
    label: 'files',
    runtime: { busy: false, context: [], queue: [], filesState: state },
  } as unknown as Tab;
}

function managersFor(tab: Tab): Managers {
  return { tab: { byLabel: (label: string) => (label === 'files' ? tab : undefined) } } as unknown as Managers;
}

describe('closeTabState', () => {
  // A cached file's record names the port it writes back through; closing the navigator disposes that
  // port, so the record has to go with it or a later save would be sent through a dead port.
  it('disposes the tab\'s port and forgets the remote files that wrote back through it', () => {
    initRemoteFileCache(mkdtempSync(path.join(tmpdir(), 'janus-close-state-')));
    const filesystem = { dispose: vi.fn() } as unknown as FileSystemPort;
    const file = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
      'a.txt', Buffer.from('x'),
      { filesystem, root: '/remote/ws', relPath: 'a.txt', label: 'files' },
    );
    const state = { filesystem, watchers: new Map(), pendingWatchers: new Map() } as unknown as FilesTabState;
    const tab = tabFor(state);

    closeTabState(tab);

    expect(filesystem.dispose).toHaveBeenCalledOnce();
    expect(remoteFileFor(file)).toBeUndefined();
    expect(tab.runtime?.filesState).toBeUndefined();
  });

  it('revokes a pending watch and stops its handle when it arrives after tab close', async () => {
    const late = { stop: vi.fn() };
    const request = Promise.withResolvers<typeof late>();
    const filesystem = {
      watch: vi.fn(() => request.promise),
      dispose: vi.fn(),
    } as unknown as FileSystemPort;
    const state = {
      root: '/remote/ws', filesystem, watchers: new Map(), pendingWatchers: new Map(),
    } as unknown as FilesTabState;
    const tab = tabFor(state);
    watchDir(managersFor(tab), 'files', '/remote/ws/src', 'src', vi.fn());

    closeTabState(tab);
    request.resolve(late);
    await Promise.resolve();
    await Promise.resolve();

    expect(late.stop).toHaveBeenCalledOnce();
    expect(state.watchers.size).toBe(0);
    expect(state.pendingWatchers.size).toBe(0);
    expect(tab.runtime?.filesState).toBeUndefined();
  });
});
