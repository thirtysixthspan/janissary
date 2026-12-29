import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { TabManager } from '../../../tab/manager.js';
import type { Managers } from '../../../managers.js';
import type { FileSystemPort } from '../filesystem-port.js';
import type { RemoteChannel } from '../../../remote/channel/index.js';
import type { NavigatorListener } from '../../../remote/channel/types.js';
import { RemoteFileSystemPort } from './port/index.js';
import { ENDED_REASON } from './port/requests.js';
import {
  clearRemoteFileCache, clearRemoteFileCacheForWorkspace, forgetRemoteFilesOf, initRemoteFileCache,
  isRemoteCacheFile, materializeRemoteFile, remoteFileFor,
} from './file-cache.js';
import { saveFile } from '../../../editor/save.js';
import { openNavigatorFile } from '../manager/files.js';
import type { FilesTabState } from '../state.js';
import { notificationsTab, openNotificationsTab } from '../../../notifications/tab.js';
import { NotificationQueue } from '../../../notifications/queue.js';
import { contentHash, SAVE_CONFLICT_ERROR } from '../../../editor/save-conflict.js';
import { EDITOR_MAX_BYTES } from '../../../openers/editor.js';

function setup(writeFile: FileSystemPort['writeFile']) {
  const project = mkdtempSync(path.join(tmpdir(), 'janus-remote-cache-'));
  initRemoteFileCache(project);
  const filesystem = { writeFile } as FileSystemPort;
  const file = materializeRemoteFile(
    { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
    'src/notes.txt', Buffer.from('remote'),
    { filesystem, root: '/remote/ws', relPath: 'src/notes.txt', label: 'files' },
  );
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers);
  managers.editorWatch = { watch: vi.fn(), markSaved: vi.fn() } as unknown as Managers['editorWatch'];
  const url = managers.tab.registerFile(file);
  managers.tab.openEditorTab({ name: 'notes.txt', path: file, size: '6 B', url });
  return { managers, file, url };
}

function openHarness(
  readFile: FileSystemPort['readFile'], statRows: FileSystemPort['statRows'] = () => ({}),
) {
  const project = mkdtempSync(path.join(tmpdir(), 'janus-remote-open-'));
  initRemoteFileCache(project);
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers);
  managers.editorWatch = { watch: vi.fn(), markSaved: vi.fn() } as unknown as Managers['editorWatch'];
  managers.openFile = { edit: vi.fn(), run: vi.fn() } as unknown as Managers['openFile'];
  managers.remote = {
    workspaceLabelOf: vi.fn(() => 'creator'),
    entryOf: vi.fn(() => ({
      address: { destination: 'devbox' }, workspaceDir: '/remote/ws', workspaceLabel: 'creator',
    })),
  } as unknown as Managers['remote'];
  const state = {
    root: '/remote/ws', remote: { host: 'devbox', address: 'devbox' }, ownerLabel: 'joined',
    filesystem: { readFile, statRows } as FileSystemPort,
  } as FilesTabState;
  return { managers, state };
}

