import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createNavigatorDirectory, createNavigatorFile, openNavigatorFile } from './files.js';
import { initRemoteFileCache, materializeRemoteFile, remoteCacheFilePath, remoteFileFor } from '../remote/file-cache.js';
import { ENDED_REASON } from '../remote/port/requests.js';
import { NOTIFICATIONS_LABEL } from '../../../notifications/tab.js';
import { NotificationQueue } from '../../../notifications/queue.js';
import type { FilesTabState } from '../state.js';
import type { FileSystemPort } from '../filesystem-port.js';
import type { Managers } from '../../../managers.js';
import { deferred } from '../../../deferred.js';
import { EDITOR_MAX_BYTES } from '../../../openers/editor.js';

let projects: string[] = [];

afterEach(() => {
  for (const project of projects) rmSync(project, { recursive: true, force: true });
  projects = [];
});

function project(): string {
  const created = mkdtempSync(path.join(tmpdir(), 'janus-manager-files-'));
  projects.push(created);
  return created;
}

function makeManagers() {
  const active = { label: 'files', dotColor: 'blue', log: [] };
  const notifications = { label: NOTIFICATIONS_LABEL, view: 'notifications', log: [] };
  const editor = { label: 'editor-1', log: [], editor: { path: '' } };
  const tabs = [active, notifications, editor];
  const edit = vi.fn((_command: string, _file: string, _label: string) => editor);
  const editAsText = vi.fn();
  const run = vi.fn(async () => {});
  const append = vi.fn();
  const workspaceLabelOf = vi.fn(() => 'creator' as string | undefined);
  const entryOf = vi.fn(() => ({
    address: { destination: 'alice@devbox' }, workspaceDir: '/remote/ws', workspaceLabel: 'creator',
  }));
  const openEditorTab = vi.fn(() => 'editor-1');
  const managers = {
    tab: { tabs, cur: () => active, byLabel: () => active, append, openEditorTab },
    openFile: { edit, editAsText, run },
    remote: { workspaceLabelOf, entryOf },
    notifications: new NotificationQueue(),
  } as unknown as Managers;
  return { managers, edit, editAsText, run, append, openEditorTab, workspaceLabelOf, entryOf, editor };
}

function stateFor(filesystem: Partial<FileSystemPort>, ownerLabel?: string): FilesTabState {
  return { root: project(), filesystem, ownerLabel } as unknown as FilesTabState;
}

function remoteState(filesystem: Partial<FileSystemPort>, ownerLabel?: string): FilesTabState {
  return {
    root: '/remote/ws', filesystem: { statRows: () => ({}), ...filesystem }, ownerLabel,
    remote: { host: 'devbox', address: 'devbox' },
  } as unknown as FilesTabState;
}

const readFile = () => vi.fn().mockResolvedValue(Buffer.from('remote bytes'));

