import { assert, afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openOrRetarget, openOrRetargetLocalAt } from './open.js';
import { attachFilesState, filesStateOf } from './manager/state.js';
import type { OpenPort } from './open.js';
import type { Managers } from '../../managers.js';
import type { FilesTabState } from './state.js';

let roots: string[] = [];

afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots = [];
});

function tree(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'janus-navigator-open-'));
  roots.push(root);
  writeFileSync(path.join(root, 'a.ts'), 'a');
  mkdirSync(path.join(root, 'src'));
  writeFileSync(path.join(root, 'src', 'b.ts'), 'b');
  return root;
}

function makePort(managers: Managers) {
  return {
    managers,
    stateOf: (label: string) => filesStateOf(managers, label),
    attachState: (label: string, state: FilesTabState) => attachFilesState(managers, label, state),
    watchDir: vi.fn(),
    unwatchDir: vi.fn(),
    refreshGit: vi.fn(),
    rebuild: vi.fn(),
  } as unknown as OpenPort;
}

// A tab manager that records what it was asked to do and answers the three lookups `openOrRetarget`
// makes: the source tab, its cwd, and the most recent navigator to retarget instead of opening.
function makeManagers(options: {
  source?: { label: string; cwd?: string; remote?: unknown };
  existing?: string;
  attach?: boolean;
  childDirectory?: string;
} = {}) {
  const source = options.source ?? { label: 'shell', cwd: tree() };
  const sourceTab = { label: source.label, ...(source.remote && { remote: source.remote }) };
  const tabs = [sourceTab, ...(options.existing ? [{ label: options.existing }] : [])];
  const opened: { root: string; waitingFor?: string }[] = [];
  const setCwd = vi.fn();
  const setActiveTab = vi.fn();
  const setDock = vi.fn();
  const ready = Promise.resolve('/remote/ws');
  const attach = vi.fn(() => options.attach ?? true);
  const release = vi.fn();
  // The port a remote navigator is built on attaches itself to the channel in its constructor, so
  // the fake has to be shaped like one rather than a bare marker.
  const channel = { attachNavigator: vi.fn(), detachNavigator: vi.fn(), send: vi.fn() };
  const managers = {
    tab: {
      launchDir: process.cwd(),
      tabs,
      byLabel: (label: string) => tabs.find((t) => t.label === label),
      cwdOf: () => source.cwd, workingDirOf: () => source.cwd ?? process.cwd(),
      mostRecentFileNavigatorLabel: () => options.existing,
      findIndex: (label: string) => tabs.findIndex((t) => t.label === label),
      closeTab: (index: number) => { tabs.splice(index, 1); },
      openFilesTab: (arg: { root: string; waitingFor?: string }) => {
        opened.push({ root: arg.root, waitingFor: arg.waitingFor });
        tabs.push({ label: `files-${tabs.length}`, ...arg });
        return tabs.at(-1);
      },
      cur: () => tabs.at(-1),
      setCwd,
      setActiveTab,
      setDock,
    },
    remote: {
      readyOf: () => ready,
      get: () => channel,
      workspaceOf: () => undefined as string | undefined,
      projectedChildOf: () => (options.childDirectory === undefined
        ? undefined
        : { processId: 'child1', label: source.label, directory: options.childDirectory }),
      attach,
      release,
    },
  } as unknown as Managers;
  return { managers, port: makePort(managers), tabs, opened, setCwd, setActiveTab, setDock, attach, release, source };
}

// A navigator with something to lose: one expanded directory and both move stacks populated.
function anyState(port: OpenPort): boolean {
  return port.managers.tab.tabs.some((tab) => tab.runtime?.filesState !== undefined);
}

function navigatorState(): FilesTabState {
  return {
    root: '/old', expanded: new Set(['src']), watchers: new Map(), pendingWatchers: new Map(), listings: new Map(),
    listingLoads: new Map(), statLoads: new Map(), cacheGeneration: 1, undoStack: [{}], redoStack: [{}],
    details: 'name', stats: new Map(), filesystem: { dispose: vi.fn() },
  } as unknown as FilesTabState;
}

