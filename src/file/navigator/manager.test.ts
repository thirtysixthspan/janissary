import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chmodSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import type * as NodeFs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { messageBus } from '../../bus.js';
import type { LogEntry, Tab } from '../../tab/types.js';
import { NotificationQueue } from '../../notifications/queue.js';
import { resolveTreeSelections } from './selection/request.js';
import { parseFileNavigatorArgs } from './args.js';

const watchMock = vi.fn();

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFs>();
  return { ...actual, watch: (...args: unknown[]) => watchMock(...args) };
});

const changedPathsMock = vi.fn((_root: string): Promise<Map<string, string>> => Promise.resolve(new Map<string, string>()));
const currentBranchMock = vi.fn((_root: string): Promise<string | undefined> => Promise.resolve(undefined));
const currentBranchSyncMock = vi.fn<(_root: string) => string | undefined>();
const remoteUrlMock = vi.fn((_root: string): Promise<string | undefined> => Promise.resolve(undefined));
const defaultBranchMock = vi.fn((_root: string): Promise<string | undefined> => Promise.resolve(undefined));
const pullRootMock = vi.fn((_root: string): Promise<string> => Promise.resolve(''));
type CommitResultShape = { committed: true; summary: string } | { committed: false };
const commitRootMock = vi.fn(
  (_root: string, _message: string, _paths: string[]): Promise<CommitResultShape> =>
    Promise.resolve({ committed: true, summary: '' }),
);

vi.mock('../../git/status.js', async (importOriginal) => ({
  ...(await importOriginal()) as Record<string, unknown>,
  changedPaths: (...args: [string]) => changedPathsMock(...args),
  currentBranch: (...args: [string]) => currentBranchMock(...args),
  currentBranchSync: (...args: [string]) => currentBranchSyncMock(...args),
  remoteUrl: (...args: [string]) => remoteUrlMock(...args),
  defaultBranch: (...args: [string]) => defaultBranchMock(...args),
}));

vi.mock('../../git/pull.js', () => ({
  pullRoot: (...args: [string]) => pullRootMock(...args),
}));

vi.mock('../../git/commit.js', () => ({
  commitRoot: (...args: [string, string, string[]]) => commitRootMock(...args),
  commitLeftStagingInPlace: () => false,
}));

const writeGitFailureOutputMock = vi.fn((_label: string, _failedAt: number, _error: unknown): string | undefined => undefined);

vi.mock('../../git/failure-output.js', () => ({
  writeGitFailureOutput: (...args: [string, number, unknown]) => writeGitFailureOutputMock(...args),
}));

const { FileNavigatorManager } = await import('./manager.js');
type FileNavigatorManagerInstance = InstanceType<typeof FileNavigatorManager>;

