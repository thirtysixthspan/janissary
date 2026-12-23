import { afterEach, describe, it, expect, vi } from 'vitest';
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { saveFile, LIVE_SHELL_TRANSCRIPT_SAVE_REASON } from './save.js';
import { TabManager } from '../tab/manager.js';
import type { Managers } from '../managers.js';
import type { FileSystemPort } from '../file-navigator/filesystem-port.js';
import { initRemoteFileCache, materializeRemoteFile, retargetRemoteFileRecord } from '../file-navigator/remote/file-cache.js';
import { EditorWatchManager } from './watch-manager.js';
import { contentHash, SAVE_CONFLICT_ERROR } from './save-conflict.js';
import { tabRuntime } from '../tab/runtime.js';
import { removeTabAt } from '../tab/reorder.js';

const { notify, writeGitFailureOutput } = vi.hoisted(() => ({
  notify: vi.fn(),
  writeGitFailureOutput: vi.fn((): string | undefined => undefined),
}));
vi.mock('../notifications/index.js', () => ({ notify }));
vi.mock('../git/failure-output.js', () => ({ writeGitFailureOutput }));

const notWriting = { isWriting: () => false } as unknown as Managers['shellTranscript'];

function setup(content = 'original') {
  const managers = {} as Managers;
  managers.shellTranscript = notWriting;
  managers.tab = new TabManager(managers);
  managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
  const dir = mkdtempSync(path.join(tmpdir(), 'janus-save-'));
  const file = path.join(dir, 'notes.txt');
  writeFileSync(file, content);
  const url = managers.tab.registerFile(file);
  managers.tab.openEditorTab({ name: 'notes.txt', path: file, size: '8 B', url });
  return { managers, dir, file, url };
}

// The check a file event leads to, run at once instead of waiting to see whether an event arrives.
function checkForExternalChange(managers: Managers, label: string): void {
  (managers.editorWatch as unknown as { check: (label: string) => void }).check(label);
}