describe('openNavigatorFile', () => {
  it('keeps the read destination when the navigator changes root and port before the answer', async () => {
    initRemoteFileCache(project());
    const { managers, edit } = makeManagers();
    const answer = deferred<Uint8Array>();
    const filesystem = { readFile: vi.fn(() => answer.promise) };
    const state = remoteState(filesystem, 'joined');
    const opening = openNavigatorFile(managers, state, 'files', 'a.ts', 'edit');
    state.root = '/remote/ws/other';
    state.filesystem = {} as FileSystemPort;
    await vi.waitFor(() => expect(filesystem.readFile).toHaveBeenCalledWith('/remote/ws', 'a.ts'));
    answer.resolve(Buffer.from('original'));
    await opening;
    const file = edit.mock.calls[0][1];
    expect(remoteFileFor(file)).toMatchObject({ root: '/remote/ws', filesystem, relPath: 'a.ts' });
  });

  it('opens a local file for edit in a tab of its own', () => {
    const { managers, edit, run } = makeManagers();
    const state = stateFor({});
    openNavigatorFile(managers, state, 'files', 'src/a.ts', 'edit');
    const absolute = path.join(state.root, 'src/a.ts');
    expect(edit).toHaveBeenCalledWith(`edit ${absolute}`, absolute, 'files');
    expect(run).not.toHaveBeenCalled();
  });

  it('bypasses the normal edit action when the chooser requests a plain-text edit', () => {
    const { managers, edit, editAsText, run } = makeManagers();
    const state = stateFor({});
    openNavigatorFile(managers, state, 'files', 'store.sqlite', 'edit text');
    expect(editAsText).toHaveBeenCalledWith(path.join(state.root, 'store.sqlite'), 'files');
    expect(edit).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('runs a local file under the chosen opener rather than editing it', () => {
    const { managers, edit, run } = makeManagers();
    const state = stateFor({});
    openNavigatorFile(managers, state, 'files', 'src/a.ts', 'preview');
    expect(run).toHaveBeenCalledWith(`preview ${path.join(state.root, 'src/a.ts')}`, 'files');
    expect(edit).not.toHaveBeenCalled();
  });

  it('caches a remote file under the workspace the remote names', async () => {
    initRemoteFileCache(project());
    const { managers, edit } = makeManagers();
    await openNavigatorFile(managers, remoteState({ readFile: readFile() }, 'joined'), 'files', 'a.ts', 'edit');
    expect(edit).toHaveBeenCalledWith(
      expect.stringMatching(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/a\.ts$/), expect.any(String), 'files',
    );
  });

  it('uses the owning entry identity for remote file cache ownership', async () => {
    initRemoteFileCache(project());
    const harness = makeManagers();
    await openNavigatorFile(harness.managers, remoteState({ readFile: readFile() }, 'joined'), 'files', 'a.ts', 'edit');
    const file = harness.edit.mock.calls[0][1];
    expect(file).toMatch(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/a\.ts$/);
    expect(harness.entryOf).toHaveBeenCalledWith('joined');
  });

  it('puts the caller authorization on the materialized record', async () => {
    initRemoteFileCache(project());
    const { managers, edit } = makeManagers();
    await openNavigatorFile(managers, remoteState({ readFile: readFile() }, 'joined'), 'files', 'a.ts', 'edit', {
      authorization: { authorizedRoot: '/remote/ws', sourceId: 'asker' },
      open: (file) => { managers.openFile.edit('edit', file, 'asker'); },
    });

    expect(remoteFileFor(edit.mock.calls[0][1])).toMatchObject({
      authorizedRoot: '/remote/ws', sourceId: 'asker',
    });
  });

  it('stamps authorization on a reused editor without a second transfer', async () => {
    initRemoteFileCache(project());
    const { managers, editor, openEditorTab } = makeManagers();
    const readFile = vi.fn();
    const file = remoteCacheFilePath(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      '/remote/ws', 'a.ts',
    )!;
    editor.editor.path = file;
    await openNavigatorFile(managers, remoteState({ readFile }, 'joined'), 'files', 'a.ts', 'edit', {
      authorization: { authorizedRoot: '/remote/ws', sourceId: 'asker' },
      line: 2,
    });

    expect(readFile).not.toHaveBeenCalled();
    expect(openEditorTab).toHaveBeenCalledWith(expect.objectContaining({
      path: file, url: '', line: 2, authorizedRoot: '/remote/ws', sourceId: 'asker',
    }));
  });

  it('reuses an unchanged cached remote media copy instead of transferring and rewriting it', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const modified = 1_700_000_000_000;
    const statRows = vi.fn(() => ({ 'photo.png': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn().mockResolvedValue(Buffer.from('remote bytes'));
    const state = remoteState({ readFile, statRows }, 'joined');

    await openNavigatorFile(managers, state, 'files', 'photo.png', 'open');

    const cached = remoteCacheFilePath(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      '/remote/ws', 'photo.png',
    )!;
    expect(run).toHaveBeenCalledWith(`open ${cached}`, 'files');
    expect(readFileSync(cached, 'utf8')).toBe('remote bytes');
    expect(Math.trunc(statSync(cached).mtimeMs)).toBe(modified);
    readFile.mockClear();
    run.mockClear();

    await openNavigatorFile(managers, state, 'files', 'photo.png', 'open');

    expect(readFile).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledExactlyOnceWith(`open ${cached}`, 'files');
    expect(readFileSync(cached, 'utf8')).toBe('remote bytes');
    expect(Math.trunc(statSync(cached).mtimeMs)).toBe(modified);
  });

  it('reuses an unchanged cached remote media copy when the row time rounds up to the published time', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const modified = 1_700_000_000_000.6;
    const published = 1_700_000_000_001;
    const statRows = vi.fn(() => ({ 'photo.png': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn().mockResolvedValue(Buffer.from('remote bytes'));
    const state = remoteState({ readFile, statRows }, 'joined');

    await openNavigatorFile(managers, state, 'files', 'photo.png', 'open');

    const cached = remoteCacheFilePath(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      '/remote/ws', 'photo.png',
    )!;
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(Math.trunc(statSync(cached).mtimeMs)).toBe(published);
    readFile.mockClear();
    run.mockClear();

    await openNavigatorFile(managers, state, 'files', 'photo.png', 'open');

    expect(readFile).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledExactlyOnceWith(`open ${cached}`, 'files');
    expect(readFileSync(cached, 'utf8')).toBe('remote bytes');
    expect(Math.trunc(statSync(cached).mtimeMs)).toBe(published);
  });

  it('transfers a changed remote media file again and republishes it at the new modification time', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const firstModified = 1_700_000_000_000;
    const secondModified = firstModified + 60_000;
    let modified = firstModified;
    const statRows = vi.fn(() => ({ 'photo.png': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn()
      .mockResolvedValueOnce(Buffer.from('first bytes!'))
      .mockResolvedValueOnce(Buffer.from('second bytes'));
    const state = remoteState({ readFile, statRows }, 'joined');

    await openNavigatorFile(managers, state, 'files', 'photo.png', 'open');
    modified = secondModified;
    await openNavigatorFile(managers, state, 'files', 'photo.png', 'open');

    const cached = remoteCacheFilePath(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      '/remote/ws', 'photo.png',
    )!;
    expect(readFile).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenCalledTimes(2);
    expect(readFileSync(cached, 'utf8')).toBe('second bytes');
    expect(Math.trunc(statSync(cached).mtimeMs)).toBe(secondModified);
  });

  it('reuses a cached remote media copy published at the remote modification time', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const modified = 1_700_000_000_000;
    const statRows = vi.fn(() => ({ 'photo.png': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn();
    const filesystem = { readFile, statRows } as unknown as FileSystemPort;
    const cached = materializeRemoteFile(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      'photo.png', Buffer.from('cached bytes'),
      { filesystem, root: '/remote/ws', relPath: 'photo.png', label: 'files' },
    );
    utimesSync(cached, new Date(modified), new Date(modified));

    await openNavigatorFile(managers, remoteState({ readFile, statRows }, 'joined'), 'files', 'photo.png', 'open');

    expect(readFile).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledExactlyOnceWith(`open ${cached}`, 'files');
    expect(readFileSync(cached, 'utf8')).toBe('cached bytes');
    expect(Math.trunc(statSync(cached).mtimeMs)).toBe(modified);
  });

  it('reuses a matching cached remote media copy over the editor size limit', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const modified = 1_700_000_000_000;
    const size = EDITOR_MAX_BYTES + 1;
    const statRows = vi.fn(() => ({ 'clip.mp4': { size, modified, mode: 0 } }));
    const readFile = vi.fn();
    const filesystem = { readFile, statRows } as unknown as FileSystemPort;
    const cached = materializeRemoteFile(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      'clip.mp4', Buffer.alloc(size),
      { filesystem, root: '/remote/ws', relPath: 'clip.mp4', label: 'files' },
    );
    utimesSync(cached, new Date(modified), new Date(modified));

    await openNavigatorFile(managers, remoteState({ readFile, statRows }, 'joined'), 'files', 'clip.mp4', 'open');

    expect(readFile).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledExactlyOnceWith(`open ${cached}`, 'files');
  });

  it('refuses a cached remote media copy that does not match an over-limit row', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const modified = 1_700_000_000_000;
    const statRows = vi.fn(() => ({ 'clip.mp4': { size: EDITOR_MAX_BYTES + 1, modified, mode: 0 } }));
    const readFile = vi.fn();
    const filesystem = { readFile, statRows } as unknown as FileSystemPort;
    const cached = materializeRemoteFile(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      'clip.mp4', Buffer.from('cached bytes'),
      { filesystem, root: '/remote/ws', relPath: 'clip.mp4', label: 'files' },
    );
    utimesSync(cached, new Date(modified), new Date(modified));
    const note = vi.fn();

    await openNavigatorFile(
      managers, remoteState({ readFile, statRows }, 'joined'), 'files', 'clip.mp4', 'open', { note },
    );

    expect(note).toHaveBeenCalledWith(expect.stringContaining('too large to edit in-app'));
    expect(readFile).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('reuses a cached remote media copy when the row time rounds down to the published time', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const published = 1_700_000_000_000;
    const modified = published + 0.4;
    const statRows = vi.fn(() => ({ 'photo.png': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn().mockResolvedValue(Buffer.from('remote bytes'));
    const filesystem = { readFile, statRows } as unknown as FileSystemPort;
    const cached = materializeRemoteFile(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      'photo.png', Buffer.from('cached bytes'),
      { filesystem, root: '/remote/ws', relPath: 'photo.png', label: 'files' },
    );
    utimesSync(cached, new Date(published), new Date(published));

    await openNavigatorFile(managers, remoteState({ readFile, statRows }, 'joined'), 'files', 'photo.png', 'open');

    expect(readFile).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledExactlyOnceWith(`open ${cached}`, 'files');
    expect(readFileSync(cached, 'utf8')).toBe('cached bytes');
    expect(Math.trunc(statSync(cached).mtimeMs)).toBe(published);
  });

  it('still transfers a remote media file opened for editing as text', async () => {
    initRemoteFileCache(project());
    const { managers, editAsText } = makeManagers();
    const modified = 1_700_000_000_000;
    const statRows = vi.fn(() => ({ 'photo.png': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn().mockResolvedValue(Buffer.from('remote bytes'));
    const state = remoteState({ readFile, statRows }, 'joined');

    await openNavigatorFile(managers, state, 'files', 'photo.png', 'edit text');
    await openNavigatorFile(managers, state, 'files', 'photo.png', 'edit text');

    expect(readFile).toHaveBeenCalledTimes(2);
    expect(editAsText).toHaveBeenCalledTimes(2);
  });

  it('still transfers an unchanged remote non-media file opened through the navigator', async () => {
    initRemoteFileCache(project());
    const { managers, run } = makeManagers();
    const modified = 1_700_000_000_000;
    const statRows = vi.fn(() => ({ 'notes.txt': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn().mockResolvedValue(Buffer.from('remote bytes'));
    const state = remoteState({ readFile, statRows }, 'joined');

    await openNavigatorFile(managers, state, 'files', 'notes.txt', 'open');
    await openNavigatorFile(managers, state, 'files', 'notes.txt', 'open');

    expect(readFile).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('answers a closed entry over a matching cached media copy and opens nothing', async () => {
    initRemoteFileCache(project());
    const { managers, entryOf, run } = makeManagers();
    const modified = 1_700_000_000_000;
    const statRows = vi.fn(() => ({ 'photo.png': { size: 12, modified, mode: 0 } }));
    const readFile = vi.fn();
    const filesystem = { readFile, statRows } as unknown as FileSystemPort;
    const cached = materializeRemoteFile(
      { destination: 'alice@devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'creator' },
      'photo.png', Buffer.from('cached bytes'),
      { filesystem, root: '/remote/ws', relPath: 'photo.png', label: 'files' },
    );
    utimesSync(cached, new Date(modified), new Date(modified));
    const note = vi.fn();
    vi.mocked(entryOf).mockReturnValue({
      address: { destination: 'alice@devbox' }, workspaceDir: '/remote/ws', workspaceLabel: 'creator',
      closed: true,
    } as never);

    await openNavigatorFile(managers, remoteState({ readFile, statRows }, 'joined'), 'files', 'photo.png', 'open', { note });

    expect(readFile).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(note).toHaveBeenCalledWith(ENDED_REASON);
  });

  it('reports a closed entry through the refusal callback and transfers nothing', async () => {
    initRemoteFileCache(project());
    const { managers, entryOf } = makeManagers();
    const readFile = vi.fn();
    const note = vi.fn();
    vi.mocked(entryOf).mockReturnValue({
      address: { destination: 'alice@devbox' }, workspaceDir: '/remote/ws', workspaceLabel: 'creator',
      closed: true,
    } as never);

    await openNavigatorFile(managers, remoteState({ readFile }, 'joined'), 'files', 'a.ts', 'edit', { note });

    expect(note).toHaveBeenCalledWith(ENDED_REASON);
    expect(managers.openFile.edit).not.toHaveBeenCalled();
  });
});

describe('createNavigatorFile', () => {
  it('keeps the create destination when the navigator changes root and port before the answer', async () => {
    initRemoteFileCache(project());
    const { managers, edit } = makeManagers();
    type Created = Awaited<ReturnType<FileSystemPort['createFile']>>;
    const answer = deferred<Created>();
    const filesystem = { createFile: vi.fn(() => answer.promise) };
    const state = remoteState(filesystem, 'joined');
    const creating = createNavigatorFile(managers, state, 'files', 'new.ts');
    state.root = '/remote/ws/other';
    state.filesystem = {} as FileSystemPort;
    answer.resolve({ ok: true, value: { path: 'new.ts' } });
    await creating;
    const file = edit.mock.calls[0][1];
    expect(remoteFileFor(file)).toMatchObject({ root: '/remote/ws', filesystem, relPath: 'new.ts' });
  });

  it('reports the refusal and opens nothing when the filesystem refuses', () => {
    const { managers, edit, append } = makeManagers();
    const createFile = vi.fn(() => ({ ok: false, reason: 'a file already holds that name' }));
    expect(createNavigatorFile(managers, stateFor({ createFile }), 'files', 'a.ts')).toBeUndefined();
    expect(edit).not.toHaveBeenCalled();
    expect(append).toHaveBeenCalledWith(
      NOTIFICATIONS_LABEL, expect.objectContaining({ output: 'a file already holds that name' }), expect.any(Number),
    );
  });

  it('opens a newly created local file for edit', async () => {
    const { managers, edit } = makeManagers();
    const state = stateFor({ createFile: vi.fn(() => ({ ok: true, value: { path: 'src/new.ts' } })) });
    await createNavigatorFile(managers, state, 'files', 'src/new.ts');
    const absolute = path.join(state.root, 'src/new.ts');
    expect(edit).toHaveBeenCalledWith(`edit ${absolute}`, absolute, 'files');
  });

  // A remote file has no bytes on this machine yet, so the create materializes an empty one in the
  // cache and marks the tab it opens as holding a new file — the editor needs that to offer a save
  // rather than treating the tab as a read-only view of bytes that do not exist locally.
  it('materializes an empty remote file and marks the editor tab as new', async () => {
    initRemoteFileCache(project());
    const { managers, edit, editor } = makeManagers();
    const state = remoteState({ createFile: vi.fn(() => ({ ok: true, value: { path: 'src/new.ts' } })) }, 'joined');
    await createNavigatorFile(managers, state, 'files', 'src/new.ts');
    expect(edit).toHaveBeenCalledWith(
      expect.stringMatching(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/new\.ts$/), expect.any(String), 'files',
    );
    expect(editor.editor).toMatchObject({ newFile: true });
  });

  it('uses the owning entry identity when creating a remote file', async () => {
    initRemoteFileCache(project());
    const created = () => vi.fn(() => ({ ok: true, value: { path: 'a.ts' } }));
    const harness = makeManagers();
    await createNavigatorFile(harness.managers, remoteState({ createFile: created() }, 'joined'), 'files', 'a.ts');
    expect(harness.edit).toHaveBeenCalledWith(
      expect.stringMatching(/remote-files\/[a-f0-9]{64}\/[a-f0-9]{64}\/a\.ts$/), expect.any(String), 'files',
    );
  });
});

describe('createNavigatorDirectory', () => {
  it('reports the refusal and rebuilds nothing when the filesystem refuses', async () => {
    const { managers, append } = makeManagers();
    const createDirectory = vi.fn(() => ({ ok: false, reason: 'a file already holds that name' }));
    const rebuild = vi.fn();
    const state = stateFor({ createDirectory });
    expect(await createNavigatorDirectory(managers, state, 'files', 'src', rebuild)).toBeUndefined();
    expect(rebuild).not.toHaveBeenCalled();
    expect(append).toHaveBeenCalledWith(
      NOTIFICATIONS_LABEL, expect.objectContaining({ output: 'a file already holds that name' }), expect.any(Number),
    );
  });

  it('rebuilds and answers the created path on success', async () => {
    const { managers } = makeManagers();
    const createDirectory = vi.fn(() => ({ ok: true, value: { path: 'src/new' } }));
    const rebuild = vi.fn();
    const state = stateFor({ createDirectory });
    expect(await createNavigatorDirectory(managers, state, 'files', 'src/new', rebuild)).toBe('src/new');
    expect(createDirectory).toHaveBeenCalledWith(state.root, 'src/new');
    expect(rebuild).toHaveBeenCalledOnce();
  });
});