describe('openOrRetarget', () => {
  it('opens the addressed shell directory', () => {
    const cwd = tree();
    const { port, opened } = makeManagers({ source: { label: 'shell', cwd } });
    openOrRetarget(port, 'shell');
    expect(opened[0].root).toBe(cwd);
  });
  it('opens a fresh navigator on a local directory, registered and watched', () => {
    const { managers, port, opened, setDock, setCwd } = makeManagers();
    const root = managers.tab.cwdOf?.('shell');

    openOrRetarget(port, 'shell');

    expect(opened).toHaveLength(1);
    expect(opened[0].root).toBe(root);
    const label = port.managers.tab.cur().label;
    expect(port.stateOf(label)?.root).toBe(root);
    expect(port.watchDir).toHaveBeenCalledWith(label, root, '');
    expect(port.refreshGit).toHaveBeenCalledWith(label);
    expect(setDock).toHaveBeenCalledWith(expect.any(Number), 'left');
    expect(setCwd).toHaveBeenCalledWith(label, root);
  });

  // A label that names no tab, and a cwd that is not a directory, both mean there is nothing to open
  // — neither is a reason to open an empty navigator at the process's own working directory.
  it('opens nothing for a label that names no tab', () => {
    const { port, opened } = makeManagers();
    openOrRetarget(port, 'gone');
    expect(opened).toEqual([]);
    expect(anyState(port)).toBe(false);
  });

  it('opens nothing when the source cwd is not a directory', () => {
    const missing = path.join(tmpdir(), 'janus-navigator-open-absent');
    const { port, opened, setActiveTab } = makeManagers({ source: { label: 'shell', cwd: missing } });
    openOrRetarget(port, 'shell');
    expect(opened).toEqual([]);
    expect(anyState(port)).toBe(false);
    expect(setActiveTab).toHaveBeenCalledWith(0);
  });

  it('retargets the most recent navigator rather than opening a second one', () => {
    const { managers, port, opened, setCwd } = makeManagers({ existing: 'files-1' });
    const target = managers.tab.cwdOf('shell');
    port.attachState('files-1', {
      root: '/old', expanded: new Set(), watchers: new Map(), pendingWatchers: new Map(), listings: new Map(),
      listingLoads: new Map(), statLoads: new Map(), cacheGeneration: 0, undoStack: [], redoStack: [],
      details: 'name', stats: new Map(), filesystem: { dispose: vi.fn() },
    } as unknown as FilesTabState);

    openOrRetarget(port, 'shell');

    expect(opened).toEqual([]);
    expect(port.stateOf('files-1')?.root).toBe(target);
    expect(port.unwatchDir).toHaveBeenCalledWith(port.stateOf('files-1'), '');
    expect(setCwd).toHaveBeenCalledWith('files-1', target);
  });

  // A remote source with no channel yet has no workspace to show, and opening a navigator against it
  // would be a tab stuck on "waiting" with nothing that will ever answer.
  it('opens nothing for a remote source whose channel is not ready', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { port, opened, attach } = makeManagers({ source: { label: 'shell', remote } });
    port.managers.remote.readyOf = vi.fn(() => undefined as unknown as Promise<string>);
    openOrRetarget(port, 'shell');
    expect(opened).toEqual([]);
    expect(attach).not.toHaveBeenCalled();
  });

  // With no workspace named yet, the tab waits on a real path and re-roots once the handshake
  // answers — the source tab carries no cwd here, so the wait falls back to the process's own.
  it('opens a waiting navigator for a remote source, attached and owned', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { port, opened, attach } = makeManagers({ source: { label: 'shell', remote } });

    openOrRetarget(port, 'shell');

    expect(attach).toHaveBeenCalledWith(port.managers.tab.cur().label, 'shell');
    const label = port.managers.tab.cur().label;
    const state = port.stateOf(label);
    expect(opened[0].waitingFor).toBe(process.cwd());
    expect(state?.ownerLabel).toBe('shell');
    expect(state?.remote).toBe(remote);
  });

  // The workspace resolves after the handshake, and it is the first `provision` or `attach` that
  // settles it — so a navigator opened before then has to re-root itself onto the answer.
  it('re-roots onto the workspace once the handshake settles', async () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { promise, resolve } = Promise.withResolvers<string>();
    const { port, setCwd } = makeManagers({ source: { label: 'shell', remote } });
    port.managers.remote.readyOf = () => promise;

    openOrRetarget(port, 'shell');
    const label = port.managers.tab.cur().label;
    expect(port.stateOf(label)?.root).not.toBe('/remote/ws');

    resolve('/remote/ws/clone');
    await promise;
    await Promise.resolve();

    const state = port.stateOf(label);
    expect(state?.root).toBe('/remote/ws/clone');
    expect(state?.remoteRoot).toBe('/remote/ws/clone');
    expect(port.watchDir).toHaveBeenLastCalledWith(label, '/remote/ws/clone', '');
    expect(setCwd).toHaveBeenLastCalledWith(label, '/remote/ws/clone');
    expect(port.rebuild).toHaveBeenCalledWith(label);
    // The git half: the workspace's own branch and statuses are read, not the fallback root's.
    expect(state?.gitStatuses?.size).toBe(0);
    expect(state?.branch).toBeUndefined();
    expect(state?.gitMetadataLoaded).toBe(false);
    expect(port.refreshGit).toHaveBeenCalledWith(label);
  });

  // A nested projected child's metadatabar opens the navigator in the child's own run clone,
  // and the handshake settling on the caller's entry workspace must not re-root it there.
  it('roots a projected child\'s navigator at its run clone, before and after the handshake settles', async () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const childDir = '/remote/run-1';
    const { port, opened } = makeManagers({
      source: { label: 'child', cwd: childDir, remote }, childDirectory: childDir,
    });
    port.managers.remote.workspaceOf = () => '/remote/ws';

    openOrRetarget(port, 'child');
    const label = port.managers.tab.cur().label;
    const state = port.stateOf(label);
    expect(opened[0].root).toBe(childDir);
    expect(state).toMatchObject({ root: childDir, remoteRoot: childDir, ownerLabel: 'child' });

    await Promise.resolve();
    await Promise.resolve();
    expect(port.stateOf(label)?.root).toBe(childDir);
    expect(port.stateOf(label)?.remoteRoot).toBe(childDir);
  });

  it('retargets an existing navigator to a projected child\'s run clone', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const childDir = '/remote/run-1';
    const { port } = makeManagers({
      source: { label: 'child', cwd: childDir, remote }, existing: 'files-1', childDirectory: childDir,
    });
    port.managers.remote.workspaceOf = () => '/remote/ws';
    port.attachState('files-1', {
      root: '/old', ownerLabel: 'other', expanded: new Set(), watchers: new Map(), listings: new Map(),
      listingLoads: new Map(), statLoads: new Map(), cacheGeneration: 0, undoStack: [], redoStack: [],
      details: 'name', stats: new Map(), remote: { host: 'other', address: 'other' },
      filesystem: { dispose: vi.fn() },
    } as unknown as FilesTabState);

    openOrRetarget(port, 'child');

    expect(port.stateOf('files-1')).toMatchObject({ root: childDir, remoteRoot: childDir, ownerLabel: 'child' });
  });

  it('keeps the entry workspace for a remote source with no projected-child directory yet', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { port, opened } = makeManagers({ source: { label: 'child', remote } });
    port.managers.remote.workspaceOf = () => '/remote/ws';

    openOrRetarget(port, 'child');

    expect(opened[0].root).toBe('/remote/ws');
  });

  it('removes the new tab when the remote attachment is refused', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { port, opened, tabs } = makeManagers({ source: { label: 'shell', remote }, attach: false });
    openOrRetarget(port, 'shell');
    expect(opened).toHaveLength(1);
    expect(tabs.map((tab) => tab.label)).toEqual(['shell']);
    expect(anyState(port)).toBe(false);
  });

  it('keeps the second remote workspace when the first one becomes ready later', async () => {
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    const remote = { host: 'first', address: 'first' };
    const other = { host: 'second', address: 'second' };
    const { port, tabs } = makeManagers({ source: { label: 'shell', remote } });
    tabs.push({ label: 'second-shell', remote: other });
    port.managers.remote.readyOf = (label) => (label === 'shell' ? first : second).promise;

    openOrRetarget(port, 'shell');
    const label = port.managers.tab.cur().label;
    port.managers.tab.mostRecentFileNavigatorLabel = () => label;
    openOrRetarget(port, 'second-shell');
    const state = port.stateOf(label);
    second.resolve('/remote/second');
    await second.promise;
    first.resolve('/remote/first');
    await first.promise;

    expect(port.stateOf(label)).toBe(state);
    expect(state).toMatchObject({ ownerLabel: 'second-shell', root: '/remote/second', remoteRoot: '/remote/second' });
    expect(port.watchDir).toHaveBeenLastCalledWith(label, '/remote/second', '');
  });

  it('sets known remote bounds immediately and clears them when retargeting locally', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const localRoot = tree();
    const { port, tabs } = makeManagers({ source: { label: 'shell', cwd: localRoot, remote } });
    tabs.push({ label: 'local' });
    port.managers.remote.workspaceOf = () => '/remote/ws';
    port.managers.remote.readyOf = () => Promise.withResolvers<string>().promise;

    openOrRetarget(port, 'shell');
    const label = port.managers.tab.cur().label;
    const state = port.stateOf(label);
    expect(state?.remoteRoot).toBe('/remote/ws');

    port.managers.tab.mostRecentFileNavigatorLabel = () => label;
    openOrRetarget(port, 'local');
    expect(state?.root).toBe(localRoot);
    expect(state?.remoteRoot).toBeUndefined();
  });

  // Retargeting a navigator that already belongs to this very source is a no-op: doing the work
  // again would tear down a live channel and re-establish it for no reason.
  it('leaves an already-owned navigator alone', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { port, attach } = makeManagers({ source: { label: 'shell', remote }, existing: 'files-1' });
    port.attachState('files-1', { ownerLabel: 'shell' } as unknown as FilesTabState);

    openOrRetarget(port, 'shell');

    expect(attach).not.toHaveBeenCalled();
    expect(port.unwatchDir).not.toHaveBeenCalled();
  });

  it('releases the old owner and attaches the new one when retargeting a remote navigator', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { port, attach, release } = makeManagers({ source: { label: 'shell', remote }, existing: 'files-1' });
    port.attachState('files-1', {
      root: '/old', ownerLabel: 'other', expanded: new Set(), watchers: new Map(), pendingWatchers: new Map(), listings: new Map(),
      listingLoads: new Map(), statLoads: new Map(), cacheGeneration: 0, undoStack: [], redoStack: [],
      details: 'name', stats: new Map(), remote: { host: 'other', address: 'other' },
      filesystem: { dispose: vi.fn() },
    } as unknown as FilesTabState);

    openOrRetarget(port, 'shell');

    expect(release).toHaveBeenCalledWith('files-1');
    expect(attach).toHaveBeenCalledWith('files-1', 'shell');
    expect(port.stateOf('files-1')?.ownerLabel).toBe('shell');
  });

  // The old owner has already been released by this point, so an attach that fails here leaves the
  // navigator with no channel at all. Returning rather than retargeting keeps the existing state
  // intact for the source it still belongs to.
  it('keeps the existing state when retargeting it to a source the attach refused', () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { port, attach } = makeManagers({ source: { label: 'shell', remote }, existing: 'files-1', attach: false });
    port.attachState('files-1', {
      root: '/kept', ownerLabel: 'other', expanded: new Set(), watchers: new Map(), pendingWatchers: new Map(), listings: new Map(),
      listingLoads: new Map(), statLoads: new Map(), cacheGeneration: 0, undoStack: [], redoStack: [],
      details: 'name', stats: new Map(), remote: { host: 'other', address: 'other' },
      filesystem: { dispose: vi.fn() },
    } as unknown as FilesTabState);

    openOrRetarget(port, 'shell');

    expect(attach).toHaveBeenCalledWith('files-1', 'shell');
    expect(port.stateOf('files-1')?.root).toBe('/kept');
    expect(port.unwatchDir).not.toHaveBeenCalled();
  });

  // A label the manager still offers as "most recent" can have no state left — a navigator closed
  // between the two lookups. There is nothing to retarget, so nothing is touched.
  it('retargets nothing for a most-recent label that has no state', () => {
    const { port, opened, setCwd } = makeManagers({ existing: 'files-1' });
    openOrRetarget(port, 'shell');
    expect(opened).toEqual([]);
    expect(anyState(port)).toBe(false);
    expect(port.watchDir).not.toHaveBeenCalled();
    expect(setCwd).not.toHaveBeenCalled();
  });

  // The handshake can land after the navigator closed. There is then nothing to re-root, and
  // re-pointing a fresh tab that has since taken the label would be worse than doing nothing.
  it('re-roots nothing when the handshake settles after the navigator closed', async () => {
    const remote = { host: 'devbox', address: 'devbox' };
    const { promise, resolve } = Promise.withResolvers<string>();
    const { port } = makeManagers({ source: { label: 'shell', remote } });
    port.managers.remote.readyOf = () => promise;

    openOrRetarget(port, 'shell');
    const label = port.managers.tab.cur().label;
    const closedTab = port.managers.tab.byLabel(label);
    assert(closedTab?.runtime, 'expected the navigator tab to have runtime state');
    closedTab.runtime.filesState = undefined;

    resolve('/remote/ws/clone');
    await promise;
    await Promise.resolve();

    expect(anyState(port)).toBe(false);
    expect(port.watchDir).toHaveBeenCalledOnce();
  });
});