describe('FileNavigatorManager', () => {
  let root: string;
  let otherRoot: string;
  let outputs: string[];
  let entries: LogEntry[];
  let tabs: Tab[];
  let activeTab: number;
  let managers: unknown;
  let closeFns: (() => void)[];
  let retargetEditorTabMock: ReturnType<typeof vi.fn>;
  let writingTranscripts: Set<string>;

  beforeEach(() => {
    writingTranscripts = new Set();
    root = mkdtempSync(path.join(tmpdir(), 'file-navigator-mgr-'));
    otherRoot = mkdtempSync(path.join(tmpdir(), 'file-navigator-mgr-other-'));
    outputs = [];
    entries = [];
    activeTab = 0;
    writeGitFailureOutputMock.mockReset();
    writeGitFailureOutputMock.mockReturnValue(undefined);
    closeFns = [];
    watchMock.mockReset();
    changedPathsMock.mockReset();
    changedPathsMock.mockResolvedValue(new Map());
    currentBranchMock.mockReset();
    currentBranchMock.mockResolvedValue(undefined);
    currentBranchSyncMock.mockReset();
    remoteUrlMock.mockReset();
    remoteUrlMock.mockResolvedValue(undefined);
    defaultBranchMock.mockReset();
    defaultBranchMock.mockResolvedValue(undefined);
    pullRootMock.mockReset();
    pullRootMock.mockResolvedValue('');
    commitRootMock.mockReset();
    commitRootMock.mockResolvedValue({ committed: true, summary: '' });
    watchMock.mockImplementation(() => {
      const close = vi.fn();
      closeFns.push(close);
      return { close };
    });
    const janus: Tab = {
      label: 'janus', dotColor: '#fff', number: 1, group: 1, groupColor: '#fff',
      log: [], cmdHistory: [], cmdHistoryIdx: -1, scrollOffset: 0,
    };
    const other: Tab = {
      label: 'other', dotColor: '#fff', number: 1, group: 1, groupColor: '#fff',
      log: [], cmdHistory: [], cmdHistoryIdx: -1, scrollOffset: 0,
    };
    tabs = [janus, other];
    retargetEditorTabMock = vi.fn();
    managers = {
      tab: {
        get tabs() { return tabs; },
        launchDir: root,
        byLabel: (label: string) => tabs.find((t) => t.label === label),
        editorTabByUrl: (url: string) => tabs.find((t) => t.editor?.url === url),
        filesTabByRoot: (r: string) => tabs.find((t) => t.files?.root === r),
        cwdOf: (label: string) => (label === 'other' || label === 'in' ? otherRoot : root),
        workingDirOf: (label: string) => (label === 'other' || label === 'in' ? otherRoot : root),
        append: (_label: string, entry: LogEntry) => { outputs.push(entry.output); entries.push(entry); },
        findIndex: (label: string) => tabs.findIndex((t) => t.label === label),
        setActiveTab: (index: number) => { activeTab = index; },
        setDock: (index: number, dock: 'left' | 'right' | null) => {
          const tab = tabs[index];
          if (!tab) return;
          tab.dock = dock ?? undefined;
          if (dock === null) activeTab = index;
        },
        cur: () => tabs[activeTab],
        mostRecentFileNavigatorLabel: () => tabs.find((t) => t.files)?.label,
        setCwd: () => {},
        openFilesTab: (view: { root: string; rows: unknown[] }) => {
          const label = `navigator${tabs.length > 2 ? `-${tabs.length}` : ''}`;
          tabs = [...tabs, { ...janus, label, files: view as never }];
          activeTab = tabs.length - 1;
        },
        // A file-operation report notifies, and a notification opens the feed when none is open.
        openNotificationsTab: () => {
          tabs = [...tabs, { ...janus, label: 'notifications', view: 'notifications' }];
        },
        retargetEditorTab: retargetEditorTabMock,
        // A failed navigation reports the directory it could not reach, abbreviated the way the
        // transcript abbreviates one.
        shorten: (p: string) => p,
      },
      remote: { workspaceOf: () => undefined as string | undefined },
      notifications: new NotificationQueue(),
      shellTranscript: { isWriting: (filePath: string) => writingTranscripts.has(filePath) },
    };
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const run = () => {
    const manager = new FileNavigatorManager(managers as never);
    return new Proxy(manager, {
      get(target, property) {
        if (property === 'open') {
          return (command: string, label: string) => {
            const parsed = parseFileNavigatorArgs(command.replace(/^files\b\s*/i, ''));
            if (parsed.kind !== 'open') throw new Error('manager tests require an open command');
            return target.open(parsed, label, (output) => {
              (managers as { tab: { append: (name: string, entry: LogEntry) => void } })
                .tab.append(label, { input: command, output });
            });
          };
        }
        const value: unknown = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }) as FileNavigatorManagerInstance & { open(command: string, label: string): string | undefined };
  };

  const printView = (manager: FileNavigatorManagerInstance, label: string) => (
    manager.printView(tabs.find((tab) => tab.label === label)!)
  );

  function installRemoteWorkspace() {
    const source = tabs.find((tab) => tab.label === 'other')!;
    source.remote = { host: 'devbox', address: 'devbox:/srv/project' };
    const channel = {
      attachNavigator: vi.fn(), detachNavigator: vi.fn(), send: vi.fn(),
    };
    const remote = {
      get: vi.fn(() => channel),
      readyOf: vi.fn(() => Promise.resolve('/remote/ws')),
      workspaceOf: vi.fn(() => '/remote/ws'),
      attach: vi.fn(() => true),
      release: vi.fn(),
    };
    (managers as { remote: typeof remote }).remote = remote;
    return { channel, remote, source };
  }

  it('opens a files tab rooted at the issuing tab cwd and watches the root', () => {
    const manager = run();
    manager.open('files', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab).toBeDefined();
    expect(tab!.files!.root).toBe(root);
    expect(watchMock).toHaveBeenCalledTimes(1);
  });

  it('opens files in a remote label over that label\'s existing workspace channel', () => {
    const { remote, source } = installRemoteWorkspace();
    const manager = run();
    manager.open('files in other', 'janus');
    const tab = tabs.find((candidate) => candidate.label.startsWith('navigator'))!;
    expect(tab.files).toMatchObject({ root: '/remote/ws', remote: source.remote });
    expect(remote.attach).toHaveBeenCalledWith(tab.label, 'other');
  });

  it('prints a local tree with the client selection and its sorted expanded paths', async () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'a.ts'), '');
    const manager = run();
    manager.open('files with size', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;
    manager.toggle(label, 'src');
    const subscription = messageBus.on('fileNavigator', 'collect', (event) => {
      resolveTreeSelections(event.id, [{ label, cursor: 'src/a.ts', anchor: 'src', selected: ['src/a.ts'] }]);
    });

    const line = await printView(manager, label);
    subscription.unsubscribe();

    expect(line).toBe('files with size expand src cursor src/a.ts anchor src select src/a.ts $root/');
  });

  it('prints only the requested navigator selection when tabs reorder during collection', async () => {
    const manager = run();
    manager.open('files', 'janus');
    manager.open('files in other', 'janus');
    const target = tabs.find((tab) => tab.files?.root === root)!;
    const other = tabs.find((tab) => tab.files?.root === otherRoot)!;
    const subscription = messageBus.on('fileNavigator', 'collect', (event) => {
      tabs = [...tabs].toReversed();
      resolveTreeSelections(event.id, [
        { label: target.label, cursor: 'target.ts', selected: ['target.ts'] },
        { label: other.label, cursor: 'other.ts', selected: ['other.ts'] },
      ]);
    });

    const line = await printView(manager, target.label);
    subscription.unsubscribe();

    expect(line).toBe('files cursor target.ts select target.ts $root/');
    expect(line).not.toContain('other.ts');
  });

  it('omits selection replies when the navigator reroots during collection', async () => {
    mkdirSync(path.join(root, 'sub'));
    const manager = run();
    manager.open('files', 'janus');
    const target = tabs.find((tab) => tab.files?.root === root)!;
    const subscription = messageBus.on('fileNavigator', 'collect', (event) => {
      manager.reroot(target.label, 'sub');
      resolveTreeSelections(event.id, [
        { label: target.label, cursor: 'old.ts', anchor: 'old.ts', selected: ['old.ts'] },
      ]);
    });

    const line = await printView(manager, target.label);
    subscription.unsubscribe();

    expect(line).toBe('files $root/sub');
    expect(line).not.toContain('old.ts');
  });

  it('omits selection replies when the navigator is retargeted during collection', async () => {
    const manager = run();
    manager.open('files', 'janus');
    const target = tabs.find((tab) => tab.files?.root === root)!;
    const subscription = messageBus.on('fileNavigator', 'collect', (event) => {
      manager.openOrRetarget('other');
      resolveTreeSelections(event.id, [
        { label: target.label, cursor: 'old.ts', anchor: 'old.ts', selected: ['old.ts'] },
      ]);
    });

    const line = await printView(manager, target.label);
    subscription.unsubscribe();

    expect(line).toContain(path.basename(otherRoot));
    expect(line).not.toContain('cursor');
    expect(line).not.toContain('anchor');
    expect(line).not.toContain('select');
  });

  it('omits a selection reply when its navigator closes during collection', async () => {
    const manager = run();
    manager.open('files', 'janus');
    const target = tabs.find((tab) => tab.files?.root === root)!;
    const subscription = messageBus.on('fileNavigator', 'collect', (event) => {
      resolveTreeSelections(event.id, [
        { label: target.label, cursor: 'src/a.ts', selected: ['src/a.ts'] },
      ]);
      manager.closeTab(target.label);
      tabs = tabs.filter((tab) => tab.label !== target.label);
    });

    const line = await printView(manager, target.label);
    subscription.unsubscribe();

    expect(line).toBe('files $root/');
  });

  it('prints a local tree without selection clauses when no client answers', async () => {
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;

    expect(await printView(manager, label)).toBe('files $root/');
  });

  it('prints remote trees without requesting their client selection', async () => {
    installRemoteWorkspace();
    const manager = run();
    manager.open('files in other', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;
    let requests = 0;
    const subscription = messageBus.on('fileNavigator', 'collect', () => { requests += 1; });

    const line = await printView(manager, label);
    subscription.unsubscribe();

    expect(line).toBe('files in other $root');
    expect(requests).toBe(0);
  });

  it('returns the wrong-tab-kind reply when printing', async () => {
    const manager = run();

    expect(await printView(manager, 'other')).toBe('files: "other" is not a file navigator');
  });

  it('ignores command view clauses on a remote tree', () => {
    installRemoteWorkspace();
    const manager = run();
    manager.open('files in other expand src select src/a.ts', 'janus');
    const tab = tabs.find((candidate) => candidate.label.startsWith('navigator'))!;

    expect(tab.files?.restore).toBeUndefined();
    expect(manager.expandedPaths(tab.label)).toEqual([]);
    expect(outputs).toEqual([]);
  });

  it('opens the metadata-row navigator remotely and keeps focus on its source tab', () => {
    const { remote, source } = installRemoteWorkspace();
    const manager = run();
    manager.openOrRetarget('other');
    const tab = tabs.find((candidate) => candidate.label.startsWith('navigator'))!;
    expect(tab.files).toMatchObject({ root: '/remote/ws', remote: source.remote });
    expect(tab.dock).toBe('left');
    expect(remote.attach).toHaveBeenCalledWith(tab.label, 'other');
    expect(tabs[activeTab].label).toBe('other');
  });

  it('resolves a relative path against cwd', () => {
    mkdirSync(path.join(root, 'sub'));
    const manager = run();
    manager.open('files sub', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.files!.root).toBe(path.join(root, 'sub'));
  });

  it('errors into the creator transcript when the target is not a directory', () => {
    writeFileSync(path.join(root, 'file.txt'), '');
    const manager = run();
    manager.open('files file.txt', 'janus');
    expect(outputs.at(-1)).toContain('not a directory');
    expect(tabs.some((t) => t.label.startsWith('navigator'))).toBe(false);
  });

  it('opens a waiting tab for a not-yet-existing path instead of erroring', () => {
    const manager = run();
    const missing = path.join(root, 'not-yet-there');
    manager.open('files not-yet-there', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab).toBeDefined();
    expect(tab!.files!.waitingFor).toBe(missing);
    expect(tab!.files!.rows).toEqual([]);
    expect(outputs).toEqual([]);
  });

  it('populates the tree and clears waitingFor once the directory is created', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      const missing = path.join(root, 'not-yet-there');
      manager.open('files not-yet-there', 'janus');
      mkdirSync(missing);
      writeFileSync(path.join(missing, 'new.txt'), '');
      vi.advanceTimersByTime(500);
      const tab = tabs.find((t) => t.label.startsWith('navigator'));
      expect(tab!.files!.waitingFor).toBeUndefined();
      expect(tab!.files!.rows.some((r) => r.path === 'new.txt')).toBe(true);
      expect(watchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops polling when the waiting tab is closed', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      const missing = path.join(root, 'not-yet-there');
      manager.open('files not-yet-there', 'janus');
      const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
      manager.closeTab(label);
      mkdirSync(missing);
      expect(() => vi.advanceTimersByTime(2000)).not.toThrow();
      expect(watchMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('focuses the existing tab instead of duplicating for the same root', () => {
    const manager = run();
    manager.open('files', 'janus');
    const countAfterFirst = tabs.length;
    manager.open('files', 'janus');
    expect(tabs.length).toBe(countAfterFirst);
  });

  it('toggle expands a directory (adds a watcher) and collapses it (closes the watcher)', () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'index.ts'), '');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.toggle(label, 'src');
    const tabAfterExpand = tabs.find((t) => t.label === label)!;
    expect(tabAfterExpand.files!.rows.some((r) => r.path === 'src/index.ts')).toBe(true);
    expect(watchMock).toHaveBeenCalledTimes(2);

    manager.toggle(label, 'src');
    const tabAfterCollapse = tabs.find((t) => t.label === label)!;
    expect(tabAfterCollapse.files!.rows.some((r) => r.path === 'src/index.ts')).toBe(false);
    expect(closeFns[1]).toHaveBeenCalledOnce();
  });

  it('ignores toggle paths that escape the navigator root', () => {
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.toggle(label, '../outside');
    expect(watchMock).toHaveBeenCalledTimes(1);
  });

  it('collapseAll leaves only the root watcher open', () => {
    mkdirSync(path.join(root, 'a'));
    mkdirSync(path.join(root, 'b'));
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.toggle(label, 'a');
    manager.toggle(label, 'b');
    expect(watchMock).toHaveBeenCalledTimes(3);
    manager.collapseAll(label);
    expect(closeFns[1]).toHaveBeenCalledOnce();
    expect(closeFns[2]).toHaveBeenCalledOnce();
    expect(closeFns[0]).not.toHaveBeenCalled();
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.map((r) => r.path)).toEqual(['..', 'a', 'b']);
  });

  it('search resolves the tab-root-relative file list for the Search-files pop-up', async () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'index.ts'), '');
    writeFileSync(path.join(root, 'README.md'), '');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    const paths = await manager.search(label);
    expect(paths.toSorted((a, b) => a.localeCompare(b))).toEqual(['README.md', 'src/index.ts']);
  });

  it('search resolves to an empty list for an unknown tab label', async () => {
    const manager = run();
    expect(await manager.search('missing')).toEqual([]);
  });

  it('reveal adds every ancestor of a nested path to expanded and rebuilds so the target row is visible', () => {
    mkdirSync(path.join(root, 'a', 'b'), { recursive: true });
    writeFileSync(path.join(root, 'a', 'b', 'c.txt'), '');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.reveal(label, 'a/b/c.txt');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.map((r) => r.path)).toEqual(expect.arrayContaining(['a', 'a/b', 'a/b/c.txt']));
    expect(watchMock).toHaveBeenCalledTimes(3);
  });

  it('reveal on a root-level path adds nothing to expanded and still rebuilds harmlessly', () => {
    writeFileSync(path.join(root, 'top.txt'), '');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.reveal(label, 'top.txt');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.map((r) => r.path)).toContain('top.txt');
    expect(watchMock).toHaveBeenCalledTimes(1);
  });

  it('reveal is a no-op for an unknown tab label', () => {
    const manager = run();
    expect(() => manager.reveal('missing', 'a/b.txt')).not.toThrow();
  });

  it('a watch event triggers exactly one rebuild after the debounce window', () => {
    vi.useFakeTimers();
    try {
      const manager = run();
      manager.open('files', 'janus');
      const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
      const onEvent = watchMock.mock.calls[0][1] as () => void;
      writeFileSync(path.join(root, 'new.txt'), '');
      onEvent();
      onEvent();
      onEvent();
      vi.advanceTimersByTime(150);
      const tab = tabs.find((t) => t.label === label)!;
      expect(tab.files!.rows.some((r) => r.path === 'new.txt')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('prunes a deleted expanded dir from expanded and closes its watcher', () => {
    vi.useFakeTimers();
    try {
      mkdirSync(path.join(root, 'gone'));
      const manager = run();
      manager.open('files', 'janus');
      const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
      manager.toggle(label, 'gone');
      rmSync(path.join(root, 'gone'), { recursive: true, force: true });
      const onEvent = watchMock.mock.calls[0][1] as () => void;
      onEvent();
      vi.advanceTimersByTime(150);
      expect(closeFns[1]).toHaveBeenCalledOnce();
      const tab = tabs.find((t) => t.label === label)!;
      expect(tab.files!.rows.some((r) => r.path === 'gone')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reroot walks up to the parent directory, swaps watchers, updates cwd, and rebuilds rows', () => {
    const setCwdCalls: [string, string][] = [];
    (managers as { tab: { setCwd: (label: string, cwd: string) => void } }).tab.setCwd = (label, cwd) => { setCwdCalls.push([label, cwd]); };
    mkdirSync(path.join(root, 'sub'));
    const manager = run();
    manager.open('files sub', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    expect(watchMock).toHaveBeenCalledTimes(1);

    manager.reroot(label);

    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.root).toBe(root);
    expect(tab.files!.rows.some((r) => r.path === 'sub')).toBe(true);
    expect(watchMock).toHaveBeenCalledTimes(2);
    expect(closeFns[0]).toHaveBeenCalledOnce();
    expect(setCwdCalls).toContainEqual([label, root]);
  });

  it('keeps the current root and notifies when the parent directory cannot be read', () => {
    const subdirectory = path.join(root, 'sub');
    mkdirSync(subdirectory);
    const manager = run();
    manager.open(`files ${subdirectory}`, 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;
    chmodSync(root, 0);

    try {
      manager.reroot(label);

      expect((managers as { notifications: NotificationQueue }).notifications.all).not.toHaveLength(0);
      expect(tabs.find((tab) => tab.label === label)!.files!.root).toBe(subdirectory);
    } finally {
      chmodSync(root, 0o700);
    }
  });

  it('reroot clears expanded directories and closes their watchers too', () => {
    mkdirSync(path.join(root, 'sub'));
    mkdirSync(path.join(root, 'sub', 'inner'));
    const manager = run();
    manager.open('files sub', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.toggle(label, 'inner');
    expect(watchMock).toHaveBeenCalledTimes(2);

    manager.reroot(label);

    expect(closeFns[0]).toHaveBeenCalledOnce();
    expect(closeFns[1]).toHaveBeenCalledOnce();
    expect(watchMock).toHaveBeenCalledTimes(3);
  });

  it('reroot is a no-op once already at the filesystem root', () => {
    const manager = run();
    manager.open('files /', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    watchMock.mockClear();

    manager.reroot(label);

    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.root).toBe('/');
    expect(watchMock).not.toHaveBeenCalled();
  });

  it('reroot on an unknown tab is a no-op', () => {
    const manager = run();
    expect(() => manager.reroot('ghost')).not.toThrow();
  });

  it('reroot with a relPath sets the target directory as the new root', () => {
    mkdirSync(path.join(root, 'sub'));
    mkdirSync(path.join(root, 'sub', 'inner'));
    const manager = run();
    manager.open('files sub', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    expect(watchMock).toHaveBeenCalledTimes(1);

    manager.reroot(label, 'inner');

    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.root).toBe(path.join(root, 'sub', 'inner'));
    expect(watchMock).toHaveBeenCalledTimes(2);
    expect(closeFns[0]).toHaveBeenCalledOnce();
  });

  it('ignores reroot paths that escape the navigator root', () => {
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.reroot(label, '../outside');
    expect(tabs.find((t) => t.label === label)!.files!.root).toBe(root);
  });

  it('files left docks a newly created tab into the left sidebar', () => {
    const manager = run();
    manager.open('files left', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.dock).toBe('left');
    expect(tab!.files!.root).toBe(root);
  });

  it('files right <path> resolves the path and docks right', () => {
    mkdirSync(path.join(root, 'sub'));
    const manager = run();
    manager.open('files right sub', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.dock).toBe('right');
    expect(tab!.files!.root).toBe(path.join(root, 'sub'));
  });

  it('a directory literally named left/right is reachable via a path form', () => {
    mkdirSync(path.join(root, 'left'));
    const manager = run();
    manager.open('files ./left', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.files!.root).toBe(path.join(root, 'left'));
    expect(tab!.dock).toBeUndefined();
  });

  it('files in <label> roots the tree at the referenced tab\'s cwd', () => {
    const manager = run();
    manager.open('files in other', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.files!.root).toBe(otherRoot);
    expect(tab!.dock).toBeUndefined();
  });

  it('files src in in resolves the tab whose label is in', () => {
    mkdirSync(path.join(otherRoot, 'src'));
    tabs.push({ ...tabs[0]!, label: 'in' });
    const manager = run();

    manager.open('files src in in', 'janus');

    const tab = tabs.find((candidate) => candidate.files?.root === path.join(otherRoot, 'src'));
    expect(tab?.files?.root).toBe(path.join(otherRoot, 'src'));
  });

  it('files in <label> on <side> roots at the referenced tab\'s cwd and docks', () => {
    const manager = run();
    manager.open('files in other on left', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.files!.root).toBe(otherRoot);
    expect(tab!.dock).toBe('left');
  });

  it('files on <side> in <label> supports the reversed clause order', () => {
    const manager = run();
    manager.open('files on right in other', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.files!.root).toBe(otherRoot);
    expect(tab!.dock).toBe('right');
  });

  it('files on <side> docks without changing the root', () => {
    const manager = run();
    manager.open('files on left', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.dock).toBe('left');
    expect(tab!.files!.root).toBe(root);
  });

  it('files in <unknown label> errors into the creator transcript and creates no tab', () => {
    const manager = run();
    manager.open('files in ghost', 'janus');
    expect(outputs.at(-1)).toContain('No tab named "ghost".');
    expect(tabs.some((t) => t.label.startsWith('navigator'))).toBe(false);
  });

  it('files in opens a directory literally named in', () => {
    mkdirSync(path.join(root, 'in'));
    const manager = run();

    manager.open('files in', 'janus');

    const tab = tabs.find((candidate) => candidate.label.startsWith('navigator'));
    expect(tab?.files?.root).toBe(path.join(root, 'in'));
  });

  it('a directory literally named in/on is reachable via a path form', () => {
    mkdirSync(path.join(root, 'in'));
    const manager = run();
    manager.open('files ./in', 'janus');
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.files!.root).toBe(path.join(root, 'in'));
    expect(tab!.dock).toBeUndefined();
  });

  it('re-docking an existing root moves it instead of duplicating', () => {
    const manager = run();
    manager.open('files', 'janus');
    const countAfterFirst = tabs.length;
    manager.open('files left', 'janus');
    expect(tabs.length).toBe(countAfterFirst);
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.dock).toBe('left');
  });

  it('bare files on an existing docked root undocks it (no duplicate, dock cleared)', () => {
    const manager = run();
    manager.open('files left', 'janus');
    const countAfterDock = tabs.length;
    manager.open('files', 'janus');
    expect(tabs.length).toBe(countAfterDock);
    const tab = tabs.find((t) => t.label.startsWith('navigator'));
    expect(tab!.dock).toBeUndefined();
  });

  it('move renames the file on disk and rebuilds the tree', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'dest');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.some((r) => r.path === 'notes.txt')).toBe(false);
    expect(readFileSync(path.join(root, 'dest', 'notes.txt'), 'utf8')).toBe('hi');
  });

  it('answers a conflict for a move onto an existing file, recording nothing and leaving both files', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'new');
    writeFileSync(path.join(root, 'dest', 'notes.txt'), 'old');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;

    expect(manager.move(label, 'notes.txt', 'dest')).toEqual({ conflictPaths: ['notes.txt'] });
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('new');
    expect(readFileSync(path.join(root, 'dest', 'notes.txt'), 'utf8')).toBe('old');
    expect(manager.undo(label)).toEqual({});
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('new');
  });

  it('replaces an existing file when the move carries overwrite, recording the move for undo', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'new');
    writeFileSync(path.join(root, 'dest', 'notes.txt'), 'old');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;

    expect(manager.move(label, 'notes.txt', 'dest', true)).toEqual({ total: 1, failedPaths: [] });
    expect(existsSync(path.join(root, 'notes.txt'))).toBe(false);
    expect(readFileSync(path.join(root, 'dest', 'notes.txt'), 'utf8')).toBe('new');
    manager.undo(label);
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('new');
  });

  it('rejects moving an item onto itself', () => {
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'notes.txt');
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('hi');
  });

  it('rejects moving a directory into its own descendant', () => {
    mkdirSync(path.join(root, 'src'));
    mkdirSync(path.join(root, 'src', 'nested'));
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'src', 'src/nested');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.some((r) => r.path === 'src')).toBe(true);
  });

  it('delete removes a file from disk and rebuilds the tree', () => {
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.delete(label, 'notes.txt');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.some((r) => r.path === 'notes.txt')).toBe(false);
    expect(existsSync(path.join(root, 'notes.txt'))).toBe(false);
  });

  it('delete removes a directory recursively', () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'index.ts'), '');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.delete(label, 'src');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.some((r) => r.path === 'src')).toBe(false);
    expect(existsSync(path.join(root, 'src'))).toBe(false);
  });

  it('rename renames a file on disk, rebuilds, and syncs an open editor tab', () => {
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.rename(label, 'notes.txt', 'renamed.txt');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.some((r) => r.path === 'renamed.txt')).toBe(true);
    expect(tab.files!.rows.some((r) => r.path === 'notes.txt')).toBe(false);
    expect(readFileSync(path.join(root, 'renamed.txt'), 'utf8')).toBe('hi');
    expect(retargetEditorTabMock).toHaveBeenCalledWith(path.join(root, 'notes.txt'), path.join(root, 'renamed.txt'));
  });

  it('rename renames a directory', () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'index.ts'), '');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.rename(label, 'src', 'lib');
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.some((r) => r.path === 'lib')).toBe(true);
    expect(existsSync(path.join(root, 'src'))).toBe(false);
  });

  it('retargets editors under directories renamed, moved, and cut-pasted locally', () => {
    mkdirSync(path.join(root, 'src'));
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'src', 'index.ts'), 'code');
    const editor = {
      ...tabs[0]!, label: 'editor',
      editor: { name: 'index.ts', path: path.join(root, 'src', 'index.ts'), size: '4 B', url: '/open/1' },
    };
    tabs.push(editor);
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;

    manager.rename(label, 'src', 'renamed');
    expect(retargetEditorTabMock).toHaveBeenLastCalledWith(path.join(root, 'src'), path.join(root, 'renamed'));

    manager.move(label, 'renamed', 'dest');
    expect(retargetEditorTabMock).toHaveBeenLastCalledWith(path.join(root, 'renamed'), path.join(root, 'dest', 'renamed'));

    mkdirSync(path.join(root, 'bulk'));
    writeFileSync(path.join(root, 'bulk', 'next.ts'), 'code');
    (editor.editor as NonNullable<Tab['editor']>).path = path.join(root, 'bulk', 'next.ts');
    manager.moveMany(label, ['bulk'], 'dest');
    expect(retargetEditorTabMock).toHaveBeenLastCalledWith(path.join(root, 'bulk'), path.join(root, 'dest', 'bulk'));

    const movedFile = path.join(root, 'dest', 'renamed', 'index.ts');
    manager.paste(label, [movedFile], '', 'cut');
    expect(retargetEditorTabMock).toHaveBeenLastCalledWith(movedFile, path.join(root, 'index.ts'));

    manager.undo(label);
    expect(retargetEditorTabMock).toHaveBeenLastCalledWith(path.join(root, 'index.ts'), movedFile);
    manager.redo(label);
    expect(retargetEditorTabMock).toHaveBeenLastCalledWith(movedFile, path.join(root, 'index.ts'));
  });

  describe('a shell transcript that is still being written', () => {
    const LIVE = 'A running shell is still writing this transcript; rename or move it after the shell exits';

    function openOnLiveTranscript() {
      mkdirSync(path.join(root, 'dest'));
      writeFileSync(path.join(root, 'session.txt'), 'rows');
      writingTranscripts.add(path.join(root, 'session.txt'));
      const manager = run();
      manager.open('files', 'janus');
      const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
      return { manager, label };
    }

    it('refuses a move and leaves the file in place', () => {
      const { manager, label } = openOnLiveTranscript();

      expect(manager.move(label, 'session.txt', 'dest')).toEqual({
        total: 1, failedPaths: ['session.txt'], failureReasons: { 'session.txt': LIVE },
      });
      expect(readFileSync(path.join(root, 'session.txt'), 'utf8')).toBe('rows');
      expect(existsSync(path.join(root, 'dest', 'session.txt'))).toBe(false);
      expect(manager.undo(label)).toEqual({});
    });

    it('refuses a rename, leaves the file in place, and retargets no editor', () => {
      const { manager, label } = openOnLiveTranscript();

      expect(manager.rename(label, 'session.txt', 'renamed.txt')).toEqual({
        total: 1, failedPaths: ['session.txt'], failureReasons: { 'session.txt': LIVE },
      });
      expect(readFileSync(path.join(root, 'session.txt'), 'utf8')).toBe('rows');
      expect(existsSync(path.join(root, 'renamed.txt'))).toBe(false);
      expect(retargetEditorTabMock).not.toHaveBeenCalled();
    });

    it('refuses bulk move and cut-paste before moving any selected item', () => {
      const { manager, label } = openOnLiveTranscript();
      writeFileSync(path.join(root, 'ordinary.txt'), 'safe');

      expect(manager.moveMany(label, ['ordinary.txt', 'session.txt'], 'dest')).toMatchObject({
        failedPaths: ['session.txt'], failureReasons: { 'session.txt': LIVE },
      });
      expect(existsSync(path.join(root, 'ordinary.txt'))).toBe(true);
      expect(existsSync(path.join(root, 'dest', 'ordinary.txt'))).toBe(false);

      expect(manager.paste(label, [path.join(root, 'session.txt')], 'dest', 'cut')).toMatchObject({
        failedPaths: ['session.txt'], failureReasons: { 'session.txt': LIVE },
      });
      expect(existsSync(path.join(root, 'session.txt'))).toBe(true);
      expect(existsSync(path.join(root, 'dest', 'session.txt'))).toBe(false);
    });

    it('moves and renames the same file once its writer has let it go', () => {
      const { manager, label } = openOnLiveTranscript();
      writingTranscripts.clear();

      expect(manager.rename(label, 'session.txt', 'renamed.txt')).toEqual({ total: 1, failedPaths: [] });
      expect(manager.move(label, 'renamed.txt', 'dest')).toEqual({ total: 1, failedPaths: [] });
      expect(readFileSync(path.join(root, 'dest', 'renamed.txt'), 'utf8')).toBe('rows');
    });
  });

  it('rename is a silent no-op when the source is missing', () => {
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.rename(label, 'missing.txt', 'renamed.txt');
    expect(retargetEditorTabMock).not.toHaveBeenCalled();
    expect(existsSync(path.join(root, 'renamed.txt'))).toBe(false);
  });

  it('rename is a no-op when newName contains a path separator', () => {
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.rename(label, 'notes.txt', 'dest/renamed.txt');
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('hi');
    expect(retargetEditorTabMock).not.toHaveBeenCalled();
  });

  it('delete on an unknown tab is a no-op', () => {
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.delete('nonexistent', 'notes.txt');
    expect(existsSync(path.join(root, 'notes.txt'))).toBe(true);
  });

  it('a failed delete leaves the tree unchanged', () => {
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    expect(() => manager.delete(label, 'does-not-exist.txt')).not.toThrow();
    const tab = tabs.find((t) => t.label === label)!;
    expect(tab.files!.rows.some((r) => r.path === 'does-not-exist.txt')).toBe(false);
  });

  it('undo reverses the most recent move', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'dest');

    const result = manager.undo(label);

    expect(result).toEqual({});
    expect(existsSync(path.join(root, 'notes.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'dest', 'notes.txt'))).toBe(false);
  });

  it('undo reverses multiple moves in stack order', () => {
    mkdirSync(path.join(root, 'a'));
    mkdirSync(path.join(root, 'b'));
    writeFileSync(path.join(root, 'x.txt'), 'x');
    writeFileSync(path.join(root, 'y.txt'), 'y');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'x.txt', 'a');
    manager.move(label, 'y.txt', 'b');

    manager.undo(label);
    expect(existsSync(path.join(root, 'b', 'y.txt'))).toBe(false);
    expect(existsSync(path.join(root, 'y.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'a', 'x.txt'))).toBe(true);

    manager.undo(label);
    expect(existsSync(path.join(root, 'a', 'x.txt'))).toBe(false);
    expect(existsSync(path.join(root, 'x.txt'))).toBe(true);
  });

  it('redo re-applies an undone move', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'dest');
    manager.undo(label);

    const result = manager.redo(label);

    expect(result).toEqual({});
    expect(existsSync(path.join(root, 'dest', 'notes.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'notes.txt'))).toBe(false);
  });

  it('a fresh move after an undo clears the redo stack', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    writeFileSync(path.join(root, 'other.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'dest');
    manager.undo(label);
    manager.move(label, 'other.txt', 'dest');

    const result = manager.redo(label);

    expect(result).toEqual({});
    expect(existsSync(path.join(root, 'dest', 'notes.txt'))).toBe(false);
  });

  it('undo on an empty stack is a silent no-op', () => {
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    expect(manager.undo(label)).toEqual({});
  });

  it('redo on an empty stack is a silent no-op', () => {
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    expect(manager.redo(label)).toEqual({});
  });

  it('undo reports a conflict without mutating either stack when the destination is occupied', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'moved');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'dest');
    writeFileSync(path.join(root, 'notes.txt'), 'new file at original location');

    const result = manager.undo(label);

    expect(result).toEqual({ conflict: { fromRelPath: 'dest/notes.txt', toRelPath: '' } });
    expect(existsSync(path.join(root, 'dest', 'notes.txt'))).toBe(true);
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('new file at original location');
  });

  it('a follow-up overwrite call consumes the pending undo entry', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'moved');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'dest');
    writeFileSync(path.join(root, 'notes.txt'), 'stale');
    manager.undo(label);

    const result = manager.undo(label, true);

    expect(result).toEqual({});
    expect(readFileSync(path.join(root, 'notes.txt'), 'utf8')).toBe('moved');
  });

  it('redo reports a conflict without mutating either stack when the destination is occupied', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'notes.txt', 'dest');
    manager.undo(label);
    writeFileSync(path.join(root, 'dest', 'notes.txt'), 'blocked');

    const result = manager.redo(label);

    expect(result).toEqual({ conflict: { fromRelPath: 'notes.txt', toRelPath: 'dest' } });
    expect(readFileSync(path.join(root, 'dest', 'notes.txt'), 'utf8')).toBe('blocked');
    expect(existsSync(path.join(root, 'notes.txt'))).toBe(true);
  });

  it('moves a batch as one undo and redo history step', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    writeFileSync(path.join(root, 'b.txt'), 'b');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;

    expect(manager.moveMany(label, ['a.txt', 'b.txt'], 'dest')).toEqual({
      total: 2,
      failedPaths: [],
    });
    expect(manager.undo(label)).toEqual({ total: 2, failedPaths: [] });
    expect(existsSync(path.join(root, 'a.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'b.txt'))).toBe(true);
    expect(manager.redo(label)).toEqual({ total: 2, failedPaths: [] });
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'dest', 'b.txt'))).toBe(true);
  });

  it('keeps a vanished source reason through grouped undo bookkeeping', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    writeFileSync(path.join(root, 'b.txt'), 'b');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;
    manager.moveMany(label, ['a.txt', 'b.txt'], 'dest');
    rmSync(path.join(root, 'dest', 'b.txt'));

    const result = manager.undo(label);

    expect(result).toMatchObject({ total: 2, failedPaths: ['dest/b.txt'] });
    expect(result.failureReasons?.['dest/b.txt']).toContain('no longer exists');
    expect(existsSync(path.join(root, 'a.txt'))).toBe(true);
  });

  it('preflights all grouped undo conflicts before moving anything', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    writeFileSync(path.join(root, 'b.txt'), 'b');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;
    manager.moveMany(label, ['a.txt', 'b.txt'], 'dest');
    writeFileSync(path.join(root, 'a.txt'), 'blocked a');
    writeFileSync(path.join(root, 'b.txt'), 'blocked b');

    expect(manager.undo(label)).toEqual({
      total: 2,
      failedPaths: [],
      conflicts: [
        { fromRelPath: 'dest/b.txt', toRelPath: '' },
        { fromRelPath: 'dest/a.txt', toRelPath: '' },
      ],
    });
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'dest', 'b.txt'))).toBe(true);
  });

  it('skips grouped undo conflicts and moves the remaining entries', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    writeFileSync(path.join(root, 'b.txt'), 'b');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;
    manager.moveMany(label, ['a.txt', 'b.txt'], 'dest');
    writeFileSync(path.join(root, 'a.txt'), 'blocked');

    expect(manager.undo(label, false, true)).toEqual({ total: 2, failedPaths: [] });
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'b.txt'))).toBe(true);
  });

  it('paste (copy) creates the item and undo removes what it created', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;

    expect(manager.paste(label, [path.join(root, 'a.txt')], 'dest', 'copy')).toEqual({ total: 1, failedPaths: [] });
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'a.txt'))).toBe(true);

    expect(manager.undo(label)).toEqual({ total: 1, failedPaths: [] });
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(false);
    expect(existsSync(path.join(root, 'a.txt'))).toBe(true);
  });

  it('keeps a vanished copy destination reason through undo bookkeeping', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    writeFileSync(path.join(root, 'b.txt'), 'b');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((tab) => tab.label.startsWith('navigator'))!.label;
    manager.paste(label, [path.join(root, 'a.txt'), path.join(root, 'b.txt')], 'dest', 'copy');
    const missing = path.join(root, 'dest', 'b.txt');
    rmSync(missing);

    const result = manager.undo(label);

    expect(result).toMatchObject({ total: 2, failedPaths: [missing] });
    expect(result.failureReasons?.[missing]).toContain('no longer exists');
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(false);
  });

  it('paste (cut) moves the item and undo restores it, including across two different roots', () => {
    mkdirSync(path.join(otherRoot, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    const manager = run();
    manager.open('files', 'janus');
    manager.open('files', 'other');
    const label = tabs.find((t) => t.files?.root === otherRoot)!.label;

    expect(manager.paste(label, [path.join(root, 'a.txt')], 'dest', 'cut')).toEqual({ total: 1, failedPaths: [] });
    expect(existsSync(path.join(root, 'a.txt'))).toBe(false);
    expect(existsSync(path.join(otherRoot, 'dest', 'a.txt'))).toBe(true);

    expect(manager.undo(label)).toEqual({ total: 1, failedPaths: [] });
    expect(existsSync(path.join(otherRoot, 'dest', 'a.txt'))).toBe(false);
    expect(existsSync(path.join(root, 'a.txt'))).toBe(true);
  });

  it('redo re-applies a paste (copy) after undo', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.paste(label, [path.join(root, 'a.txt')], 'dest', 'copy');
    manager.undo(label);

    expect(manager.redo(label)).toEqual({ total: 1, failedPaths: [] });
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(true);
  });

  it('a plain move step still undoes exactly as before, alongside a paste step', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'a.txt'), 'a');
    writeFileSync(path.join(root, 'b.txt'), 'b');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.move(label, 'a.txt', 'dest');
    manager.paste(label, [path.join(root, 'b.txt')], 'dest', 'copy');

    expect(manager.undo(label)).toEqual({ total: 1, failedPaths: [] });
    expect(existsSync(path.join(root, 'dest', 'b.txt'))).toBe(false);
    expect(manager.undo(label)).toEqual({});
    expect(existsSync(path.join(root, 'a.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'dest', 'a.txt'))).toBe(false);
  });

  it('closeTab closes every watcher for that tab', () => {
    mkdirSync(path.join(root, 'src'));
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.toggle(label, 'src');
    manager.closeTab(label);
    expect(closeFns[0]).toHaveBeenCalledOnce();
    expect(closeFns[1]).toHaveBeenCalledOnce();
  });

  it('a tree reopened under a closed tree\'s label starts with no watchers or undo entries of its own', () => {
    mkdirSync(path.join(root, 'sub'));
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    const manager = run();
    manager.open('files', 'janus');
    const label = tabs.find((t) => t.label.startsWith('navigator'))!.label;
    manager.toggle(label, 'sub');
    manager.move(label, 'notes.txt', 'sub');
    expect(tabs.find((t) => t.label === label)!.runtime!.filesState!.undoStack).toHaveLength(1);

    manager.closeTab(label);
    expect(closeFns[0]).toHaveBeenCalledOnce();
    expect(closeFns[1]).toHaveBeenCalledOnce();
    expect(tabs.find((t) => t.label === label)!.runtime?.filesState).toBeUndefined();

    // The tab record goes away with the close, as the tab manager removes it, and the next tree
    // opened takes the same label again.
    tabs = tabs.filter((t) => t.label !== label);
    manager.open('files', 'janus');
    const reopened = tabs.find((t) => t.files)!;
    expect(reopened.label).toBe(label);
    const fresh = reopened.runtime!.filesState!;
    expect(fresh.expanded.size).toBe(0);
    expect(fresh.watchers.has('sub')).toBe(false);
    expect(fresh.undoStack).toEqual([]);
    expect(fresh.redoStack).toEqual([]);

    expect(manager.undo(reopened.label)).toEqual({});
    expect(existsSync(path.join(root, 'sub', 'notes.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'notes.txt'))).toBe(false);
  });

  it('openOrRetarget opens a fresh, left-docked tree at the tab cwd but leaves the originating tab focused', () => {
    const manager = run();
    activeTab = 1; // simulate clicking the button from "other", not the first tab
    manager.openOrRetarget('other');
    const nav = tabs.find((t) => t.files);
    expect(nav).toBeDefined();
    expect(nav!.files!.root).toBe(otherRoot);
    expect(nav!.dock).toBe('left');
    expect(tabs[activeTab].label).toBe('other');
  });

  it('openOrRetarget retargets the existing navigator in place, preserving dock and tab position', () => {
    const manager = run();
    manager.openOrRetarget('janus');
    const nav = tabs.find((t) => t.files)!;
    const label = nav.label;
    const indexBefore = tabs.indexOf(nav);
    const lengthBefore = tabs.length;

    manager.openOrRetarget('other');

    const after = tabs.find((t) => t.label === label)!;
    expect(after.files!.root).toBe(otherRoot);
    expect(tabs.length).toBe(lengthBefore);
    expect(tabs.indexOf(after)).toBe(indexBefore);
    expect(after.dock).toBe('left');
  });

  it('openOrRetarget leaves the originating tab focused when retargeting an existing navigator', () => {
    const manager = run();
    manager.openOrRetarget('janus');
    activeTab = 1; // simulate the button now being clicked from "other"
    manager.openOrRetarget('other');
    expect(tabs[activeTab].label).toBe('other');
  });

  it('openOrRetarget clears the retargeted tab\'s expanded set, watchers, and undo/redo stacks', () => {
    mkdirSync(path.join(root, 'sub'));
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), 'hi');
    writeFileSync(path.join(root, 'other.txt'), 'hi');
    const manager = run();
    manager.openOrRetarget('janus');
    const label = tabs.find((t) => t.files)!.label;
    manager.toggle(label, 'sub');
    manager.move(label, 'notes.txt', 'dest');
    manager.move(label, 'other.txt', 'dest');
    manager.undo(label);

    const before = tabs.find((t) => t.label === label)!.runtime!.filesState!;
    expect(before.expanded.size).toBe(1);
    expect(before.undoStack).toHaveLength(1);
    expect(before.redoStack).toHaveLength(1);

    manager.openOrRetarget('other');

    const after = tabs.find((t) => t.label === label)!.runtime!.filesState!;
    expect(after.expanded.size).toBe(0);
    expect(after.undoStack).toHaveLength(0);
    expect(after.redoStack).toHaveLength(0);
    expect(closeFns[0]).toHaveBeenCalledOnce();
    expect(closeFns[1]).toHaveBeenCalledOnce();
  });

  it('openOrRetarget opening a fresh tree also refreshes its branch and github url', async () => {
    currentBranchMock.mockResolvedValue('main');
    remoteUrlMock.mockResolvedValue('git@github.com:owner/repo.git');
    const manager = run();
    manager.openOrRetarget('other');
    const label = tabs.find((t) => t.files)!.label;
    await vi.waitFor(() => {
      expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBe('https://github.com/owner/repo/commits/main/');
    });
  });

  it('openOrRetarget retargeting an existing navigator also refreshes its branch and github url', async () => {
    currentBranchMock.mockResolvedValue('main');
    remoteUrlMock.mockResolvedValue('git@github.com:owner/repo.git');
    const manager = run();
    manager.openOrRetarget('janus');
    const label = tabs.find((t) => t.files)!.label;
    await vi.waitFor(() => expect(remoteUrlMock).toHaveBeenCalledTimes(1));
    currentBranchMock.mockResolvedValue('feature');

    manager.openOrRetarget('other');

    await vi.waitFor(() => {
      expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBe('https://github.com/owner/repo/commits/feature/');
    });
  });

  describe('git pull', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;
    const navTab = () => tabs.find((t) => t.label.startsWith('navigator'))!;
    const openNotificationsTab = () => {
      tabs = [...tabs, {
        label: 'notifications', dotColor: '#fff', number: 1, group: 1, groupColor: '#fff',
        log: [], cmdHistory: [], cmdHistoryIdx: -1, scrollOffset: 0, view: 'notifications',
      } as Tab];
    };

    it('re-reads cached rows from disk and refreshes git metadata', async () => {
      const manager = run();
      manager.open('files', 'janus');
      writeFileSync(path.join(root, 'pulled.txt'), 'new');
      currentBranchMock.mockResolvedValue('main');
      remoteUrlMock.mockResolvedValue('git@github.com:owner/repo.git');

      manager.pull(navLabel());

      await vi.waitFor(() => {
        expect(navTab().files!.rows.some((row) => row.path === 'pulled.txt')).toBe(true);
      });
      await vi.waitFor(() => {
        expect(navTab().files!.githubUrl).toBe('https://github.com/owner/repo/commits/main/');
      });
      expect(pullRootMock).toHaveBeenCalledWith(root);
    });

    it('reports a successful pull as one notifications-feed line carrying git\'s summary', async () => {
      openNotificationsTab();
      pullRootMock.mockResolvedValue('3 files changed, 12 insertions(+), 4 deletions(-)');
      const manager = run();
      manager.open('files', 'janus');

      manager.pull(navLabel());

      await vi.waitFor(() => {
        expect(outputs).toContain('Pulled from origin: 3 files changed, 12 insertions(+), 4 deletions(-)');
      });
      expect(outputs).toHaveLength(1);
    });

    it('reports a pull that brought nothing without a summary suffix', async () => {
      openNotificationsTab();
      const manager = run();
      manager.open('files', 'janus');

      manager.pull(navLabel());

      await vi.waitFor(() => expect(outputs).toContain('Pulled from origin'));
      expect(outputs).toHaveLength(1);
    });

    it('reports a failed pull as one notifications-feed line and rebuilds nothing', async () => {
      openNotificationsTab();
      pullRootMock.mockRejectedValue(new Error('git pull failed'));
      const manager = run();
      manager.open('files', 'janus');
      writeFileSync(path.join(root, 'failed-pull.txt'), 'new');

      manager.pull(navLabel());
      await vi.waitFor(() => expect(outputs).toContain('Could not pull: git pull failed'));

      expect(outputs).toHaveLength(1);
      expect(pullRootMock).toHaveBeenCalledWith(root);
      expect(navTab().files!.rows.some((row) => row.path === 'failed-pull.txt')).toBe(false);
    });

    it('reports a multi-line pull failure by its first line, linking the full output', async () => {
      openNotificationsTab();
      const error = new Error('Command failed: git pull\nfatal: Could not read from remote repository.\n');
      pullRootMock.mockRejectedValue(error);
      writeGitFailureOutputMock.mockReturnValue('/project/.janissary/git-errors/pull.log');
      const manager = run();
      manager.open('files', 'janus');

      manager.pull(navLabel());
      await vi.waitFor(() => expect(outputs).toEqual(['Could not pull: Command failed: git pull']));

      expect(entries[0].openFiles).toEqual(['/project/.janissary/git-errors/pull.log']);
      expect(writeGitFailureOutputMock).toHaveBeenCalledWith(navLabel(), expect.any(Number), error);
    });

    it('ignores a second pull while one is still in flight', async () => {
      openNotificationsTab();
      const { promise, resolve } = Promise.withResolvers<string>();
      pullRootMock.mockReturnValue(promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      manager.pull(label);
      manager.pull(label);
      expect(pullRootMock).toHaveBeenCalledTimes(1);

      resolve('Already up to date.');
      await vi.waitFor(() => expect(navTab().files!.pull).toBe('pulled'));
      expect(outputs).toEqual(['Pulled from origin: Already up to date.']);
      manager.pull(label);
      expect(pullRootMock).toHaveBeenCalledTimes(2);
    });

    it('ignores a pull while a commit is still in flight, and reports nothing for it', async () => {
      openNotificationsTab();
      const { promise } = Promise.withResolvers<CommitResultShape>();
      commitRootMock.mockReturnValue(promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      manager.commit(label, 'commit: notes.md', []);
      manager.pull(label);

      expect(pullRootMock).not.toHaveBeenCalled();
      expect(outputs).toEqual([]);
    });

    it('signals working, then success, then returns the button to rest', async () => {
      vi.useFakeTimers();
      try {
        pullRootMock.mockResolvedValue('Already up to date.');
        const manager = run();
        manager.open('files', 'janus');

        manager.pull(navLabel());
        expect(navTab().files!.pull).toBe('pulling');

        await vi.advanceTimersByTimeAsync(0);
        expect(navTab().files!.pull).toBe('pulled');

        await vi.advanceTimersByTimeAsync(3000);
        expect(navTab().files!.pull).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('signals failure the same way and returns to rest', async () => {
      vi.useFakeTimers();
      try {
        pullRootMock.mockRejectedValue(new Error('git pull failed'));
        const manager = run();
        manager.open('files', 'janus');

        manager.pull(navLabel());
        expect(navTab().files!.pull).toBe('pulling');

        await vi.advanceTimersByTimeAsync(0);
        expect(navTab().files!.pull).toBe('error');

        await vi.advanceTimersByTimeAsync(3000);
        expect(navTab().files!.pull).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('drops the flash timer when the tab closes before it fires', async () => {
      vi.useFakeTimers();
      try {
        pullRootMock.mockResolvedValue('Already up to date.');
        const manager = run();
        manager.open('files', 'janus');
        const label = navLabel();

        manager.pull(label);
        await vi.advanceTimersByTimeAsync(0);
        manager.closeTab(label);

        expect(() => vi.advanceTimersByTime(3000)).not.toThrow();
      } finally {
        vi.useRealTimers();
      }
    });

    it('is a no-op for an unknown tab label', () => {
      const manager = run();
      manager.pull('missing');
      expect(pullRootMock).not.toHaveBeenCalled();
    });
  });

  describe('git commit', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;
    const navTab = () => tabs.find((t) => t.label.startsWith('navigator'))!;
    const openNotificationsTab = () => {
      tabs = [...tabs, {
        label: 'notifications', dotColor: '#fff', number: 1, group: 1, groupColor: '#fff',
        log: [], cmdHistory: [], cmdHistoryIdx: -1, scrollOffset: 0, view: 'notifications',
      } as Tab];
    };

    it('marks the payload in flight immediately and resolves the named paths against the root', () => {
      writeFileSync(path.join(root, 'notes.md'), 'edited');
      const manager = run();
      manager.open('files', 'janus');

      manager.commit(navLabel(), 'commit: notes.md', ['notes.md']);

      expect(navTab().files!.commit).toBe('committing');
      expect(commitRootMock).toHaveBeenCalledWith(root, 'commit: notes.md', [path.join(root, 'notes.md')]);
    });

    it('stages nothing of its own for the whole-tree form', () => {
      const manager = run();
      manager.open('files', 'janus');

      manager.commit(navLabel(), 'commit: 2 files', []);

      expect(commitRootMock).toHaveBeenCalledWith(root, 'commit: 2 files', []);
    });

    it('reports a landed commit as one line carrying git\'s summary and refreshes git metadata', async () => {
      openNotificationsTab();
      commitRootMock.mockResolvedValue({ committed: true, summary: '1 file changed, 2 insertions(+)' });
      currentBranchMock.mockResolvedValue('main');
      remoteUrlMock.mockResolvedValue('git@github.com:owner/repo.git');
      const manager = run();
      manager.open('files', 'janus');

      manager.commit(navLabel(), 'commit: notes.md', []);

      await vi.waitFor(() => {
        expect(outputs).toContain('Committed to origin: 1 file changed, 2 insertions(+)');
      });
      expect(outputs).toHaveLength(1);
      await vi.waitFor(() => {
        expect(navTab().files!.githubUrl).toBe('https://github.com/owner/repo/commits/main/');
      });
    });

    it('reports a commit git said nothing about without a summary suffix', async () => {
      openNotificationsTab();
      const manager = run();
      manager.open('files', 'janus');

      manager.commit(navLabel(), 'commit: notes.md', []);

      await vi.waitFor(() => expect(outputs).toContain('Committed to origin'));
      expect(outputs).toHaveLength(1);
    });

    it('reports a failed commit as one line and leaves the tree as it was', async () => {
      openNotificationsTab();
      commitRootMock.mockRejectedValue(new Error('no upstream branch'));
      const manager = run();
      manager.open('files', 'janus');
      writeFileSync(path.join(root, 'failed-commit.txt'), 'new');

      manager.commit(navLabel(), 'commit: notes.md', []);
      await vi.waitFor(() => expect(outputs).toContain('Could not commit: no upstream branch'));

      expect(outputs).toHaveLength(1);
      expect(navTab().files!.rows.some((row) => row.path === 'failed-commit.txt')).toBe(false);
    });

    it('reports a multi-line push failure by its first line, linking the full output', async () => {
      openNotificationsTab();
      const error = new Error('Command failed: git push origin HEAD\nerror: failed to push some refs\n1:35PM INF no leaks found\n');
      commitRootMock.mockRejectedValue(error);
      writeGitFailureOutputMock.mockReturnValue('/project/.janissary/git-errors/commit.log');
      const manager = run();
      manager.open('files', 'janus');

      manager.commit(navLabel(), 'commit: notes.md', []);
      await vi.waitFor(() => expect(outputs).toEqual(['Could not commit: Command failed: git push origin HEAD']));

      expect(entries[0].openFiles).toEqual(['/project/.janissary/git-errors/commit.log']);
      expect(writeGitFailureOutputMock).toHaveBeenCalledWith(navLabel(), expect.any(Number), error);
    });

    it('reports a nothing-to-commit result without leaving the button showing failure', async () => {
      vi.useFakeTimers();
      try {
        openNotificationsTab();
        commitRootMock.mockResolvedValue({ committed: false });
        const manager = run();
        manager.open('files', 'janus');

        manager.commit(navLabel(), 'commit: 0 files', []);
        await vi.advanceTimersByTimeAsync(0);

        expect(outputs).toEqual(['Nothing to commit']);
        expect(navTab().files!.commit).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('commits nothing at all when any named path escapes the tree root, and reports', async () => {
      openNotificationsTab();
      const manager = run();
      manager.open('files', 'janus');

      manager.commit(navLabel(), 'commit: 2 files', ['notes.md', '../outside.md']);

      await vi.waitFor(() => expect(outputs).toHaveLength(1));
      expect(outputs[0]).toContain('Could not commit:');
      expect(commitRootMock).not.toHaveBeenCalled();
    });

    it('ignores a second commit while one is still in flight, and reports nothing for it', async () => {
      openNotificationsTab();
      const { promise, resolve } = Promise.withResolvers<CommitResultShape>();
      commitRootMock.mockReturnValue(promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      manager.commit(label, 'commit: a', []);
      manager.commit(label, 'commit: b', []);
      expect(commitRootMock).toHaveBeenCalledTimes(1);

      resolve({ committed: true, summary: 'main abc1234' });
      await vi.waitFor(() => expect(navTab().files!.commit).toBe('committed'));
      expect(outputs).toEqual(['Committed to origin: main abc1234']);
      manager.commit(label, 'commit: c', []);
      expect(commitRootMock).toHaveBeenCalledTimes(2);
    });

    it('ignores a commit while a pull is still in flight, and reports nothing for it', async () => {
      openNotificationsTab();
      const { promise } = Promise.withResolvers<string>();
      pullRootMock.mockReturnValue(promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      manager.pull(label);
      manager.commit(label, 'commit: notes.md', []);

      expect(commitRootMock).not.toHaveBeenCalled();
      expect(outputs).toEqual([]);
    });

    it('signals working, then success, then returns the button to rest', async () => {
      vi.useFakeTimers();
      try {
        commitRootMock.mockResolvedValue({ committed: true, summary: 'main abc1234' });
        const manager = run();
        manager.open('files', 'janus');

        manager.commit(navLabel(), 'commit: notes.md', []);
        expect(navTab().files!.commit).toBe('committing');

        await vi.advanceTimersByTimeAsync(0);
        expect(navTab().files!.commit).toBe('committed');

        await vi.advanceTimersByTimeAsync(3000);
        expect(navTab().files!.commit).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('signals failure the same way and returns to rest', async () => {
      vi.useFakeTimers();
      try {
        commitRootMock.mockRejectedValue(new Error('no upstream branch'));
        const manager = run();
        manager.open('files', 'janus');

        manager.commit(navLabel(), 'commit: notes.md', []);
        expect(navTab().files!.commit).toBe('committing');

        await vi.advanceTimersByTimeAsync(0);
        expect(navTab().files!.commit).toBe('error');

        await vi.advanceTimersByTimeAsync(3000);
        expect(navTab().files!.commit).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('drops the flash timer when the tab closes before it fires', async () => {
      vi.useFakeTimers();
      try {
        const manager = run();
        manager.open('files', 'janus');
        const label = navLabel();

        manager.commit(label, 'commit: notes.md', []);
        await vi.advanceTimersByTimeAsync(0);
        manager.closeTab(label);

        expect(() => vi.advanceTimersByTime(3000)).not.toThrow();
      } finally {
        vi.useRealTimers();
      }
    });

    it('reports the outcome even when the tab closed mid-commit', async () => {
      openNotificationsTab();
      const { promise, resolve } = Promise.withResolvers<CommitResultShape>();
      commitRootMock.mockReturnValue(promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      manager.commit(label, 'commit: notes.md', []);
      manager.closeTab(label);
      resolve({ committed: true, summary: 'main abc1234' });

      await vi.waitFor(() => expect(outputs).toEqual(['Committed to origin: main abc1234']));
    });

    it('is a no-op for an unknown tab label', () => {
      const manager = run();
      manager.commit('missing', 'commit: notes.md', []);
      expect(commitRootMock).not.toHaveBeenCalled();
    });
  });

  describe('detail modes', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;
    const navTab = () => tabs.find((t) => t.label.startsWith('navigator'))!;

    it('opens in name mode with no per-row stat values', () => {
      writeFileSync(path.join(root, 'a.txt'), 'hello');
      const manager = run();
      manager.open('files', 'janus');

      expect(navTab().files!.details).toBe('name');
      expect(navTab().files!.rows.find((r) => r.path === 'a.txt')!.size).toBeUndefined();
      expect(manager.detailOf(navLabel())).toBe('name');
    });

    it('paints stat values on the first payload when opened with a mode', () => {
      writeFileSync(path.join(root, 'a.txt'), 'hello');
      const manager = run();
      manager.open('files with size', 'janus');

      expect(navTab().files!.details).toBe('size');
      expect(navTab().files!.rows.find((r) => r.path === 'a.txt')!.size).toBe(5);
    });

    it('switches an open tree via setDetail and rebuilds its rows', () => {
      writeFileSync(path.join(root, 'a.txt'), 'hello');
      const manager = run();
      manager.open('files', 'janus');

      manager.setDetail(navLabel(), 'permissions');

      expect(navTab().files!.details).toBe('permissions');
      expect(typeof navTab().files!.rows.find((r) => r.path === 'a.txt')!.mode).toBe('number');
    });

    it('applies a with clause to an already-open tree instead of opening a second one', () => {
      writeFileSync(path.join(root, 'a.txt'), 'hello');
      const manager = run();
      manager.open('files', 'janus');
      const before = tabs.length;

      manager.open('files with modified', 'janus');

      expect(tabs.length).toBe(before);
      expect(navTab().files!.details).toBe('modified');
      expect(typeof navTab().files!.rows.find((r) => r.path === 'a.txt')!.modified).toBe('number');
    });

    it('combines a with clause with in and on in one command', () => {
      writeFileSync(path.join(otherRoot, 'a.txt'), 'hello');
      const manager = run();
      manager.open('files in other on left with size', 'janus');

      expect(navTab().files!.root).toBe(otherRoot);
      expect(navTab().dock).toBe('left');
      expect(navTab().files!.details).toBe('size');
      expect(navTab().files!.rows.find((r) => r.path === 'a.txt')!.size).toBe(5);
    });

    it('reads the default mode for a label with no tab and ignores setDetail for it', () => {
      const manager = run();
      manager.setDetail('ghost', 'size');
      expect(manager.detailOf('ghost')).toBe('name');
    });
  });

  describe('post-mutation cache invalidation', () => {
    const navTab = () => tabs.find((t) => t.label.startsWith('navigator'))!;
    const navLabel = () => navTab().label;
    const bystanderSize = () => navTab().files!.rows.find((r) => r.path === 'bystander.txt')!.size;

    // A tree opened in `size` mode over a shared fixture, with `bystander.txt`'s five-byte size
    // already read into the tab's stat cache — the stale value a redraw would repaint if the
    // mutation about to run failed to empty the cache first.
    function openPrimedTree(): FileNavigatorManagerInstance {
      mkdirSync(path.join(root, 'dest'));
      writeFileSync(path.join(root, 'bystander.txt'), 'hello');
      writeFileSync(path.join(root, 'a.txt'), 'a');
      writeFileSync(path.join(root, 'b.txt'), 'b');
      const manager = run();
      manager.open('files with size', 'janus');
      expect(bystanderSize()).toBe(5);
      return manager;
    }

    // Grow the bystander behind the navigator's back: nothing tells the tab about this, so only a
    // mutation that drops the cache can make the next payload report the new size.
    function goStale(): void {
      writeFileSync(path.join(root, 'bystander.txt'), 'hello again');
    }

    it('move re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      goStale();

      manager.move(navLabel(), 'a.txt', 'dest');

      expect(bystanderSize()).toBe(11);
    });

    it('moveMany re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      goStale();

      manager.moveMany(navLabel(), ['a.txt', 'b.txt'], 'dest');

      expect(bystanderSize()).toBe(11);
    });

    it('deleteMany re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      goStale();

      manager.deleteMany(navLabel(), ['a.txt']);

      expect(bystanderSize()).toBe(11);
    });

    it('paste re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      goStale();

      manager.paste(navLabel(), [path.join(root, 'a.txt')], 'dest', 'copy');

      expect(bystanderSize()).toBe(11);
    });

    it('undo re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      manager.move(navLabel(), 'a.txt', 'dest');
      goStale();

      manager.undo(navLabel());

      expect(bystanderSize()).toBe(11);
    });

    it('redo re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      manager.move(navLabel(), 'a.txt', 'dest');
      manager.undo(navLabel());
      goStale();

      manager.redo(navLabel());

      expect(bystanderSize()).toBe(11);
    });

    it('rename re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      goStale();

      manager.rename(navLabel(), 'a.txt', 'renamed.txt');

      expect(bystanderSize()).toBe(11);
    });

    it('delete re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      goStale();

      manager.delete(navLabel(), 'a.txt');

      expect(bystanderSize()).toBe(11);
    });

    it('createDirectory re-reads cached stats before redrawing', () => {
      const manager = openPrimedTree();
      goStale();

      manager.createDirectory(navLabel(), '');

      expect(bystanderSize()).toBe(11);
    });
  });

  describe('command view restoration', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;

    it('opens a fresh tree with the requested folders and selection', () => {
      mkdirSync(path.join(root, 'src', 'nested'), { recursive: true });
      writeFileSync(path.join(root, 'src', 'nested', 'a.ts'), '');
      const manager = run();

      manager.open('files expand src expand src/nested cursor src/nested/a.ts anchor src/nested/a.ts select src/nested/a.ts', 'janus');

      const label = navLabel();
      const files = tabs.find((tab) => tab.label === label)!.files!;
      expect(manager.expandedPaths(label)).toEqual(['src', 'src/nested']);
      expect(files.rows.map((row) => row.path)).toContain('src/nested/a.ts');
      expect(files.restore).toMatchObject({
        cursor: 'src/nested/a.ts', anchor: 'src/nested/a.ts', selected: ['src/nested/a.ts'],
      });
    });

    it('touches only the view parts named on an already-open tree', () => {
      mkdirSync(path.join(root, 'src'));
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      manager.open('files expand src', 'janus');

      expect(manager.expandedPaths(label)).toEqual(['src']);
      expect(tabs.find((tab) => tab.label === label)!.files!.restore).not.toHaveProperty('selected');
    });

    it('drops vanished paths silently and leaves their restore parts absent', () => {
      const manager = run();

      manager.open('files expand missing cursor gone.ts', 'janus');

      const files = tabs.find((tab) => tab.label.startsWith('navigator'))!.files!;
      expect(files.restore).not.toHaveProperty('cursor');
      expect(files.restore).not.toHaveProperty('selected');
      expect(outputs).toEqual([]);
    });

    it('does not restore a view while the tree waits for its root', () => {
      const manager = run();
      const opened = manager.open('files expand src not-yet-there', 'janus');
      const files = tabs.find((tab) => tab.label === opened)!.files!;

      expect(files.waitingFor).toBe(path.join(root, 'not-yet-there'));
      expect(files.restore).toBeUndefined();
    });

  });

  describe('profile capture and restore', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;

    it('returns the expanded set as a sorted array', () => {
      mkdirSync(path.join(root, 'src'));
      mkdirSync(path.join(root, 'src', 'inner'));
      mkdirSync(path.join(root, 'docs'));
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      manager.toggle(label, 'src');
      manager.toggle(label, 'src/inner');
      manager.toggle(label, 'docs');

      expect(manager.expandedPaths(label)).toEqual(['docs', 'src', 'src/inner']);
    });

    it('returns an empty array for a label with no tab', () => {
      expect(run().expandedPaths('ghost')).toEqual([]);
    });

    it('returns the opened label, the waiting label, and an existing tab\'s label', () => {
      const manager = run();

      const opened = manager.open('files', 'janus');
      expect(opened).toBe(navLabel());
      // The same root again finds the existing tab and redocks it, returning that same label.
      expect(manager.open('files on left', 'janus')).toBe(opened);

      const waiting = manager.open('files not-yet-there', 'janus');
      expect(waiting).toBe(tabs.at(-1)!.label);
    });

    it('returns undefined when the target is not a directory', () => {
      writeFileSync(path.join(root, 'file.txt'), '');
      expect(run().open('files file.txt', 'janus')).toBeUndefined();
    });
  });

  describe('git-modified coloring', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;

    it('applies the changed status once the async git refresh resolves, without a watcher event', async () => {
      writeFileSync(path.join(root, 'a.txt'), '');
      changedPathsMock.mockResolvedValue(new Map([['a.txt', 'changed']]));
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      expect(tabs.find((t) => t.label === label)!.files!.rows.find((r) => r.path === 'a.txt')?.gitStatus).toBeUndefined();
      await vi.waitFor(() => {
        const row = tabs.find((t) => t.label === label)!.files!.rows.find((r) => r.path === 'a.txt');
        expect(row?.gitStatus).toBe('changed');
      });
    });

    it('applies staged and conflict statuses distinctly', async () => {
      writeFileSync(path.join(root, 'staged.txt'), '');
      writeFileSync(path.join(root, 'conflict.txt'), '');
      changedPathsMock.mockResolvedValue(new Map([
        ['staged.txt', 'staged'],
        ['conflict.txt', 'conflict'],
      ]));
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      await vi.waitFor(() => {
        const rows = tabs.find((t) => t.label === label)!.files!.rows;
        expect(rows.find((r) => r.path === 'staged.txt')?.gitStatus).toBe('staged');
        expect(rows.find((r) => r.path === 'conflict.txt')?.gitStatus).toBe('conflict');
      });
    });

    it('an interactive toggle reuses the cached git map and spawns no new git call', async () => {
      mkdirSync(path.join(root, 'src'));
      writeFileSync(path.join(root, 'src', 'a.txt'), '');
      changedPathsMock.mockResolvedValue(new Map([['src/a.txt', 'changed']]));
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      await vi.waitFor(() => {
        const rows = tabs.find((t) => t.label === label)!.files!.rows;
        expect(rows.find((r) => r.path === 'src')?.gitStatus).toBe('changed');
      });
      expect(changedPathsMock).toHaveBeenCalledTimes(1);
      manager.toggle(label, 'src');
      expect(changedPathsMock).toHaveBeenCalledTimes(1);
      const rows = tabs.find((t) => t.label === label)!.files!.rows;
      expect(rows.find((r) => r.path === 'src/a.txt')?.gitStatus).toBe('changed');
      expect(rows.find((r) => r.path === 'src')?.gitStatus).toBe('changed');
    });

    it('carries the full changed-file count on the payload even when the change sits inside a collapsed directory', async () => {
      mkdirSync(path.join(root, 'src'));
      writeFileSync(path.join(root, 'src', 'a.txt'), '');
      changedPathsMock.mockResolvedValue(new Map([['src/a.txt', 'changed']]));
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      await vi.waitFor(() => {
        const files = tabs.find((t) => t.label === label)!.files!;
        expect(files.changedCount).toBe(1);
      });
      expect(tabs.find((t) => t.label === label)!.files!.rows.find((r) => r.path === 'src')?.expanded).toBeFalsy();
    });

    it('reroot resets the cache (no stale coloring) and triggers a fresh refresh', async () => {
      mkdirSync(path.join(root, 'sub'));
      writeFileSync(path.join(root, 'sub', 'a.txt'), '');
      changedPathsMock.mockResolvedValue(new Map([['a.txt', 'changed']]));
      const manager = run();
      manager.open('files sub', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(changedPathsMock).toHaveBeenCalledTimes(1));
      changedPathsMock.mockResolvedValue(new Map());
      manager.reroot(label);
      expect(tabs.find((t) => t.label === label)!.files!.rows.find((r) => r.path === 'sub')?.gitStatus).toBeUndefined();
      await vi.waitFor(() => expect(changedPathsMock).toHaveBeenCalledTimes(2));
    });

    it('coalesces overlapping refresh requests into exactly one extra git call', async () => {
      vi.useFakeTimers();
      try {
        const deferred = Promise.withResolvers<Map<string, string>>();
        changedPathsMock
          .mockImplementationOnce(() => deferred.promise)
          .mockResolvedValue(new Map());
        const manager = run();
        manager.open('files', 'janus');
        expect(changedPathsMock).toHaveBeenCalledTimes(1);
        const onEvent = watchMock.mock.calls[0][1] as () => void;
        onEvent();
        vi.advanceTimersByTime(150);
        onEvent();
        vi.advanceTimersByTime(150);
        expect(changedPathsMock).toHaveBeenCalledTimes(1);
        deferred.resolve(new Map());
        await Promise.resolve();
        await Promise.resolve();
        expect(changedPathsMock).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('discards a git refresh that resolves after its tab was closed', async () => {
      writeFileSync(path.join(root, 'a.txt'), '');
      const deferred = Promise.withResolvers<Map<string, string>>();
      changedPathsMock.mockImplementation(() => deferred.promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      manager.closeTab(label);
      deferred.resolve(new Map([['a.txt', 'changed']]));
      await Promise.resolve();
      await Promise.resolve();
      const row = tabs.find((t) => t.label === label)!.files!.rows.find((r) => r.path === 'a.txt');
      expect(row?.gitStatus).toBeUndefined();
    });

    it('discards a git refresh whose root changed (reroot) before it resolved', async () => {
      mkdirSync(path.join(root, 'sub'));
      writeFileSync(path.join(root, 'sub', 'a.txt'), '');
      const deferred = Promise.withResolvers<Map<string, string>>();
      changedPathsMock
        .mockImplementationOnce(() => deferred.promise)
        .mockResolvedValue(new Map());
      const manager = run();
      manager.open('files sub', 'janus');
      const label = navLabel();
      manager.reroot(label);
      deferred.resolve(new Map([['a.txt', 'changed']]));
      await Promise.resolve();
      await Promise.resolve();
      expect(tabs.find((t) => t.label === label)!.files!.rows.find((r) => r.path === 'sub')?.gitStatus).toBeUndefined();
    });
  });

  describe('branch metadata', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;

    it('applies the branch once the async git refresh resolves', async () => {
      currentBranchMock.mockResolvedValue('main');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      expect(tabs.find((t) => t.label === label)!.files!.branch).toBeUndefined();
      await vi.waitFor(() => {
        expect(tabs.find((t) => t.label === label)!.files!.branch).toBe('main');
      });
    });

    it('reroot clears the previous branch and triggers a fresh refresh', async () => {
      mkdirSync(path.join(root, 'sub'));
      currentBranchMock.mockResolvedValue('main');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(currentBranchMock).toHaveBeenCalledTimes(1));
      currentBranchMock.mockResolvedValue('feature');
      manager.reroot(label, 'sub');
      expect(tabs.find((t) => t.label === label)!.files!.branch).toBeUndefined();
      await vi.waitFor(() => {
        expect(tabs.find((t) => t.label === label)!.files!.branch).toBe('feature');
      });
    });

    it('discards a branch refresh that resolves after its tab was closed', async () => {
      const deferred = Promise.withResolvers<string | undefined>();
      currentBranchMock.mockImplementation(() => deferred.promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      manager.closeTab(label);
      deferred.resolve('main');
      await Promise.resolve();
      await Promise.resolve();
      expect(tabs.find((t) => t.label === label)!.files!.branch).toBeUndefined();
    });

    it('discards a branch refresh whose root changed (reroot) before it resolved', async () => {
      mkdirSync(path.join(root, 'sub'));
      const deferred = Promise.withResolvers<string | undefined>();
      currentBranchMock
        .mockImplementationOnce(() => deferred.promise)
        .mockResolvedValue(undefined);
      const manager = run();
      manager.open('files sub', 'janus');
      const label = navLabel();
      manager.reroot(label);
      deferred.resolve('stale-branch');
      await Promise.resolve();
      await Promise.resolve();
      expect(tabs.find((t) => t.label === label)!.files!.branch).toBeUndefined();
    });
  });

  describe('default branch metadata', () => {
    beforeEach(() => {
      currentBranchSyncMock.mockReturnValue('master');
    });

    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;
    const managerState = (_manager: FileNavigatorManagerInstance, label: string) =>
      tabs.find((t) => t.label === label)?.runtime?.filesState;

    it('loads the detected default branch alongside branch and writes it into the tab state', async () => {
      currentBranchMock.mockResolvedValue('master');
      defaultBranchMock.mockResolvedValue('master');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      expect(managerState(manager, label)!.defaultBranch).toBeUndefined();
      await vi.waitFor(() => {
        expect(managerState(manager, label)!.defaultBranch).toBe('master');
      });
    });

    it('updates both branch values together on a refresh', async () => {
      currentBranchMock.mockResolvedValue('master');
      defaultBranchMock.mockResolvedValue('master');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(defaultBranchMock).toHaveBeenCalledTimes(1));
      currentBranchMock.mockResolvedValue('feature');
      currentBranchSyncMock.mockReturnValue('feature');
      defaultBranchMock.mockResolvedValue(undefined);
      manager.reroot(label, undefined);
      await vi.waitFor(() => {
        const state = managerState(manager, label)!;
        expect(state.branch).toBe('feature');
        expect(state.defaultBranch).toBeUndefined();
      });
      expect(manager.onPrimaryBranch(label)).toBe(false);
    });

    it('checks the checkout after a shell branch switch without refreshing the navigator', async () => {
      mkdirSync(path.join(root, 'product'));
      currentBranchMock.mockResolvedValue('master');
      defaultBranchMock.mockResolvedValue('master');
      const manager = run();
      manager.open('files product', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(manager.onPrimaryBranch(label)).toBe(true));

      currentBranchSyncMock.mockReturnValue('todays-special');

      expect(manager.onPrimaryBranch(label)).toBe(false);
      expect(currentBranchSyncMock).toHaveBeenCalledWith(path.join(root, 'product'));
      expect(tabs.find((tab) => tab.label === label)?.files?.branch).toBe('master');
    });

    it('disables sync when a loaded navigator can no longer read HEAD', async () => {
      currentBranchMock.mockResolvedValue('master');
      defaultBranchMock.mockResolvedValue('master');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(manager.onPrimaryBranch(label)).toBe(true));

      currentBranchSyncMock.mockReturnValue(undefined);
      expect(manager.onPrimaryBranch(label)).toBe(false);
    });

    it('answers onPrimaryBranch only for file-navigator tabs', async () => {
      currentBranchMock.mockResolvedValue('master');
      defaultBranchMock.mockResolvedValue('master');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      expect(manager.onPrimaryBranch('janus')).toBeUndefined();
      expect(manager.onPrimaryBranch('other')).toBeUndefined();
      await vi.waitFor(() => expect(manager.onPrimaryBranch(label)).toBe(true));
    });

    it('answers onPrimaryBranch undefined until the first metadata result lands', async () => {
      const deferred = Promise.withResolvers<string | undefined>();
      currentBranchMock.mockImplementationOnce(() => deferred.promise).mockResolvedValue('master');
      defaultBranchMock.mockResolvedValue('master');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();

      expect(manager.onPrimaryBranch(label)).toBeUndefined();

      deferred.resolve('master');
      await vi.waitFor(() => expect(manager.onPrimaryBranch(label)).toBe(true));
    });

    it('resets onPrimaryBranch to undefined across a reroot until the new root resolves', async () => {
      mkdirSync(path.join(root, 'sub'));
      currentBranchMock.mockResolvedValue('master');
      defaultBranchMock.mockResolvedValue('master');
      const manager = run();
      manager.open('files sub', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(manager.onPrimaryBranch(label)).toBe(true));

      const deferred = Promise.withResolvers<string | undefined>();
      currentBranchMock.mockImplementationOnce(() => deferred.promise).mockResolvedValue('feature');
      currentBranchSyncMock.mockReturnValue('feature');
      manager.reroot(label);

      expect(manager.onPrimaryBranch(label)).toBeUndefined();

      deferred.resolve('feature');
      await vi.waitFor(() => expect(manager.onPrimaryBranch(label)).toBe(false));
    });

    it('discards a default-branch refresh whose root changed (reroot) before it resolved', async () => {
      mkdirSync(path.join(root, 'sub'));
      const deferred = Promise.withResolvers<string | undefined>();
      defaultBranchMock
        .mockImplementationOnce(() => deferred.promise)
        .mockResolvedValue(undefined);
      const manager = run();
      manager.open('files sub', 'janus');
      const label = navLabel();
      manager.reroot(label);
      deferred.resolve('stale-default');
      await Promise.resolve();
      await Promise.resolve();
      expect(managerState(manager, label)!.defaultBranch).toBeUndefined();
    });
  });

  describe('github url metadata', () => {
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;

    it('applies the github url once the async git refresh resolves', async () => {
      currentBranchMock.mockResolvedValue('main');
      remoteUrlMock.mockResolvedValue('git@github.com:owner/repo.git');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBeUndefined();
      await vi.waitFor(() => {
        expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBe('https://github.com/owner/repo/commits/main/');
      });
    });

    it('leaves the github url undefined when the remote is not a github.com origin', async () => {
      currentBranchMock.mockResolvedValue('main');
      remoteUrlMock.mockResolvedValue('git@gitlab.com:owner/repo.git');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(currentBranchMock).toHaveBeenCalledTimes(1));
      expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBeUndefined();
    });

    it('reroot clears the previous github url and triggers a fresh refresh', async () => {
      mkdirSync(path.join(root, 'sub'));
      currentBranchMock.mockResolvedValue('main');
      remoteUrlMock.mockResolvedValue('git@github.com:owner/repo.git');
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      await vi.waitFor(() => expect(remoteUrlMock).toHaveBeenCalledTimes(1));
      currentBranchMock.mockResolvedValue('feature');
      manager.reroot(label, 'sub');
      expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBeUndefined();
      await vi.waitFor(() => {
        expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBe('https://github.com/owner/repo/commits/feature/');
      });
    });

    it('discards a github url refresh that resolves after its tab was closed', async () => {
      const deferred = Promise.withResolvers<string | undefined>();
      currentBranchMock.mockResolvedValue('main');
      remoteUrlMock.mockImplementation(() => deferred.promise);
      const manager = run();
      manager.open('files', 'janus');
      const label = navLabel();
      manager.closeTab(label);
      deferred.resolve('git@github.com:owner/repo.git');
      await Promise.resolve();
      await Promise.resolve();
      expect(tabs.find((t) => t.label === label)!.files!.githubUrl).toBeUndefined();
    });
  });

  // The four bindings below are one-liners over `withFilesState`, and the operations they reach are
  // covered against their own modules. What is untested is that each reaches the right one for the
  // tab the label names, and that a label naming none answers the way the interface promises.
  describe('row-level delegations', () => {
    // The navigator's label is generated when the tab opens, so it is found rather than named.
    const navLabel = () => tabs.find((t) => t.label.startsWith('navigator'))!.label;

    it('rootOf answers the root the server holds, never a path the client named', () => {
      const manager = run();
      manager.open('files', 'janus');
      expect(manager.rootOf(navLabel())).toBe(root);
    });

    it('rootOf answers nothing for a label that is not a navigator', () => {
      const manager = run();
      manager.open('files', 'janus');
      expect(manager.rootOf('janus')).toBeUndefined();
      expect(manager.rootOf('ghost')).toBeUndefined();
    });

    it('openers answers the row\'s own opener, naming its edit gesture', () => {
      const manager = run();
      manager.open('files', 'janus');
      // A row whose extension an opener claims is answered with that opener and no choice list: the
      // choice list is the question "what else could open this?", and there is nothing to ask.
      expect(manager.openers(navLabel(), 'notes.txt', true, false))
        .toEqual({ command: 'edit', choices: [] });
    });

    it('openers answers the fallback choices for a row no opener claims', () => {
      const manager = run();
      manager.open('files', 'janus');
      expect(manager.openers(navLabel(), 'notes.unknown', true, false).choices.length)
        .toBeGreaterThan(0);
    });

    it('openers answers an empty list for a label that is not a navigator', () => {
      const manager = run();
      manager.open('files', 'janus');
      expect(manager.openers('janus', 'notes.txt', true, false)).toEqual({ choices: [] });
    });

    it('openFile opens a row in an editor rather than an external app', async () => {
      const manager = run();
      manager.open('files', 'janus');
      const edit = vi.fn();
      (managers as { openFile?: unknown }).openFile = { edit, run: vi.fn() };

      await manager.openFile(navLabel(), 'notes.txt', 'edit');

      expect(edit).toHaveBeenCalledOnce();
      expect(edit.mock.calls[0][0]).toContain('notes.txt');
    });

    it('openFile does nothing for a label that is not a navigator', async () => {
      const manager = run();
      manager.open('files', 'janus');
      const edit = vi.fn();
      (managers as { openFile?: unknown }).openFile = { edit, run: vi.fn() };

      await manager.openFile('janus', 'notes.txt', 'edit');

      expect(edit).not.toHaveBeenCalled();
    });

    it('createFile refuses a destination outside this tab\'s tree', async () => {
      const manager = run();
      manager.open('files', 'janus');
      await manager.createFile(navLabel(), '../escaped.ts');
      expect(existsSync(path.join(root, '..', 'escaped.ts'))).toBe(false);
    });

    it('createFile does nothing for a label that is not a navigator', async () => {
      const manager = run();
      manager.open('files', 'janus');
      const before = tabs.length;
      await manager.createFile('janus', 'new.ts');
      expect(tabs).toHaveLength(before);
    });
  });
});