describe('saveFile', () => {
  it.skipIf(process.platform !== 'darwin')('continues observing external replacements, edits, and recreation', async () => {
    const { managers, dir, file, url } = setup();
    managers.editorWatch = new EditorWatchManager(managers);
    const tab = managers.tab.tabs.find((item) => item.editor)!;
    managers.editorWatch.watch(tab.label, file);
    try {
      for (const attempt of [1, 2]) {
        const previousMtime = tab.editor?.mtimeMs;
        saveFile(managers, url, `save ${attempt}`);
        checkForExternalChange(managers, tab.label);
        expect(tab.editor?.mtimeMs).toBe(previousMtime);

        // The save has just started a new watcher, which on macOS reports nothing for its first moments,
        // so the file is replaced again until a replacement is seen. The interval outlasts the debounce.
        const replacement = `${file}.external`;
        const later = new Date(Date.now() + attempt * 2000);
        await vi.waitFor(() => {
          writeFileSync(replacement, `external replacement ${attempt}`);
          utimesSync(replacement, later, later);
          renameSync(replacement, file);
          expect(tab.editor?.mtimeMs).toBe(statSync(file).mtimeMs);
        }, { timeout: 3000, interval: 250 });
      }

      writeFileSync(file, 'edit after replacements');
      const editTime = new Date(Date.now() + 6000);
      utimesSync(file, editTime, editTime);
      const editedMtime = statSync(file).mtimeMs;
      await vi.waitFor(() => expect(tab.editor?.mtimeMs).toBe(editedMtime), { timeout: 3000 });

      rmSync(file);
      writeFileSync(file, 'recreated after deletion');
      const recreatedTime = new Date(Date.now() + 8000);
      utimesSync(file, recreatedTime, recreatedTime);
      const recreatedMtime = statSync(file).mtimeMs;
      await vi.waitFor(() => expect(tab.editor?.mtimeMs).toBe(recreatedMtime), { timeout: 3000 });
    } finally {
      managers.editorWatch.dispose();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('writes through the open-file allow-list', () => {
    const { managers, file, url } = setup();
    saveFile(managers, url, 'updated content');
    expect(readFileSync(file, 'utf8')).toBe('updated content');
  });

  it('saves an editor after its file moves without recreating the old path', () => {
    const { managers, dir, file } = setup();
    const movedDirectory = path.join(dir, 'moved');
    const movedFile = path.join(movedDirectory, 'notes.txt');
    const tab = managers.tab.tabs.find((item) => item.editor)!;
    mkdirSync(movedDirectory);
    renameSync(file, movedFile);

    managers.tab.retargetEditorTab(file, movedFile);
    saveFile(managers, tab.editor!.url, 'saved after move');

    expect(readFileSync(movedFile, 'utf8')).toBe('saved after move');
    expect(existsSync(file)).toBe(false);
  });

  it('preserves the existing file permission bits', () => {
    const { managers, file, url } = setup();
    chmodSync(file, 0o640);

    saveFile(managers, url, 'updated content');

    expect(statSync(file).mode & 0o777).toBe(0o640);
  });

  it('leaves no temporary sibling after a successful save', () => {
    const { managers, dir, url } = setup();

    saveFile(managers, url, 'updated content');

    expect(readdirSync(dir)).toEqual(['notes.txt']);
  });

  it('updates the owning tab displayed size after a save', () => {
    const { managers, url } = setup();
    saveFile(managers, url, 'x'.repeat(2048));
    const tab = managers.tab.tabs.find((t) => t.editor);
    expect(tab?.editor?.size).not.toBe('8 B');
    expect(tab?.editor?.size).toContain('2');
  });

  it('clears a pre-existing draft on a successful save', () => {
    const { managers, url } = setup();
    const tab = managers.tab.tabs.find((t) => t.editor);
    tab!.editorDraft = { content: 'draft', updatedAt: Date.now() };
    saveFile(managers, url, 'updated content');
    expect(tab?.editorDraft).toBeUndefined();
  });

  it('leaves a draft intact when the save fails', () => {
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
    const url = managers.tab.registerFile('/no/such/dir/notes.txt');
    managers.tab.openEditorTab({ name: 'notes.txt', path: '/no/such/dir/notes.txt', size: '0 B', url });
    const tab = managers.tab.tabs.find((t) => t.editor);
    tab!.editorDraft = { content: 'draft', updatedAt: Date.now() };
    expect(() => saveFile(managers, url, 'x')).toThrow();
    expect(tab?.editorDraft?.content).toBe('draft');
  });

  it('rejects an unknown file ref', () => {
    const { managers } = setup();
    expect(() => saveFile(managers, '/open/999', 'x')).toThrow(/unknown file ref/);
    expect(() => saveFile(managers, '/etc/passwd', 'x')).toThrow(/unknown file ref/);
  });

  it('surfaces write errors', () => {
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    const url = managers.tab.registerFile('/no/such/dir/notes.txt');
    expect(() => saveFile(managers, url, 'x')).toThrow();
  });
});

describe('saveFile stale-buffer guard', () => {
  it('refuses to write over content the buffer never saw, and refreshes the tab\'s watcher', () => {
    const { managers, file, url } = setup('original');
    const refresh = vi.fn();
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh } as unknown as Managers['editorWatch'];
    writeFileSync(file, 'changed by a pull');

    expect(() => saveFile(managers, url, 'my edit', contentHash('original'))).toThrow(SAVE_CONFLICT_ERROR);

    expect(readFileSync(file, 'utf8')).toBe('changed by a pull');
    expect(refresh).toHaveBeenCalledWith(managers.tab.tabs.find((t) => t.editor)?.label);
  });

  it('writes when the file still holds the content the buffer last matched', () => {
    const { managers, file, url } = setup('original');
    saveFile(managers, url, 'my edit', contentHash('original'));
    expect(readFileSync(file, 'utf8')).toBe('my edit');
  });

  it('writes over a changed file when no expected hash is sent — the overwrite prompt\'s save', () => {
    const { managers, file, url } = setup('original');
    writeFileSync(file, 'changed by a pull');
    saveFile(managers, url, 'my edit');
    expect(readFileSync(file, 'utf8')).toBe('my edit');
  });

  it('matches a file with a byte-order mark against the text the browser read without it', () => {
    const { managers, file, url } = setup();
    writeFileSync(file, '\u{FEFF}original');
    saveFile(managers, url, 'my edit', contentHash('original'));
    expect(readFileSync(file, 'utf8')).toBe('my edit');
  });

  it('writes a file that no longer exists rather than refusing', () => {
    const { managers, file, url } = setup('original');
    rmSync(file);
    saveFile(managers, url, 'my edit', contentHash('original'));
    expect(readFileSync(file, 'utf8')).toBe('my edit');
  });
});

describe('saveFile live shell transcript guard', () => {
  function liveTranscript() {
    const opened = setup('% ls\nnotes.txt\n% ');
    const isWriting = vi.fn((filePath: string) => filePath === opened.file);
    opened.managers.shellTranscript = { isWriting } as unknown as Managers['shellTranscript'];
    notify.mockClear();
    return { ...opened, isWriting, label: opened.managers.tab.tabs.find((t) => t.editor)?.label };
  }

  it('refuses a save over a transcript still being written, notifying the tab and leaving its bytes untouched', () => {
    const { managers, file, url, isWriting, label } = liveTranscript();

    expect(() => saveFile(managers, url, 'tidied', contentHash('% ls\nnotes.txt\n% '))).toThrow(LIVE_SHELL_TRANSCRIPT_SAVE_REASON);

    expect(isWriting).toHaveBeenCalledWith(file);
    expect(readFileSync(file, 'utf8')).toBe('% ls\nnotes.txt\n% ');
    expect(notify).toHaveBeenCalledWith(managers, 'file-operation', label, LIVE_SHELL_TRANSCRIPT_SAVE_REASON);
  });

  it('refuses the overwrite prompt\'s save, which sends no expected hash, too', () => {
    const { managers, file, url } = liveTranscript();
    expect(() => saveFile(managers, url, 'tidied')).toThrow(LIVE_SHELL_TRANSCRIPT_SAVE_REASON);
    expect(readFileSync(file, 'utf8')).toBe('% ls\nnotes.txt\n% ');
  });

  it('refuses with its own reason rather than the stale-save conflict when new rows have landed', () => {
    const { managers, file, url } = liveTranscript();
    writeFileSync(file, '% ls\nnotes.txt\n% pwd\n');
    expect(() => saveFile(managers, url, 'tidied', contentHash('% ls\nnotes.txt\n% '))).toThrow(LIVE_SHELL_TRANSCRIPT_SAVE_REASON);
    expect(readFileSync(file, 'utf8')).toBe('% ls\nnotes.txt\n% pwd\n');
  });

  it('saves a transcript once nothing is writing it any more', () => {
    const { managers, file, url, isWriting } = liveTranscript();
    isWriting.mockReturnValue(false);
    saveFile(managers, url, 'tidied');
    expect(readFileSync(file, 'utf8')).toBe('tidied');
  });
});

describe('saveFile git sync', () => {
  const scratchDirs: string[] = [];

  afterEach(() => {
    for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
    scratchDirs.length = 0;
  });

  function setupSynced(saveSync: Managers['gitSync']['saveSync']) {
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
    managers.gitSync = { saveSync } as unknown as Managers['gitSync'];
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-save-sync-'));
    scratchDirs.push(dir);
    const file = path.join(dir, 'synced.txt');
    writeFileSync(file, 'original');
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name: 'synced.txt', path: file, size: '8 B', url, sync: 'synced' });
    return { managers, file, url };
  }

  it('writes and updates size synchronously even while the sync cycle is still pending', async () => {
    const { promise, resolve } = Promise.withResolvers<{ ok: true }>();
    const { managers, file, url } = setupSynced(() => promise);

    saveFile(managers, url, 'updated content');

    expect(readFileSync(file, 'utf8')).toBe('updated content');
    const tab = managers.tab.tabs.find((t) => t.editor);
    expect(tab?.editor?.size).not.toBe('8 B');
    expect(tab?.editor?.sync).toBe('syncing');

    resolve({ ok: true });
    await promise;
  });

  it('transitions sync from syncing to synced once the cycle resolves', async () => {
    const { managers, url } = setupSynced(() => Promise.resolve({ ok: true }));
    saveFile(managers, url, 'updated content');
    const tab = managers.tab.tabs.find((t) => t.editor);
    expect(tab?.editor?.sync).toBe('syncing');

    await vi.waitFor(() => expect(tab?.editor?.sync).toBe('synced'));
  });

  it('reports a save commit only after the sync cycle succeeds', async () => {
    const pending = Promise.withResolvers<{ ok: true; commitSummary: string }>();
    const { managers, url } = setupSynced(() => pending.promise);
    const tab = managers.tab.editorTabByUrl(url)!;
    notify.mockClear();

    saveFile(managers, url, 'updated content');
    expect(notify).not.toHaveBeenCalled();

    pending.resolve({ ok: true, commitSummary: '1 file changed, 1 insertion(+)' });
    await pending.promise;
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      managers, 'file-operation', tab.label, 'Committed to origin: 1 file changed, 1 insertion(+)',
    );
  });

  it('does not report a commit for a successful sync with no changes', async () => {
    const { managers, url } = setupSynced(async () => ({ ok: true }));
    const tab = managers.tab.editorTabByUrl(url)!;
    notify.mockClear();

    saveFile(managers, url, 'original');

    await vi.waitFor(() => expect(tab.editor.sync).toBe('synced'));
    expect(notify).not.toHaveBeenCalled();
  });

  it('passes the saved file\'s path to the sync cycle, so it commits that file alone', async () => {
    const saveSync = vi.fn().mockResolvedValue({ ok: true });
    const { managers, file, url } = setupSynced(saveSync);
    saveFile(managers, url, 'updated content');

    await vi.waitFor(() => expect(saveSync).toHaveBeenCalledWith(file));
  });

  it('transitions sync to error when the cycle rejects', async () => {
    const { managers, url } = setupSynced(() => Promise.resolve({ error: 'push failed' }));
    saveFile(managers, url, 'updated content');
    const tab = managers.tab.tabs.find((t) => t.editor);

    await vi.waitFor(() => expect(tab?.editor?.sync).toBe('error'));
  });

  it('reports a failed cycle in the notifications tab', async () => {
    notify.mockClear();
    const { managers, url } = setupSynced(() => Promise.resolve({ error: 'push rejected (non-fast-forward)' }));
    saveFile(managers, url, 'updated content');
    const label = managers.tab.tabs.find((t) => t.editor)?.label;

    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(
      managers, 'file-operation', label, 'Could not sync synced.txt: push rejected (non-fast-forward)', { openFile: undefined },
    ));
  });

  it('reports only the first line of a multi-line failure, linking its full output', async () => {
    notify.mockClear();
    writeGitFailureOutput.mockReturnValueOnce('/project/.janissary/git-errors/synced.log');
    const error = 'Command failed: git push origin HEAD:master\nerror: failed to push some refs\n1:35PM INF no leaks found\n';
    const { managers, url } = setupSynced(() => Promise.resolve({ error }));
    saveFile(managers, url, 'updated content');
    const label = managers.tab.tabs.find((t) => t.editor)?.label;

    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(
      managers, 'file-operation', label, 'Could not sync synced.txt: Command failed: git push origin HEAD:master',
      { openFile: '/project/.janissary/git-errors/synced.log' },
    ));
    expect(writeGitFailureOutput).toHaveBeenCalledWith(label, expect.any(Number), error);
  });

  it('lets only the latest delayed save update sync status or report its failure', async () => {
    const first = Promise.withResolvers<{ ok: true } | { error: string }>();
    const second = Promise.withResolvers<{ ok: true } | { error: string }>();
    const saveSync = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { managers, url } = setupSynced(saveSync);
    const tab = managers.tab.tabs.find((item) => item.editor)!;
    const refresh = vi.fn();
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh } as unknown as Managers['editorWatch'];
    notify.mockClear();

    saveFile(managers, url, 'first');
    saveFile(managers, url, 'second');
    first.resolve({ error: 'old failure' });
    await first.promise;
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));

    expect(tab.editor?.sync).toBe('syncing');
    expect(notify).not.toHaveBeenCalled();

    second.resolve({ ok: true });
    await vi.waitFor(() => expect(tab.editor?.sync).toBe('synced'));
  });

  it('reports an earlier save commit while the latest save owns the icon', async () => {
    const first = Promise.withResolvers<{ ok: true; commitSummary: string }>();
    const second = Promise.withResolvers<{ ok: true }>();
    const saveSync = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { managers, url } = setupSynced(saveSync);
    const tab = managers.tab.editorTabByUrl(url)!;
    notify.mockClear();

    saveFile(managers, url, 'first');
    saveFile(managers, url, 'second');
    first.resolve({ ok: true, commitSummary: '' });
    await first.promise;

    expect(notify).toHaveBeenCalledExactlyOnceWith(managers, 'file-operation', tab.label, 'Committed to origin');
    expect(tab.editor.sync).toBe('syncing');

    second.resolve({ ok: true });
    await second.promise;
    expect(tab.editor.sync).toBe('synced');
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['failure', { error: 'old editor failure' }],
    ['successful commit', { ok: true, commitSummary: '1 file changed' }],
  ] as const)('does not attribute a pending %s to a replacement editor with the same label', async (_outcome, result) => {
    const pending = Promise.withResolvers<typeof result>();
    const { managers, file, url } = setupSynced(() => pending.promise);
    const previous = managers.tab.tabs.find((item) => item.editor)!;
    const refresh = vi.fn();
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh } as unknown as Managers['editorWatch'];
    saveFile(managers, url, 'updated');
    tabRuntime(previous).closing = true;
    managers.tab.tabs = managers.tab.tabs.filter((item) => item !== previous);
    const replacementLabel = managers.tab.openEditorTab({
      name: 'synced.txt', path: file, size: '8 B', url: managers.tab.registerFile(file), sync: 'synced',
    });
    const replacement = managers.tab.editorTab(replacementLabel)!;
    notify.mockClear();

    pending.resolve(result);
    await pending.promise;
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledWith(replacementLabel));

    expect(replacement.editor?.sync).toBe('synced');
    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps sync ownership when closing an unrelated tab copies the tab records', async () => {
    const pending = Promise.withResolvers<{ ok: true }>();
    const { managers, url } = setupSynced(() => pending.promise);
    const owner = managers.tab.tabs.find((item) => item.editor)!;
    managers.tab.openEditorTab({ name: 'other.txt', path: '/sync/other.txt', size: '1 B', url: managers.tab.registerFile('/sync/other.txt') });
    saveFile(managers, url, 'updated');
    managers.tab.tabs = removeTabAt(managers.tab.tabs, managers.tab.tabs.findIndex((item) => item.label === 'other.txt'));

    pending.resolve({ ok: true });
    await pending.promise;
    await vi.waitFor(() => expect(owner.editor?.sync).toBe('synced'));
  });

  it('re-checks every open synced tab once the cycle\'s pull has run, but no unsynced one', async () => {
    const { promise, resolve } = Promise.withResolvers<{ ok: true }>();
    const { managers, url } = setupSynced(() => promise);
    const refresh = vi.fn();
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh } as unknown as Managers['editorWatch'];
    const other = managers.tab.openEditorTab({ name: 'other.md', path: '/sync/other.md', size: '1 B', url: managers.tab.registerFile('/sync/other.md'), sync: 'synced' });
    const plain = managers.tab.openEditorTab({ name: 'plain.md', path: '/plain.md', size: '1 B', url: managers.tab.registerFile('/plain.md') });
    const saved = managers.tab.tabs.find((t) => t.editor?.name === 'synced.txt')!.label;

    saveFile(managers, url, 'updated content');
    expect(refresh).not.toHaveBeenCalled();
    resolve({ ok: true });

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
    expect(refresh).toHaveBeenCalledWith(saved);
    expect(refresh).toHaveBeenCalledWith(other);
    expect(refresh).not.toHaveBeenCalledWith(plain);
  });

  it('does not start a sync cycle for a tab with no sync field', () => {
    const saveSync = vi.fn();
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
    managers.gitSync = { saveSync } as unknown as Managers['gitSync'];
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-save-nosync-'));
    const file = path.join(dir, 'plain.txt');
    writeFileSync(file, 'original');
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name: 'plain.txt', path: file, size: '8 B', url });

    saveFile(managers, url, 'updated content');

    expect(saveSync).not.toHaveBeenCalled();
  });
});