describe('remote file cache', () => {
  it('keeps same-named files at different roots separate and saves to their original destinations', async () => {
    const writeFile = vi.fn().mockResolvedValue({ ok: true });
    const { managers, file, url } = setup(writeFile);
    const filesystem = remoteFileFor(file)!.filesystem;
    const second = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
      'src/notes.txt', Buffer.from('other'), {
      filesystem, root: '/remote/ws/subdir', relPath: 'src/notes.txt', label: 'files',
    });
    const secondUrl = managers.tab.registerFile(second);
    managers.tab.openEditorTab({ name: 'notes.txt', path: second, size: '5 B', url: secondUrl });

    expect(second).not.toBe(file);
    expect(readFileSync(file, 'utf8')).toBe('remote');
    expect(readFileSync(second, 'utf8')).toBe('other');
    await saveFile(managers, url, 'first edit');
    await saveFile(managers, secondUrl, 'second edit');
    expect(writeFile.mock.calls).toEqual([
      ['/remote/ws', 'src/notes.txt', Buffer.from('first edit')],
      ['/remote/ws/subdir', 'src/notes.txt', Buffer.from('second edit')],
    ]);
    clearRemoteFileCacheForWorkspace({
      destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude',
    });
    expect(existsSync(file)).toBe(false);
    expect(existsSync(second)).toBe(false);
  });

  it('isolates entries sharing a host and workspace label, including cleanup', () => {
    const firstOwner = { destination: 'devbox', workspaceRoot: '/remote/one', workspaceLabel: 'claude' };
    const secondOwner = { destination: 'devbox', workspaceRoot: '/remote/two', workspaceLabel: 'claude' };
    initRemoteFileCache(mkdtempSync(path.join(tmpdir(), 'janus-remote-cache-')));
    const first = materializeRemoteFile(firstOwner, 'src/notes.txt', Buffer.from('one'), {
      filesystem: {} as FileSystemPort, root: '/remote/one', relPath: 'src/notes.txt', label: 'one',
    });
    const second = materializeRemoteFile(secondOwner, 'src/notes.txt', Buffer.from('two'), {
      filesystem: {} as FileSystemPort, root: '/remote/two', relPath: 'src/notes.txt', label: 'two',
    });

    clearRemoteFileCacheForWorkspace(firstOwner);

    expect(first).not.toBe(second);
    expect(existsSync(first)).toBe(false);
    expect(existsSync(second)).toBe(true);
    expect(remoteFileFor(first)).toBeUndefined();
    expect(remoteFileFor(second)?.root).toBe('/remote/two');
  });

  it('isolates SSH destinations with the same host and absolute file path', async () => {
    const firstWrite = vi.fn().mockResolvedValue({ ok: true });
    const secondWrite = vi.fn().mockResolvedValue({ ok: true });
    const { managers, file, url } = setup(firstWrite);
    const second = materializeRemoteFile(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
      'src/notes.txt', Buffer.from('other'),
      { filesystem: { writeFile: secondWrite } as FileSystemPort, root: '/remote/ws', relPath: 'src/notes.txt', label: 'other' },
    );
    const secondUrl = managers.tab.registerFile(second);
    managers.tab.openEditorTab({ name: 'notes.txt', path: second, size: '5 B', url: secondUrl });

    expect(second).not.toBe(file);
    await saveFile(managers, url, 'first edit');
    await saveFile(managers, secondUrl, 'second edit');
    clearRemoteFileCacheForWorkspace({
      destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude',
    });

    expect(firstWrite).toHaveBeenCalledWith('/remote/ws', 'src/notes.txt', Buffer.from('first edit'));
    expect(secondWrite).toHaveBeenCalledWith('/remote/ws', 'src/notes.txt', Buffer.from('second edit'));
    expect(existsSync(file)).toBe(false);
    expect(existsSync(second)).toBe(true);
    expect(remoteFileFor(file)).toBeUndefined();
    expect(remoteFileFor(second)?.filesystem.writeFile).toBe(secondWrite);
  });

  it('reuses the same cache identity when two roots reach the same remote file', () => {
    const { file } = setup(vi.fn(() => ({ ok: true })));
    const record = remoteFileFor(file)!;
    const same = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
      'notes.txt', Buffer.from('refreshed'), {
      ...record, root: '/remote/ws/src', relPath: 'notes.txt',
    });
    expect(same).toBe(file);
    expect(readFileSync(file, 'utf8')).toBe('refreshed');
    expect(remoteFileFor(file)).toMatchObject({ root: '/remote/ws/src', relPath: 'notes.txt' });
  });

  it('keeps the relative path and registration metadata', () => {
    const { file } = setup(vi.fn(() => ({ ok: true })));
    expect(file).toMatch(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/notes\.txt$/);
    expect(readFileSync(file, 'utf8')).toBe('remote');
    expect(remoteFileFor(file)?.relPath).toBe('src/notes.txt');
  });

  it('keeps an optional editor identity on the record it follows', () => {
    initRemoteFileCache(mkdtempSync(path.join(tmpdir(), 'janus-remote-cache-')));
    const filesystem = { writeFile: vi.fn() } as unknown as FileSystemPort;
    const editor = { authorizedRoot: '/source/workspace', sourceId: 'source-identity' };
    const owner = { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' };
    const file = materializeRemoteFile(owner, 'src/notes.txt', Buffer.from('remote'),
      { filesystem, root: '/remote/ws', relPath: 'src/notes.txt', label: 'files', ...editor });
    const plain = materializeRemoteFile(owner, 'src/plain.txt', Buffer.from('plain'),
      { filesystem, root: '/remote/ws', relPath: 'src/plain.txt', label: 'files' });

    expect(remoteFileFor(file)).toMatchObject(editor);
    expect(Object.hasOwn(remoteFileFor(plain)!, 'authorizedRoot')).toBe(false);
    expect(Object.hasOwn(remoteFileFor(plain)!, 'sourceId')).toBe(false);
  });

  it('materializes remote content under the canonical workspace before opening it', async () => {
    const readFile = vi.fn().mockResolvedValue(Buffer.from('from remote'));
    const { managers, state } = openHarness(readFile);
    await openNavigatorFile(managers, state, 'files', 'src/notes.txt', 'edit');
    expect(managers.openFile.edit).toHaveBeenCalledWith(
      expect.stringMatching(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/notes\.txt$/),
      expect.stringMatching(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/notes\.txt$/),
      'files',
    );
  });

  it('refuses open external without reading or opening the remote file', () => {
    const readFile = vi.fn();
    const { managers, state } = openHarness(readFile);
    openNotificationsTab(managers);
    openNavigatorFile(managers, state, 'files', 'src/notes.txt', 'open external');
    expect(readFile).not.toHaveBeenCalled();
    expect(managers.openFile.run).not.toHaveBeenCalled();
    expect(notificationsTab(managers)?.log.at(-1)?.output).toContain('cannot be opened externally');
  });

  it('refuses a remote open one byte over the ceiling before transferring the body', async () => {
    const readFile = vi.fn();
    const statRows = vi.fn(() => ({
      'src/notes.txt': { size: EDITOR_MAX_BYTES + 1, modified: 0, mode: 0 },
    }));
    const { managers, state } = openHarness(readFile, statRows);
    openNotificationsTab(managers);

    await openNavigatorFile(managers, state, 'files', 'src/notes.txt', 'edit');

    expect(statRows).toHaveBeenCalledWith('/remote/ws', ['src/notes.txt']);
    expect(readFile).not.toHaveBeenCalled();
    expect(managers.openFile.edit).not.toHaveBeenCalled();
    expect(notificationsTab(managers)?.log.at(-1)?.output).toContain('limit 16 MB');
  });

  it('focuses an existing editor without transferring or rewriting its cached file', async () => {
    const readFile = vi.fn().mockResolvedValue(Buffer.from('fresh remote'));
    const { managers, state } = openHarness(readFile);
    const owner = { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' };
    const filesystem = { writeFile: vi.fn() } as FileSystemPort;
    const record = { filesystem, root: '/remote/ws', relPath: 'src/notes.txt', label: 'files' };
    const file = materializeRemoteFile(owner, 'src/notes.txt', Buffer.from('cached'), record);
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name: 'notes.txt', path: file, size: '6 B', url });
    const tab = managers.tab.tabs.find((candidate) => candidate.editor)!;
    tab.editorDraft = { content: 'unsaved draft', updatedAt: Date.now() };
    const otherUrl = managers.tab.registerFile('/local/other.txt');
    managers.tab.openEditorTab({ name: 'other.txt', path: '/local/other.txt', size: '5 B', url: otherUrl });
    expect(managers.tab.cur().label).not.toBe(tab.label);

    await openNavigatorFile(managers, state, 'files', 'src/notes.txt', 'edit');

    expect(readFile).not.toHaveBeenCalled();
    expect(managers.openFile.edit).not.toHaveBeenCalled();
    expect(managers.tab.cur().label).toBe(tab.label);
    expect(readFileSync(file, 'utf8')).toBe('cached');
    expect(tab.editorDraft?.content).toBe('unsaved draft');
    expect(remoteFileFor(file)).toBe(record);
  });

  it('focuses an old editor after its harness closes without reopening write-back', async () => {
    const readFile = vi.fn().mockResolvedValue(Buffer.from('new remote'));
    const { managers, state } = openHarness(readFile);
    const owner = { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' };
    const port = { writeFile: vi.fn() } as FileSystemPort;
    const file = materializeRemoteFile(owner, 'src/notes.txt', Buffer.from('remote'), {
      filesystem: port, root: '/remote/ws', relPath: 'src/notes.txt', label: 'files',
    });
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name: 'notes.txt', path: file, size: '6 B', url });
    const tab = managers.tab.tabs.find((candidate) => candidate.editor)!;
    tab.editorDraft = { content: 'unsaved draft', updatedAt: Date.now() };
    forgetRemoteFilesOf(port);
    expect(remoteFileFor(file)).toBeUndefined();
    // A second authorized harness in the same workspace has its own live entry.
    vi.mocked(managers.remote.entryOf).mockReturnValue({
      address: { destination: 'devbox' }, workspaceDir: '/remote/ws', workspaceLabel: 'creator', closed: false,
    } as never);

    await openNavigatorFile(managers, state, 'files', 'src/notes.txt', 'edit');

    expect(readFile).not.toHaveBeenCalled();
    expect(managers.tab.cur().label).toBe(tab.label);
    expect(tab.editorDraft?.content).toBe('unsaved draft');
    expect(() => saveFile(managers, url, 'changed')).toThrow('file navigator is closed');
    expect(readFileSync(file, 'utf8')).toBe('remote');
  });

  it('saves the cache and writes the same content back to the remote port', async () => {
    const writeFile = vi.fn().mockResolvedValue({ ok: true });
    const { managers, file, url } = setup(writeFile);
    await saveFile(managers, url, 'changed');
    expect(readFileSync(file, 'utf8')).toBe('changed');
    expect(writeFile).toHaveBeenCalledWith('/remote/ws', 'src/notes.txt', Buffer.from('changed'));
  });

  it('keeps the editor draft when remote write-back fails', async () => {
    const { managers, url } = setup(vi.fn().mockResolvedValue({ ok: false, reason: 'read only' }));
    openNotificationsTab(managers);
    const tab = managers.tab.tabs.find((candidate) => candidate.editor);
    tab!.editorDraft = { content: 'changed', updatedAt: Date.now() };
    await expect(saveFile(managers, url, 'changed')).rejects.toThrow('read only');
    expect(tab?.editorDraft?.content).toBe('changed');
    expect(notificationsTab(managers)?.log.at(-1)?.output).toContain('Could not save remote file: read only');
  });

  // The cached copy follows the remote rather than leading it, so a write the remote refuses leaves
  // the two agreeing instead of the local copy holding content the remote never received.
  it('leaves the cached copy unchanged when the remote refuses the write', async () => {
    const { managers, file, url } = setup(vi.fn().mockResolvedValue({ ok: false, reason: 'read only' }));
    await expect(saveFile(managers, url, 'changed')).rejects.toThrow('read only');
    expect(readFileSync(file, 'utf8')).toBe('remote');
  });

  it('preserves a changed remote file, cache, and draft until the user confirms overwrite', async () => {
    let remoteContent = 'remote';
    const writeFile = vi.fn(async (_root: string, _relPath: string, content: Uint8Array, expectedHash?: string) => {
      if (expectedHash !== undefined && contentHash(remoteContent) !== expectedHash) {
        return { ok: false as const, reason: SAVE_CONFLICT_ERROR };
      }
      remoteContent = Buffer.from(content).toString('utf8');
      return { ok: true as const };
    });
    const { managers, file, url } = setup(writeFile);
    const tab = managers.tab.tabs.find((candidate) => candidate.editor)!;
    tab.editorDraft = { content: 'editor draft', updatedAt: Date.now() };
    remoteContent = 'changed remotely';

    await expect(saveFile(managers, url, 'editor draft', contentHash('remote'))).rejects.toThrow(SAVE_CONFLICT_ERROR);

    expect(remoteContent).toBe('changed remotely');
    expect(readFileSync(file, 'utf8')).toBe('remote');
    expect(tab.editorDraft?.content).toBe('editor draft');
    expect(writeFile).toHaveBeenLastCalledWith('/remote/ws', 'src/notes.txt', Buffer.from('editor draft'), contentHash('remote'));

    await saveFile(managers, url, 'editor draft');

    expect(remoteContent).toBe('editor draft');
    expect(readFileSync(file, 'utf8')).toBe('editor draft');
    expect(tab.editorDraft).toBeUndefined();
    expect(writeFile).toHaveBeenLastCalledWith('/remote/ws', 'src/notes.txt', Buffer.from('editor draft'));
  });

  it('forgets the files that wrote back through a disposed port, and only those', () => {
    const { file } = setup(vi.fn(() => ({ ok: true })));
    const other = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
      'src/other.txt', Buffer.from('x'),
      { filesystem: {} as FileSystemPort, root: '/remote/ws', relPath: 'src/other.txt', label: 'files-2' },
    );
    const disposed = remoteFileFor(file)!.filesystem;

    forgetRemoteFilesOf(disposed);

    expect(remoteFileFor(file)).toBeUndefined();
    expect(remoteFileFor(other)).toBeDefined();
    expect(isRemoteCacheFile(file)).toBe(true);
    expect(existsSync(file)).toBe(true);
  });

  // With its navigator gone the copy has no route back; a local-only save would report the file saved
  // while the remote kept the old content.
  it('refuses to save a cached copy whose navigator has closed, and leaves it unchanged', async () => {
    const writeFile = vi.fn().mockResolvedValue({ ok: true });
    const { managers, file, url } = setup(writeFile);
    openNotificationsTab(managers);
    forgetRemoteFilesOf(remoteFileFor(file)!.filesystem);

    expect(() => saveFile(managers, url, 'changed')).toThrow('file navigator is closed');
    expect(writeFile).not.toHaveBeenCalled();
    expect(readFileSync(file, 'utf8')).toBe('remote');
    expect(notificationsTab(managers)?.log.at(-1)?.output).toContain('file navigator is closed');
  });

  // The port stays in the cache record after its channel ends, so the save is refused with the
  // connection's own wording rather than the orphaned-record one, and the editor keeps its draft.
  it('reports the ended connection on a save through a released port and keeps the editor draft', async () => {
    initRemoteFileCache(mkdtempSync(path.join(tmpdir(), 'janus-remote-ended-')));
    let listener: NavigatorListener | undefined;
    const send = vi.fn();
    const channel = {
      attachNavigator: (_id: string, value: NavigatorListener) => { listener = value; },
      detachNavigator: vi.fn(),
      send,
    } as unknown as RemoteChannel;
    const port = new RemoteFileSystemPort(channel, 'files-1', Promise.resolve('/remote/ws'));
    const file = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
      'src/notes.txt', Buffer.from('remote'),
      { filesystem: port, root: '/remote/ws', relPath: 'src/notes.txt', label: 'files' },
    );
    const managers = {} as Managers;
    managers.notifications = new NotificationQueue();
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: vi.fn(), markSaved: vi.fn() } as unknown as Managers['editorWatch'];
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name: 'notes.txt', path: file, size: '6 B', url });
    const tab = managers.tab.tabs.find((candidate) => candidate.editor)!;
    tab.editorDraft = { content: 'unsaved draft', updatedAt: Date.now() };
    openNotificationsTab(managers);

    const pending = saveFile(managers, url, 'unsaved draft');
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ operation: 'write-file' })));
    listener?.onClose?.();

    await expect(pending).rejects.toThrow(ENDED_REASON);
    expect(tab.editorDraft?.content).toBe('unsaved draft');
    expect(tab.editor).toBeDefined();
    expect(readFileSync(file, 'utf8')).toBe('remote');
    expect(remoteFileFor(file)?.filesystem).toBe(port);
    expect(notificationsTab(managers)?.log.at(-1)?.output).toContain(ENDED_REASON);
  });

  it('counts only paths inside the cache as cached remote files', () => {
    const { file } = setup(vi.fn(() => ({ ok: true })));
    expect(isRemoteCacheFile(file)).toBe(true);
    expect(isRemoteCacheFile(path.join(tmpdir(), 'notes.txt'))).toBe(false);
  });

  it('removes one workspace without retaining its records', () => {
    const { file } = setup(vi.fn(() => ({ ok: true })));
    clearRemoteFileCacheForWorkspace({
      destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude',
    });
    expect(remoteFileFor(file)).toBeUndefined();
    expect(existsSync(file)).toBe(false);
  });
});

