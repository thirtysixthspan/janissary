import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { TabManager } from '../tab/manager.js';
import type { Managers } from '../managers.js';
import type { FileSystemPort } from '../file-navigator/filesystem-port.js';
import { initRemoteFileCache, materializeRemoteFile, remoteFileFor } from '../file-navigator/remote/file-cache.js';
import { createNavigatorFile } from '../file-navigator/manager/files.js';
import type { FilesTabState } from '../file-navigator/state.js';
import { NotificationQueue } from '../notifications/queue.js';
import { notificationsTab, openNotificationsTab } from '../notifications/tab.js';
import { renameEditorFile } from './rename.js';
import { retargetRemoteFile } from './remote-rename.js';
import { saveFile } from './save.js';

function setup() {
  const project = mkdtempSync(path.join(tmpdir(), 'janus-remote-rename-'));
  initRemoteFileCache(project);
  const writeFile = vi.fn().mockResolvedValue({ ok: true });
  const rename = vi.fn().mockResolvedValue({ ok: true, value: ['untitled.md', 'plan.md'] });
  const createFile = vi.fn().mockResolvedValue({ ok: true, value: { path: 'untitled.md' } });
  const filesystem = { writeFile, rename, createFile } as unknown as FileSystemPort;
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers);
  managers.editorWatch = { watch: vi.fn(), markSaved: vi.fn() } as unknown as Managers['editorWatch'];
  managers.shellTranscript = { isWriting: () => false } as unknown as Managers['shellTranscript'];
  managers.schedule = { get: vi.fn() } as unknown as Managers['schedule'];
  managers.openFile = {
    edit: (_command: string, file: string, label: string) => {
      const url = managers.tab.registerFile(file);
      return { label: managers.tab.openEditorTab({ name: path.basename(file), path: file, size: '0 B', url, newFile: false }) ?? label };
    },
  } as unknown as Managers['openFile'];
  managers.remote = {
    entryOf: () => ({ address: { destination: 'devbox' }, workspaceDir: '/remote/ws', workspaceLabel: 'claude' }),
  } as unknown as Managers['remote'];
  const state = { root: '/remote/ws', remote: { host: 'devbox', address: 'devbox' }, filesystem } as FilesTabState;
  return { managers, state, writeFile, rename };
}

describe('renaming a new file created from a remote navigator', () => {
  it('still saves the renamed file to the remote workspace', async () => {
    const { managers, state, writeFile, rename } = setup();
    await createNavigatorFile(managers, state, 'files', 'untitled.md');
    const tab = managers.tab.tabs.find((candidate) => candidate.editor)!;
    const url = tab.editor!.url;

    renameEditorFile(managers, url, 'plan.md');
    await vi.waitFor(() => expect(remoteFileFor(tab.editor!.path)).toBeDefined());
    await saveFile(managers, tab.editor!.url, 'hello');

    expect(rename).toHaveBeenCalledWith('/remote/ws', 'untitled.md', 'plan.md');
    expect(writeFile).toHaveBeenCalledWith('/remote/ws', 'plan.md', Buffer.from('hello'));
    expect(readFileSync(tab.editor!.path, 'utf8')).toBe('hello');
  });
});

function cachedEditor() {
  const project = mkdtempSync(path.join(tmpdir(), 'janus-remote-retarget-'));
  initRemoteFileCache(project);
  const rename = vi.fn().mockResolvedValue({ ok: true });
  const filesystem = { rename, writeFile: vi.fn().mockResolvedValue({ ok: true }) } as unknown as FileSystemPort;
  const file = materializeRemoteFile(
    { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
    'notes.txt', Buffer.from('remote'),
    { filesystem, root: '/remote/ws', relPath: 'notes.txt', label: 'files' },
  );
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers);
  managers.editorWatch = { watch: vi.fn(), markSaved: vi.fn() } as unknown as Managers['editorWatch'];
  managers.shellTranscript = { isWriting: () => false } as unknown as Managers['shellTranscript'];
  managers.schedule = { get: vi.fn() } as unknown as Managers['schedule'];
  const url = managers.tab.registerFile(file);
  managers.tab.openEditorTab({ name: 'notes.txt', path: file, size: '6 B', url });
  return { managers, file, url, rename };
}

describe('retargeting a cached remote file on editor rename', () => {
  it('sends no remote rename for a target that is not on disk, only retargeting the tab path', () => {
    const { managers, file, url, rename } = cachedEditor();
    const tab = managers.tab.tabs.find((candidate) => candidate.editor)!;
    rmSync(file);

    renameEditorFile(managers, url, 'plan.md');

    expect(rename).not.toHaveBeenCalled();
    expect(tab.editor?.path).toBe(path.join(path.dirname(file), 'plan.md'));
    expect(existsSync(path.join(path.dirname(file), 'plan.md'))).toBe(false);
  });

  it('retargets the cache only after the source host confirms the rename', async () => {
    const { managers, file, rename } = cachedEditor();
    const target = path.join(path.dirname(file), 'plan.md');

    retargetRemoteFile(managers, file, target);
    await vi.waitFor(() => expect(remoteFileFor(target)).toBeDefined());

    expect(rename).toHaveBeenCalledWith('/remote/ws', 'notes.txt', 'plan.md');
    expect(remoteFileFor(file)).toBeUndefined();
    expect(remoteFileFor(target)).toMatchObject({ relPath: 'plan.md' });
  });

  it('leaves the cache and remote name as they were when the source refuses the rename', async () => {
    const { managers, file, rename } = cachedEditor();
    rename.mockResolvedValue({ ok: false, reason: 'read only' });
    openNotificationsTab(managers);
    const target = path.join(path.dirname(file), 'plan.md');

    retargetRemoteFile(managers, file, target);
    await vi.waitFor(() => expect(notificationsTab(managers)?.log.length).toBe(1));

    expect(remoteFileFor(file)).toMatchObject({ relPath: 'notes.txt' });
    expect(remoteFileFor(target)).toBeUndefined();
    expect(notificationsTab(managers)?.log.at(-1)?.output).toContain('Could not rename remote file notes.txt to plan.md: read only');
  });

  it('leaves the cache as it was when the source reports a conflict', async () => {
    const { managers, file, rename } = cachedEditor();
    rename.mockResolvedValue({ conflict: true });
    openNotificationsTab(managers);
    const target = path.join(path.dirname(file), 'plan.md');

    retargetRemoteFile(managers, file, target);
    await vi.waitFor(() => expect(notificationsTab(managers)?.log.length).toBe(1));

    expect(remoteFileFor(file)).toMatchObject({ relPath: 'notes.txt' });
    expect(remoteFileFor(target)).toBeUndefined();
    expect(notificationsTab(managers)?.log.at(-1)?.output).toContain('a file with that name already exists');
  });
});