describe('saveFile new-file auto-suffix', () => {
  function setupNewFile(dir: string, name = 'untitled.md') {
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
    const file = path.join(dir, name);
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name, path: file, size: 'unknown', url, newFile: true });
    return { managers, file, url };
  }

  it('writes untitled.md when there is no clash', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-save-newfile-'));
    const { managers, file, url } = setupNewFile(dir);
    saveFile(managers, url, 'hello');
    expect(readFileSync(file, 'utf8')).toBe('hello');
    const tab = managers.tab.tabs.find((t) => t.editor);
    expect(tab?.editor?.path).toBe(file);
    expect(tab?.editor?.newFile).toBe(false);
  });

  it('auto-suffixes to untitled-2.md when untitled.md already exists', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-save-newfile-'));
    writeFileSync(path.join(dir, 'untitled.md'), 'existing');
    const { managers, url } = setupNewFile(dir);
    saveFile(managers, url, 'hello');
    const tab = managers.tab.tabs.find((t) => t.editor);
    expect(tab?.editor?.path).toBe(path.join(dir, 'untitled-2.md'));
    expect(tab?.editor?.name).toBe('untitled-2.md');
    expect(tab?.title).toBe('untitled-2.md');
    expect(readFileSync(path.join(dir, 'untitled-2.md'), 'utf8')).toBe('hello');
    expect(readFileSync(path.join(dir, 'untitled.md'), 'utf8')).toBe('existing');
    expect(tab?.editor?.newFile).toBe(false);
    expect(managers.tab.openFilePath(url.slice('/open/'.length))).toBeUndefined();
    expect(managers.tab.openFilePath(tab?.editor?.url.slice('/open/'.length) ?? '')).toBe(path.join(dir, 'untitled-2.md'));
    expect(() => saveFile(managers, url, 'overwritten')).toThrow('unknown file ref');
    expect(readFileSync(path.join(dir, 'untitled.md'), 'utf8')).toBe('existing');
  });

  it('a non-new-file editor still overwrites as before, even if the target already exists', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-save-newfile-'));
    const file = path.join(dir, 'existing.txt');
    writeFileSync(file, 'original');
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name: 'existing.txt', path: file, size: '8 B', url });
    saveFile(managers, url, 'updated');
    expect(readFileSync(file, 'utf8')).toBe('updated');
  });
});