// The cache root and the record table are module state, so each of these needs a fresh import to
// stand where a process that has not yet run its boot sequence stands.
async function uninitialized() {
  vi.resetModules();
  return import('./file-cache.js');
}

const record = { filesystem: {} as FileSystemPort, root: '/ws', relPath: 'a.txt', label: 'files' };

describe('materializeRemoteFile before the cache is initialized', () => {
  it('refuses rather than writing outside any cache root', async () => {
    const fresh = await uninitialized();
    expect(() => {
      fresh.materializeRemoteFile(
        { destination: 'devbox', workspaceRoot: '/ws', workspaceLabel: 'claude' },
        'a.txt', Buffer.from('x'), record,
      );
    }).toThrow('Remote file cache is not initialized.');
  });
});

describe('materializeRemoteFile outside the cache', () => {
  // The relPath comes from a remote's own answer, so a `..` in it has to be refused here rather
  // than trusted: the cache is a real directory on this machine, and `records` is what the editor
  // later reads a file's owner out of.
  it('refuses a relPath that climbs out of the workspace', () => {
    initRemoteFileCache(mkdtempSync(path.join(tmpdir(), 'janus-remote-cache-')));
    expect(() => {
      materializeRemoteFile(
        { destination: 'devbox', workspaceRoot: '/ws', workspaceLabel: 'claude' },
        '../escaped.txt', Buffer.from('x'), record,
      );
    }).toThrow('The path is outside the remote file cache.');
  });

  it('sanitizes a host or workspace label that holds path separators', () => {
    const project = mkdtempSync(path.join(tmpdir(), 'janus-remote-cache-'));
    initRemoteFileCache(project);
    const file = materializeRemoteFile(
      { destination: '../devbox', workspaceRoot: '/ws', workspaceLabel: 'a/b' },
      'a.txt', Buffer.from('x'), record,
    );
    expect(file).toMatch(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/a\.txt$/);
    expect(existsSync(file)).toBe(true);
  });
});

describe('clearRemoteFileCacheForWorkspace before the cache is initialized', () => {
  it('removes nothing and throws nothing', async () => {
    const fresh = await uninitialized();
    expect(() => {
      fresh.clearRemoteFileCacheForWorkspace(
        { destination: 'devbox', workspaceRoot: '/ws', workspaceLabel: 'claude' },
      );
    }).not.toThrow();
  });
});

describe('clearRemoteFileCache', () => {
  it('removes every workspace and forgets every record', () => {
    const first = setup(vi.fn(() => ({ ok: true })));
    const kept = remoteFileFor(first.file);
    expect(kept).toBeDefined();

    clearRemoteFileCache();

    expect(remoteFileFor(first.file)).toBeUndefined();
    expect(existsSync(first.file)).toBe(false);
  });

  it('removes nothing and throws nothing before the cache is initialized', async () => {
    const fresh = await uninitialized();
    expect(() => { fresh.clearRemoteFileCache(); }).not.toThrow();
  });
});
