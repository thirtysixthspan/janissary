import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Managers } from '../managers.js';
import { initRemoteFileCache } from '../file-navigator/remote/file-cache.js';
import { renameEditorFile } from './rename.js';

const commitRoot = vi.fn();
const commitLeftStagingInPlace = vi.fn(() => false);
const notify = vi.fn();
const writeGitFailureOutput = vi.fn((): string | undefined => undefined);

vi.mock('../git/failure-output.js', () => ({
  writeGitFailureOutput: (...args: unknown[]) => writeGitFailureOutput(...args),
}));
vi.mock('../git/commit.js', () => ({
  commitRoot: (...args: unknown[]) => commitRoot(...args),
  commitLeftStagingInPlace: (...args: unknown[]) => commitLeftStagingInPlace(...args),
}));
vi.mock('../notifications/index.js', () => ({ notify: (...args: unknown[]) => notify(...args) }));

const { commitEditorFile } = await import('./commit.js');
const { TabManager } = await import('../tab/manager.js');

function setup(baseName = 'notes.txt', dir = mkdtempSync(path.join(tmpdir(), 'janus-editor-commit-'))) {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers);
  managers.editorWatch = { watch: () => {}, markSaved: () => {} } as unknown as Managers['editorWatch'];
  managers.shellTranscript = { isWriting: () => false } as unknown as Managers['shellTranscript'];
  const file = path.join(dir, baseName);
  writeFileSync(file, 'content');
  const url = managers.tab.registerFile(file);
  managers.tab.openEditorTab({ name: baseName, path: file, size: '7 B', url });
  return { managers, dir, file, url, tab: () => managers.tab.tabs.find((item) => item.editor)! };
}