describe('openOrRetargetLocalAt', () => {
  it('opens a fresh navigator at the root, docked left, and returns its label', () => {
    const { port, opened, setCwd, setDock, setActiveTab } = makeManagers();
    const root = tree();

    const label = openOrRetargetLocalAt(port, root);

    expect(label).toBe('files-1');
    expect(opened).toHaveLength(1);
    expect(opened[0].root).toBe(root);
    expect(port.stateOf('files-1')?.root).toBe(root);
    expect(port.watchDir).toHaveBeenCalledWith('files-1', root, '');
    expect(port.refreshGit).toHaveBeenCalledWith('files-1');
    expect(setCwd).toHaveBeenCalledWith('files-1', root);
    expect(setDock).toHaveBeenCalledWith(expect.any(Number), 'left');
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it('retargets the most recent navigator rather than opening a second one', () => {
    const { port, opened, setCwd, setDock } = makeManagers({ existing: 'files-1' });
    const root = tree();
    port.attachState('files-1', navigatorState());

    const label = openOrRetargetLocalAt(port, root);

    expect(label).toBe('files-1');
    expect(opened).toEqual([]);
    const state = port.stateOf('files-1');
    expect(state?.root).toBe(root);
    expect(state?.expanded.size).toBe(0);
    expect(state?.undoStack).toEqual([]);
    expect(state?.redoStack).toEqual([]);
    expect(port.watchDir).toHaveBeenCalledWith('files-1', root, '');
    expect(setCwd).toHaveBeenCalledWith('files-1', root);
    expect(setDock).not.toHaveBeenCalled();
  });

  // Retargeting a navigator already rooted at the target is not a no-op: the reveal rule clears the
  // expanded set and the move history even when the root does not move.
  it('retargets a navigator already rooted at the target and clears its history', () => {
    const { port, opened, setDock } = makeManagers({ existing: 'files-1' });
    const root = tree();
    port.attachState('files-1', { ...navigatorState(), root });

    const label = openOrRetargetLocalAt(port, root);

    expect(label).toBe('files-1');
    expect(opened).toEqual([]);
    const state = port.stateOf('files-1');
    expect(state?.root).toBe(root);
    expect(state?.expanded.size).toBe(0);
    expect(state?.undoStack).toEqual([]);
    expect(state?.redoStack).toEqual([]);
    expect(port.watchDir).toHaveBeenCalledWith('files-1', root, '');
    expect(port.rebuild).toHaveBeenCalledWith('files-1');
    expect(setDock).not.toHaveBeenCalled();
  });

  it('returns undefined for a root that is not a directory', () => {
    const { port, opened, setActiveTab } = makeManagers();
    const missing = path.join(tmpdir(), 'janus-navigator-open-absent');

    expect(openOrRetargetLocalAt(port, missing)).toBeUndefined();

    expect(opened).toEqual([]);
    expect(anyState(port)).toBe(false);
    expect(port.watchDir).not.toHaveBeenCalled();
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it('leaves the most recent navigator untouched for a root that is not a directory', () => {
    const { port, opened, setCwd } = makeManagers({ existing: 'files-1' });
    const missing = path.join(tmpdir(), 'janus-navigator-open-absent');
    const seeded = navigatorState();
    port.attachState('files-1', seeded);

    expect(openOrRetargetLocalAt(port, missing)).toBeUndefined();

    const state = port.stateOf('files-1');
    expect(state).toBe(seeded);
    expect(opened).toEqual([]);
    expect(state?.root).toBe('/old');
    expect(state?.expanded).toEqual(new Set(['src']));
    expect(state?.watchers).toBe(seeded.watchers);
    expect(port.watchDir).not.toHaveBeenCalled();
    expect(port.unwatchDir).not.toHaveBeenCalled();
    expect(port.rebuild).not.toHaveBeenCalled();
    expect(setCwd).not.toHaveBeenCalled();
  });

  it('returns undefined for a most-recent label with no state', () => {
    const { port, opened, setCwd } = makeManagers({ existing: 'files-1' });
    const root = tree();

    expect(openOrRetargetLocalAt(port, root)).toBeUndefined();

    expect(opened).toEqual([]);
    expect(anyState(port)).toBe(false);
    expect(port.watchDir).not.toHaveBeenCalled();
    expect(setCwd).not.toHaveBeenCalled();
  });
});
