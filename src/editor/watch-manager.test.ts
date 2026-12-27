import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, statSync, utimesSync, renameSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import type * as NodeFs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { EditorView, Tab } from '../tab/types.js';
import type { Managers } from '../managers.js';
import { saveFile } from './save.js';

const watchMock = vi.fn();

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFs>();
  return { ...actual, watch: (...args: unknown[]) => watchMock(...args) };
});

const { EditorWatchManager } = await import('./watch-manager.js');
type EditorWatchManagerInstance = InstanceType<typeof EditorWatchManager>;

function makeTab(label: string, editor: EditorView): Tab {
  return {
    label, dotColor: '#fff', number: 1, group: 1, groupColor: '#fff',
    log: [], cmdHistory: [], cmdHistoryIdx: -1, scrollOffset: 0, editor,
  };
}

describe('EditorWatchManager', () => {
  let root: string;
  let file: string;
  let tabs: Tab[];
  let managers: unknown;
  let closeFns: (() => void)[];
  let errorFns: (() => void)[];

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'editor-watch-mgr-'));
    file = path.join(root, 'notes.txt');
    writeFileSync(file, 'hello');
    closeFns = [];
    errorFns = [];
    watchMock.mockReset();
    watchMock.mockImplementation(() => {
      const close = vi.fn();
      closeFns.push(close);
      const watcher = { close, on: vi.fn() };
      watcher.on.mockImplementation((_event, listener) => {
        errorFns.push(listener as () => void);
        return watcher;
      });
      return watcher;
    });
    tabs = [makeTab('notes', { name: 'notes.txt', path: file, size: '5 B', url: '/open/1' })];
    managers = {
      tab: {
        get tabs() { return tabs; },
        byLabel: (label: string) => tabs.find((t) => t.label === label),
        editorTabByUrl: (url: string) => tabs.find((t) => t.editor?.url === url),
      },
    };
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const run = (): EditorWatchManagerInstance => new EditorWatchManager(managers as never);

  it('replaces the watch after atomic save and detects the next external edit', () => {
    vi.useFakeTimers();
    const manager = run();
    try {
      manager.watch('notes', file);
      expect(watchMock).toHaveBeenCalledWith(root, expect.any(Function));
      const oldEvent = watchMock.mock.calls[0][1] as () => void;
      oldEvent();
      const       saveManagers = {
        tab: {
          tabs,
          byLabel: (label: string) => tabs.find((t) => t.label === label),
          editorTabByUrl: (url: string) => tabs.find((t) => t.editor?.url === url),
          openFilePath: () => file,
        }, editorWatch: manager, shellTranscript: { isWriting: () => false },
      } as unknown as Managers;

      saveFile(saveManagers, '/open/1', 'saved atomically');

      expect(watchMock).toHaveBeenCalledTimes(2);
      expect(closeFns[0]).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
      const newEvent = watchMock.mock.calls[1][1] as () => void;
      oldEvent();
      newEvent();
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBeUndefined();

      writeFileSync(file, 'changed externally');
      const later = new Date(Date.now() + 2000);
      utimesSync(file, later, later);
      newEvent();
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBe(statSync(file).mtimeMs);
    } finally {
      manager.dispose();
      vi.useRealTimers();
    }
    expect(closeFns[1]).toHaveBeenCalledOnce();
  });

  it('watches the file and pushes a new mtimeMs onto the tab after an external change', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      expect(watchMock).toHaveBeenCalledTimes(1);

      writeFileSync(file, 'changed elsewhere');
      const onEvent = watchMock.mock.calls[0][1] as () => void;
      onEvent();
      vi.advanceTimersByTime(150);

      expect(tabs[0].editor?.mtimeMs).toBe(statSync(file).mtimeMs);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores named events for another entry and checks unnamed events', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      writeFileSync(file, 'changed elsewhere');
      const onEvent = watchMock.mock.calls[0][1] as (event: string, filename: string | null) => void;

      onEvent('change', 'other.txt');
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBeUndefined();

      onEvent('rename', null);
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBe(statSync(file).mtimeMs);
    } finally {
      vi.useRealTimers();
    }
  });

  it('continues observing after successive atomic replacements and a later edit', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      const onEvent = watchMock.mock.calls[0][1] as (event: string, filename: string | null) => void;
      for (const attempt of [1, 2]) {
        const replacement = `${file}.${attempt}`;
        writeFileSync(replacement, `replacement ${attempt}`);
        const future = new Date(Date.now() + attempt * 2000);
        utimesSync(replacement, future, future);
        renameSync(replacement, file);
        onEvent('rename', 'notes.txt');
        vi.advanceTimersByTime(150);
        expect(tabs[0].editor?.mtimeMs).toBe(statSync(file).mtimeMs);
      }

      writeFileSync(file, 'later edit');
      const later = new Date(Date.now() + 6000);
      utimesSync(file, later, later);
      onEvent('change', 'notes.txt');
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBe(statSync(file).mtimeMs);
      expect(watchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps observing a target while it is deleted and recreated', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      const onEvent = watchMock.mock.calls[0][1] as (event: string, filename: string | null) => void;
      rmSync(file);
      onEvent('rename', 'notes.txt');
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBeUndefined();

      writeFileSync(file, 'recreated');
      const future = new Date(Date.now() + 4000);
      utimesSync(file, future, future);
      onEvent('rename', 'notes.txt');
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBe(statSync(file).mtimeMs);
      expect(watchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('watches a symlink\'s target too, reporting its edits and following the link to a new target', () => {
    vi.useFakeTimers();
    const manager = run();
    try {
      const targets = ['one', 'two'].map((name) => {
        const directory = path.join(root, name);
        mkdirSync(directory);
        const target = path.join(directory, `${name}.txt`);
        writeFileSync(target, name);
        return realpathSync(target);
      });
      const link = path.join(root, 'link.txt');
      symlinkSync(targets[0], link);
      const watchedDirectories = () => watchMock.mock.calls.map(([directory]) => directory as string);
      const emit = (call: number, filename: string) => {
        (watchMock.mock.calls[call][1] as (event: string, name: string) => void)('change', filename);
        vi.advanceTimersByTime(150);
      };
      manager.watch('notes', link);
      expect(watchedDirectories()).toEqual([root, path.dirname(targets[0])]);

      utimesSync(targets[0], new Date(5000), new Date(5000));
      emit(1, 'one.txt');
      expect(tabs[0].editor?.mtimeMs).toBe(5000);

      utimesSync(targets[1], new Date(9000), new Date(9000));
      rmSync(link);
      symlinkSync(targets[1], link);
      emit(0, 'link.txt');
      expect(tabs[0].editor?.mtimeMs).toBe(9000);
      expect(watchedDirectories().slice(2)).toEqual([root, path.dirname(targets[1])]);
      expect(closeFns[0]).toHaveBeenCalledOnce();
      expect(closeFns[1]).toHaveBeenCalledOnce();
    } finally {
      manager.dispose();
      vi.useRealTimers();
    }
    expect(closeFns[2]).toHaveBeenCalledOnce();
    expect(closeFns[3]).toHaveBeenCalledOnce();
  });

  it('ignores a watch event when the mtime has not actually moved', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      const onEvent = watchMock.mock.calls[0][1] as () => void;
      onEvent();
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('markSaved moves the baseline forward so the app\'s own write is not reported as external', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      writeFileSync(file, 'saved by the app');
      const savedMtime = statSync(file).mtimeMs;
      manager.markSaved('notes', savedMtime);

      const onEvent = watchMock.mock.calls[0][1] as () => void;
      onEvent();
      vi.advanceTimersByTime(150);

      expect(tabs[0].editor?.mtimeMs).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('closeTab closes the watcher for that label', () => {
    const manager = run();
    manager.watch('notes', file);
    manager.closeTab('notes');
    expect(closeFns[0]).toHaveBeenCalledOnce();
  });

  it('closeTab cancels a pending check and watcher errors remove the failed state', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      const onEvent = watchMock.mock.calls[0][1] as () => void;
      onEvent();
      manager.closeTab('notes');
      vi.advanceTimersByTime(150);
      expect(tabs[0].editor?.mtimeMs).toBeUndefined();

      manager.watch('notes', file);
      writeFileSync(file, 'changed');
      errorFns[1]();
      expect(closeFns[1]).toHaveBeenCalledOnce();
      manager.refresh('notes');
      expect(watchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('dispose cancels a pending directory event check', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.watch('notes', file);
      writeFileSync(file, 'changed elsewhere');
      const onEvent = watchMock.mock.calls[0][1] as () => void;
      onEvent();

      manager.dispose();
      vi.advanceTimersByTime(150);

      expect(tabs[0].editor?.mtimeMs).toBeUndefined();
      expect(closeFns[0]).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('watch replaces an existing watcher for the same label', () => {
    const manager = run();
    manager.watch('notes', file);
    manager.watch('notes', file);
    expect(watchMock).toHaveBeenCalledTimes(2);
    expect(closeFns[0]).toHaveBeenCalledOnce();
  });

  it('dispose closes every watcher', () => {
    const manager = run();
    manager.watch('notes', file);
    manager.dispose();
    expect(closeFns[0]).toHaveBeenCalledOnce();
  });

  it('does nothing for an unknown label', () => {
    const manager = run();
    expect(() => manager.closeTab('ghost')).not.toThrow();
    expect(() => manager.markSaved('ghost', 0)).not.toThrow();
  });

  it('refresh detects a change since the last baseline and pushes the new mtimeMs onto the tab', () => {
    const manager = run();
    manager.watch('notes', file);
    writeFileSync(file, 'changed elsewhere');

    manager.refresh('notes');

    expect(tabs[0].editor?.mtimeMs).toBe(statSync(file).mtimeMs);
  });

  it('refresh re-arms the watcher, replacing the previous one', () => {
    const manager = run();
    manager.watch('notes', file);
    manager.refresh('notes');
    expect(watchMock).toHaveBeenCalledTimes(2);
    expect(closeFns[0]).toHaveBeenCalledOnce();
  });

  it('refresh does nothing for an unknown label', () => {
    const manager = run();
    expect(() => manager.refresh('ghost')).not.toThrow();
    expect(watchMock).not.toHaveBeenCalled();
  });
});