describe('saveFile authorized first save', () => {
  function scratch() {
    return realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-save-authorized-')));
  }

  function setupMissing(root: string, requested: string, authorizedRoot = root, sourceId?: string) {
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
    const file = requested;
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({
      name: path.basename(file), path: file, size: 'unknown', url, newFile: true, authorizedRoot,
      ...(sourceId && { sourceId }),
    });
    return { managers, file, url, tab: managers.tab.tabs.find((t) => t.editor)! };
  }

  it('creates neither the nested folders nor the file until the first explicit save', () => {
    const root = scratch();
    const { managers, file, url, tab } = setupMissing(root, path.join(root, 'nested/new.txt'));
    expect(existsSync(file)).toBe(false);
    expect(existsSync(path.join(root, 'nested'))).toBe(false);

    saveFile(managers, url, 'draft', contentHash(''));

    expect(readFileSync(file, 'utf8')).toBe('draft');
    expect(existsSync(path.join(root, 'nested'))).toBe(true);
    expect(tab.editor?.newFile).toBe(false);
  });

  it('creates the nested folders and file on first save when the view carries the launch identity', () => {
    const root = scratch();
    const { managers, file, url, tab } = setupMissing(root, path.join(root, 'nested/new.txt'), root, 'build');
    expect(existsSync(file)).toBe(false);
    expect(existsSync(path.join(root, 'nested'))).toBe(false);

    saveFile(managers, url, 'draft', contentHash(''));

    expect(readFileSync(file, 'utf8')).toBe('draft');
    expect(existsSync(path.join(root, 'nested'))).toBe(true);
    expect(tab.editor?.newFile).toBe(false);
    expect(tab.editor?.authorizedRoot).toBe(root);
    expect(tab.editor?.sourceId).toBe('build');
  });

  it('raises the create conflict for a rival file without writing it when the view carries the launch identity', () => {
    const root = scratch();
    const { managers, file, url, tab } = setupMissing(root, path.join(root, 'nested/conflict.txt'), root, 'build');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, 'external bytes');
    tab.editorDraft = { content: 'unsaved draft', updatedAt: Date.now() };

    expect(() => saveFile(managers, url, 'unsaved draft', contentHash(''))).toThrow(SAVE_CONFLICT_ERROR);

    expect(readFileSync(file, 'utf8')).toBe('external bytes');
    expect(tab.editorDraft?.content).toBe('unsaved draft');
    expect(tab.editor?.newFile).toBe(true);
  });

  it('refuses a rival create without touching its bytes or the unsaved draft', () => {
    const root = scratch();
    const { managers, file, url, tab } = setupMissing(root, path.join(root, 'nested/conflict.txt'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, 'external bytes');
    tab.editorDraft = { content: 'unsaved draft', updatedAt: Date.now() };

    expect(() => saveFile(managers, url, 'unsaved draft', contentHash(''))).toThrow(SAVE_CONFLICT_ERROR);

    expect(readFileSync(file, 'utf8')).toBe('external bytes');
    expect(tab.editorDraft?.content).toBe('unsaved draft');
    expect(tab.editor?.newFile).toBe(true);
  });

  it('lets the overwrite retry replace the rival file without the create-if-absent check', () => {
    const root = scratch();
    const { managers, file, url, tab } = setupMissing(root, path.join(root, 'nested/conflict.txt'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, 'external bytes');
    expect(() => saveFile(managers, url, 'my draft', contentHash(''))).toThrow(SAVE_CONFLICT_ERROR);

    saveFile(managers, url, 'my draft');

    expect(readFileSync(file, 'utf8')).toBe('my draft');
    expect(tab.editorDraft).toBeUndefined();
    expect(tab.editor?.newFile).toBe(false);
  });

  it('refuses a protected target before any folder is created', () => {
    const root = scratch();
    const { managers, file, url } = setupMissing(root, path.join(root, '.janissary/roles.json'));

    expect(() => saveFile(managers, url, 'x', contentHash(''))).toThrow('Protected file');
    expect(existsSync(file)).toBe(false);
    expect(existsSync(path.join(root, '.janissary'))).toBe(false);
  });

  it('refuses a target outside the authorized root before any folder is created', () => {
    const { managers, file, url } = setupMissing(scratch(), path.join(scratch(), 'escape.txt'));

    expect(() => saveFile(managers, url, 'x', contentHash(''))).toThrow('Outside the workspace');
    expect(existsSync(file)).toBe(false);
  });
});

describe('saveFile remote editor write-back', () => {
  function setupRemote(writeFile: FileSystemPort['writeFile'], editor?: { authorizedRoot: string; sourceId: string }) {
    initRemoteFileCache(mkdtempSync(path.join(tmpdir(), 'janus-save-remote-')));
    const filesystem = { writeFile } as FileSystemPort;
    const file = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
      'src/notes.txt', Buffer.from('remote'),
      { filesystem, root: '/remote/ws', relPath: 'src/notes.txt', label: 'files', ...editor },
    );
    const managers = {} as Managers;
    managers.shellTranscript = notWriting;
    managers.tab = new TabManager(managers);
    managers.editorWatch = { watch: () => {}, markSaved: () => {}, refresh: () => {} } as unknown as Managers['editorWatch'];
    const url = managers.tab.registerFile(file);
    managers.tab.openEditorTab({ name: 'notes.txt', path: file, size: '6 B', url });
    return { managers, file, url, tab: managers.tab.tabs.find((t) => t.editor)! };
  }

  it('writes to the record root and relPath with the cached authorization, finishing only on success', async () => {
    const writeFile = vi.fn().mockResolvedValue({ ok: true });
    const editor = { authorizedRoot: '/remote/ws', sourceId: 'source-id' };
    const { managers, file, url, tab } = setupRemote(writeFile, editor);
    tab.editorDraft = { content: 'changed', updatedAt: Date.now() };

    await saveFile(managers, url, 'changed');

    expect(writeFile).toHaveBeenCalledWith(
      '/remote/ws', 'src/notes.txt', Buffer.from('changed'), undefined, undefined, editor,
    );
    expect(readFileSync(file, 'utf8')).toBe('changed');
    expect(tab.editorDraft).toBeUndefined();
  });

  it('applies the same authorization after the cached path is renamed', async () => {
    const writeFile = vi.fn().mockResolvedValue({ ok: true });
    const editor = { authorizedRoot: '/remote/ws', sourceId: 'source-id' };
    const { managers, file } = setupRemote(writeFile, editor);
    const renamed = path.join(path.dirname(file), 'renamed.txt');
    writeFileSync(renamed, 'remote');
    retargetRemoteFileRecord(file, renamed);
    managers.tab.retargetEditorTab(file, renamed);
    const tab = managers.tab.tabs.find((t) => t.editor)!;

    await saveFile(managers, tab.editor!.url, 'changed');

    expect(writeFile).toHaveBeenCalledWith(
      '/remote/ws', 'src/renamed.txt', Buffer.from('changed'), undefined, undefined, editor,
    );
    expect(readFileSync(renamed, 'utf8')).toBe('changed');
  });
});