describe('commitEditorFile', () => {
  beforeEach(() => {
    commitRoot.mockReset().mockResolvedValue({ committed: true, summary: '1 file changed' });
    commitLeftStagingInPlace.mockReturnValue(false);
    notify.mockReset();
    vi.useFakeTimers();
  });
  afterEach(() => { vi.useRealTimers(); });

  it('arms committing, runs the commit cycle on the single file, and reports success', async () => {
    const jigs = setup();
    commitEditorFile(jigs.managers, jigs.url, 'sync: notes.txt');
    expect(jigs.tab().editor?.commit).toBe('committing');
    await vi.waitFor(() => expect(commitRoot).toHaveBeenCalledWith(jigs.dir, 'sync: notes.txt', [jigs.file]));
    await vi.waitFor(() => expect(jigs.tab().editor?.commit).toBe('committed'));
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(jigs.managers, 'file-operation', jigs.tab().label, 'Committed to origin: 1 file changed'));
    vi.advanceTimersByTime(3100);
    expect(jigs.tab().editor?.commit).toBeUndefined();
  });

  it('reports nothing to commit and returns straight to rest', async () => {
    const jigs = setup();
    const timers = vi.getTimerCount();
    commitRoot.mockResolvedValue({ committed: false });
    commitEditorFile(jigs.managers, jigs.url, 'sync: notes.txt');
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(jigs.managers, 'file-operation', jigs.tab().label, 'Nothing to commit'));
    await vi.waitFor(() => expect(jigs.tab().editor?.commit).toBeUndefined());
    expect(vi.getTimerCount()).toBe(timers);
  });

  it('settles and clears the commit on the renamed tab after another tab opens', async () => {
    const { managers, dir, file, url, tab } = setup();
    const label = tab().label;
    const pending = Promise.withResolvers<{ committed: true; summary: string }>();
    commitRoot.mockReturnValueOnce(pending.promise);
    commitEditorFile(managers, url, 'sync: notes.txt');

    renameEditorFile(managers, url, 'renamed.txt');
    const renamed = tab();
    const renamedFile = path.join(dir, 'renamed.txt');
    const otherFile = path.join(dir, 'other.txt');
    managers.tab.openEditorTab({ name: 'other.txt', path: otherFile, size: '0 B', url: managers.tab.registerFile(otherFile) });
    const current = managers.tab.editorTab(label);
    expect(current).toBeDefined();
    expect(current).not.toBe(renamed);
    expect(current?.editor.url).not.toBe(url);
    expect(commitRoot).toHaveBeenCalledWith(dir, 'sync: notes.txt', [file]);

    pending.resolve({ committed: true, summary: '1 file changed' });
    await vi.advanceTimersByTimeAsync(0);
    expect(current?.editor).toMatchObject({ path: renamedFile, commit: 'committed' });
    vi.advanceTimersByTime(3000);
    expect(current?.editor).toMatchObject({ path: renamedFile, commit: undefined });
  });

  it('gives a newer success flash the full time when another commit settles before the prior deadline', async () => {
    const { managers, url, tab } = setup();

    commitEditorFile(managers, url, 'first');
    await vi.advanceTimersByTimeAsync(2000);
    expect(tab().editor?.commit).toBe('committed');
    commitEditorFile(managers, url, 'second');
    await vi.advanceTimersByTimeAsync(1000);
    expect(commitRoot).toHaveBeenCalledTimes(2);
    expect(tab().editor?.commit).toBe('committed');
    vi.advanceTimersByTime(2000);
    expect(tab().editor?.commit).toBeUndefined();
  });

  it('leaves a replacement editor with the same label alone when the older commit settles', async () => {
    const { managers, url, dir, tab } = setup();
    const original = tab();
    const pending = Promise.withResolvers<{ committed: true; summary: string }>();
    commitRoot.mockReturnValueOnce(pending.promise);
    commitEditorFile(managers, url, 'first');
    managers.tab.tabs = [];
    const file = path.join(dir, 'replacement.txt');
    const label = managers.tab.openEditorTab({ name: 'replacement.txt', path: file, size: '0 B', url: managers.tab.registerFile(file) });
    expect(label).toBe(original.label);

    pending.resolve({ committed: true, summary: '1 file changed' });
    await vi.advanceTimersByTimeAsync(0);
    expect(tab().editor?.path).toBe(file);
    expect(tab().editor?.commit).toBeUndefined();
  });

  it('revokes a pending commit status update when the tab manager shuts down', async () => {
    const { managers, url, tab } = setup();
    const pending = Promise.withResolvers<{ committed: true; summary: string }>();
    commitRoot.mockReturnValueOnce(pending.promise);
    commitEditorFile(managers, url, 'first');
    managers.tab.dispose();
    const timers = vi.getTimerCount();

    pending.resolve({ committed: true, summary: '1 file changed' });
    await vi.advanceTimersByTimeAsync(0);
    expect(tab().editor?.commit).toBe('committing');
    expect(vi.getTimerCount()).toBe(timers);
  });

  it('directs a remote file commit to the navigator', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-editor-remote-commit-'));
    initRemoteFileCache(root);
    const cache = path.join(root, '.janissary', 'remote-files');
    mkdirSync(cache, { recursive: true });
    const { managers, url, tab } = setup('notes.txt', cache);

    commitEditorFile(managers, url, 'sync: notes.txt');

    expect(commitRoot).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      managers, 'file-operation', tab().label, 'Could not commit: remote files commit from their navigator',
    );
    expect(tab().editor?.commit).toBeUndefined();
  });

  it('colors the error state on a git failure', async () => {
    const jigs = setup();
    commitRoot.mockRejectedValue(new Error('push rejected'));
    commitEditorFile(jigs.managers, jigs.url, 'sync: notes.txt');
    await vi.waitFor(() => expect(jigs.tab().editor?.commit).toBe('error'));
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(jigs.managers, 'file-operation', jigs.tab().label, 'Could not commit: push rejected', { openFile: undefined }));
    vi.advanceTimersByTime(3100);
    expect(jigs.tab().editor?.commit).toBeUndefined();
  });

  it('notes when a failed commit leaves its staging behind', async () => {
    const jigs = setup();
    commitRoot.mockRejectedValue(new Error('index lock'));
    commitLeftStagingInPlace.mockReturnValue(true);
    commitEditorFile(jigs.managers, jigs.url, 'sync: notes.txt');
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(jigs.managers, 'file-operation', jigs.tab().label, 'Could not commit: index lock — what was staged is still in your index', { openFile: undefined }));
  });

  it('reports only the first line of a multi-line git failure, linking its full output', async () => {
    const jigs = setup();
    const error = new Error('Command failed: git push origin HEAD\nerror: failed to push some refs\n1:35PM INF no leaks found\n');
    commitRoot.mockRejectedValue(error);
    writeGitFailureOutput.mockReturnValueOnce('/project/.janissary/git-errors/notes.log');
    commitEditorFile(jigs.managers, jigs.url, 'sync: notes.txt');
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(
      jigs.managers, 'file-operation', jigs.tab().label, 'Could not commit: Command failed: git push origin HEAD',
      { openFile: '/project/.janissary/git-errors/notes.log' },
    ));
    expect(writeGitFailureOutput).toHaveBeenCalledWith(jigs.tab().label, expect.any(Number), error);
  });

  it('ignores a second call while one is already committing', async () => {
    const jigs = setup();
    commitRoot.mockReturnValue(new Promise(() => {}));
    commitEditorFile(jigs.managers, jigs.url, 'sync: notes.txt');
    commitEditorFile(jigs.managers, jigs.url, 'sync: notes.txt');
    expect(commitRoot).toHaveBeenCalledTimes(1);
  });

  it('is a no-op for an unknown file ref', () => {
    const jigs = setup();
    commitEditorFile(jigs.managers, '/open/999', 'sync: notes.txt');
    expect(commitRoot).not.toHaveBeenCalled();
    expect(jigs.tab().editor?.commit).toBeUndefined();
  });
});
