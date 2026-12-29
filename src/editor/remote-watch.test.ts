import { mkdtempSync, readFileSync, renameSync, rmSync, statSync, utimesSync } from 'node:fs';
import type * as NodeFs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tab } from '../tab/types.js';
import type { Managers } from '../managers.js';
import type { FileSystemPort, WatchHandle } from '../file/navigator/filesystem-port.js';
import {
  clearRemoteFileCache, forgetRemoteFilesOf, initRemoteFileCache, materializeRemoteFile,
  rekeyRemoteFileRecord, updateRemoteFileRelPath,
} from '../file/navigator/remote/file-cache.js';
import { EDITOR_MAX_BYTES } from '../openers/editor.js';

const localWatch = vi.hoisted(() => vi.fn());

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFs>();
  return { ...actual, watch: localWatch };
});

const { EditorWatchManager } = await import('./watch-manager.js');

const SETTLE_MS = 250;
const LABEL = 'notes';

describe('live reload of a cached remote file', () => {
  let project: string;
  let remote: Map<string, { content: string; modified: number; size?: number }>;
  let events: Map<string, () => void>;
  let stop: ReturnType<typeof vi.fn<() => void>>;
  let watch: ReturnType<typeof vi.fn<(root: string, directory: string, onChange: () => void) => Promise<WatchHandle>>>;
  let readFile: ReturnType<typeof vi.fn<(root: string, file: string) => Promise<Uint8Array>>>;
  let filesystem: FileSystemPort;
  let manager: InstanceType<typeof EditorWatchManager>;
  let tab: Tab;
  let file: string;

  beforeEach(() => {
    vi.useFakeTimers();
    project = mkdtempSync(path.join(tmpdir(), 'janus-remote-watch-'));
    initRemoteFileCache(project);
    localWatch.mockReset();
    localWatch.mockImplementation(() => ({ close: vi.fn(), on: vi.fn() }));
    remote = new Map([['src/notes.txt', { content: 'first', modified: 1 }]]);
    events = new Map();
    stop = vi.fn<() => void>();
    watch = vi.fn(async (_root, directory, onChange) => {
      events.set(directory, onChange);
      return { stop };
    });
    readFile = vi.fn(async (_root, name) => {
      const entry = remote.get(name);
      if (!entry) throw new Error('missing');
      return Buffer.from(entry.content);
    });
    const statRows = async (_root: string, names: string[]) => Object.fromEntries(names.map((name) => {
      const entry = remote.get(name);
      return [name, entry ? { size: entry.size ?? entry.content.length, modified: entry.modified, mode: 0o644 } : null];
    }));
    filesystem = { watch, readFile, statRows } as unknown as FileSystemPort;
    file = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/ws', workspaceLabel: 'claude' }, 'src/notes.txt', Buffer.from('first'),
      { filesystem, root: '/ws', relPath: 'src/notes.txt', label: 'files' },
    );
    utimesSync(file, new Date(1000), new Date(1000));
    tab = { label: LABEL, editor: { name: 'notes.txt', path: file, size: '5 B', url: '/open/1' } } as Tab;
    manager = new EditorWatchManager({ tab: { byLabel: () => tab } } as unknown as Managers);
  });

  afterEach(() => {
    manager.dispose();
    clearRemoteFileCache();
    vi.useRealTimers();
    rmSync(project, { recursive: true, force: true });
  });

  const settle = () => vi.advanceTimersByTimeAsync(SETTLE_MS);
  const cached = () => readFileSync(file, 'utf8');
  const fireLocal = () => { (localWatch.mock.lastCall?.[1] as (event: string, name: string) => void)('rename', path.basename(file)); };
  const changeRemote = (content: string, modified: number, name = 'src/notes.txt') => {
    remote.set(name, { content, modified });
    events.get('src')?.();
  };
  const open = async () => {
    manager.watch(LABEL, file);
    await settle();
    readFile.mockClear();
  };

  it('reports a remote change to the tab with the new content already in the cached copy', async () => {
    await open();
    expect(watch).toHaveBeenCalledExactlyOnceWith('/ws', 'src', expect.any(Function));
    expect(tab.editor?.mtimeMs).toBeUndefined();

    changeRemote('second', 2);
    await settle();
    fireLocal();
    await settle();

    expect(cached()).toBe('second');
    expect(tab.editor?.mtimeMs).toBe(statSync(file).mtimeMs);
  });

  it('picks up a change made between opening the file and the watch being ready', async () => {
    remote.set('src/notes.txt', { content: 'early', modified: 2 });

    manager.watch(LABEL, file);
    await settle();

    expect(cached()).toBe('early');
  });

  it('watches the workspace root for a file at the top of the tree', async () => {
    const top = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: '/ws', workspaceLabel: 'claude' }, 'top.txt', Buffer.from('top'),
      { filesystem, root: '/ws', relPath: 'top.txt', label: 'files' },
    );

    manager.watch(LABEL, top);
    await settle();

    expect(watch).toHaveBeenCalledExactlyOnceWith('/ws', '', expect.any(Function));
  });

  it('does not read the file when only a sibling changed', async () => {
    await open();

    changeRemote('other', 9, 'src/other.txt');
    await settle();

    expect(readFile).not.toHaveBeenCalled();
    expect(cached()).toBe('first');
  });

  it('leaves the cached copy untouched when the event is the editor\'s own save', async () => {
    await open();
    const before = statSync(file);

    changeRemote('first', 5);
    await settle();

    expect(readFile).toHaveBeenCalledOnce();
    expect(statSync(file).ino).toBe(before.ino);
    expect(statSync(file).mtimeMs).toBe(before.mtimeMs);
  });

  it('keeps one remote watch across saves', async () => {
    await open();

    manager.markSaved(LABEL, statSync(file).mtimeMs);
    await settle();

    expect(watch).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
  });

  it.each([
    ['a save', () => { manager.markSaved(LABEL, statSync(file).mtimeMs); }],
    ['a newer change', () => { changeRemote('newest', 3); }],
  ])('drops a read that %s overtook', async (_name, overtake) => {
    await open();
    const slow = Promise.withResolvers<Uint8Array>();
    readFile.mockImplementationOnce(() => slow.promise);
    changeRemote('stale', 2);
    await settle();
    expect(readFile).toHaveBeenCalledOnce();

    remote.set('src/notes.txt', { content: 'newest', modified: 3 });
    overtake();
    slow.resolve(Buffer.from('stale'));
    await vi.advanceTimersByTimeAsync(0);
    expect(cached()).toBe('first');
    await settle();

    expect(cached()).toBe('newest');
  });

  it('keeps reloading after the file is renamed from its editor', async () => {
    await open();
    const renamed = path.join(path.dirname(file), 'plan.md');
    renameSync(file, renamed);
    manager.watch(LABEL, renamed);
    rekeyRemoteFileRecord(file, renamed);
    updateRemoteFileRelPath(renamed, 'src/plan.md');

    changeRemote('renamed content', 4, 'src/plan.md');
    await settle();

    expect(readFileSync(renamed, 'utf8')).toBe('renamed content');
    expect(watch).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
  });

  it('releases the remote watch and its pending check when the editor closes', async () => {
    await open();
    changeRemote('second', 2);

    manager.closeTab(LABEL);
    await settle();

    expect(stop).toHaveBeenCalledOnce();
    expect(readFile).not.toHaveBeenCalled();
    expect(cached()).toBe('first');
  });

  it('releases a remote watch that is granted after the editor closed', async () => {
    const granted = Promise.withResolvers<WatchHandle>();
    watch.mockImplementationOnce(() => granted.promise);
    manager.watch(LABEL, file);
    manager.closeTab(LABEL);

    granted.resolve({ stop });
    await settle();

    expect(stop).toHaveBeenCalledOnce();
    expect(readFile).not.toHaveBeenCalled();
  });

  it('stops following a file whose route to the host is gone', async () => {
    await open();

    forgetRemoteFilesOf(filesystem);
    changeRemote('second', 2);
    await settle();

    expect(readFile).not.toHaveBeenCalled();
    expect(cached()).toBe('first');
  });

  it('still observes the cached copy when the host refuses the watch', async () => {
    watch.mockRejectedValueOnce(new Error('refused'));

    manager.watch(LABEL, file);
    utimesSync(file, new Date(5000), new Date(5000));
    fireLocal();
    await settle();

    expect(tab.editor?.mtimeMs).toBe(5000);
  });

  it('keeps the last content after a failed read and recovers on the next event', async () => {
    await open();
    readFile.mockRejectedValueOnce(new Error('unreadable'));
    changeRemote('second', 2);
    await settle();
    expect(cached()).toBe('first');

    events.get('src')?.();
    await settle();

    expect(cached()).toBe('second');
  });

  it('keeps the last content when the remote file is deleted', async () => {
    await open();

    remote.delete('src/notes.txt');
    events.get('src')?.();
    await settle();

    expect(readFile).not.toHaveBeenCalled();
    expect(cached()).toBe('first');
  });

  it.each([
    ['exactly at', EDITOR_MAX_BYTES, 'grown'],
    ['one byte over', EDITOR_MAX_BYTES + 1, 'first'],
  ])('handles a remote file %s the editor size limit', async (_name, size, expected) => {
    await open();

    remote.set('src/notes.txt', { content: 'grown', modified: 2, size });
    events.get('src')?.();
    await settle();

    expect(cached()).toBe(expected);
  });
});
