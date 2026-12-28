import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { TabManager } from './manager.js';
import type { PluginTabRequest } from './openers.js';
import { makeTab } from './index.js';
import type { Managers } from '../managers.js';
import { TabPluginRejection, type TabPluginResources } from '../plugins/api/index.js';
import { seedRootTab } from './root-tab-test-fixture.js';
import { messageBus } from '../bus.js';
import { UNREAD_DWELL_MS } from './dwell.js';
import { loadConfig } from '../config.js';

// `recordTerminal` reads the config, and the config is module-level state the real `loadConfig`
// sets — so a case that turns shell recording off has to put it back, or every later case in this
// file would inherit the setting. One temp project per project-config, cleared after each case.
const configDirs: string[] = [];

function projectConfig(overrides: Record<string, unknown> = {}): void {
  const dir = mkdtempSync(path.join(tmpdir(), 'tab-config-'));
  configDirs.push(dir);
  mkdirSync(path.join(dir, '.janissary'), { recursive: true });
  writeFileSync(path.join(dir, '.janissary', 'config.json'), JSON.stringify(overrides));
  loadConfig(dir);
}

// The default every case starts from, so a case that never touches the config still has one loaded
// and `recordTerminal` never reads whatever the previous test file left behind.
projectConfig();

afterEach(() => {
  for (const dir of configDirs) rmSync(dir, { recursive: true, force: true });
  configDirs.length = 0;
  projectConfig();
});

function makeManagers(): Managers {
  let spawned = 0;
  return {
    workspace: { remove: vi.fn(), cancel: vi.fn(), retain: vi.fn(), release: vi.fn() },
    shell: { close: vi.fn(), closeTab: vi.fn() },
    acp: { close: vi.fn(), closeTab: vi.fn() },
    browser: { closeTab: vi.fn() },
    pty: {
      closeTab: vi.fn(),
      // A distinct id per call, so a case can tell two terminals of one factory apart.
      spawn: vi.fn(() => { spawned += 1; return `pty${spawned}`; }),
      adopt: vi.fn(),
      kill: vi.fn(),
      spawnDimensions: vi.fn(() => ({ cols: 80, rows: 24 })),
      isRunning: vi.fn(() => true),
    },
    harness: { closeTab: vi.fn() },
    terminalRuntime: { closeTab: vi.fn(), registerShellObservers: vi.fn() },
    shellTranscript: { install: vi.fn(), closeTab: vi.fn(), isWriting: vi.fn(() => false) },
    // Which plugins asked for their terminals to be recorded. Empty, so the cases below that assert
    // on adoption and on a refused spawn are asserting about those and not about recording; the
    // recording cases declare it themselves.
    plugins: { declarations: [] as { id: string; recordsTerminal?: boolean }[], closeTab: vi.fn() },
    fileNavigator: { closeTab: vi.fn() },
    editorWatch: { closeTab: vi.fn(), watch: vi.fn() },
    schedule: { delete: vi.fn(), closeTab: vi.fn(), get: vi.fn() },
    questions: { cancelTab: vi.fn(), closeTab: vi.fn(), pendingFor: vi.fn() },
    communication: { closeTab: vi.fn() },
    command: { closeTab: vi.fn() },
    database: { forgetTab: vi.fn(), closeTab: vi.fn(), closeAll: vi.fn() },
    remote: { closeTab: vi.fn() },
    mcp: { closeTab: vi.fn() },
  } as unknown as Managers;
}

function makeTabManager(): TabManager {
  return makeTabManagerWithManagers().tm;
}

// The managers alongside, for the cases that assert on what the tab manager asked of them -- a
// terminal adopted onto a new label, a process killed after a factory failed. The project directory is
// fixed rather than the process's own, because `spawnTerminal` refuses a `cwd` outside it and the cases
// below name one.
function makeTabManagerWithManagers(): { tm: TabManager; managers: Managers } {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers, '/repo');
  seedRootTab(managers.tab);
  Object.assign(managers, makeManagers());
  return { tm: managers.tab, managers };
}

function pluginTabRequest(overrides: Partial<PluginTabRequest> = {}): PluginTabRequest {
  return {
    pluginId: 'shell',
    labelPrefix: 'shell',
    instanceKey: 'shell-1',
    schemaVersion: 1,
    sourceLabel: 'janus',
    factory: () => ({ title: 'shell', payload: {} }),
    ...overrides,
  };
}

function openPlugin(
  tm: TabManager, factory: PluginTabRequest['factory'], overrides: Partial<PluginTabRequest> = {},
): void {
  tm.openPluginTab(pluginTabRequest({ ...overrides, factory }));
}

// The project directory here is `/repo`, not the process's own, which is the case the fallback is
// for: a server started on a directory other than the one `janus` was launched from.
describe('TabManager.workingDirOf', () => {
  it('answers a tab\'s recorded cwd', () => {
    const tm = makeTabManager();
    tm.setCwd(tm.tabs[0].label, '/repo/src');
    expect(tm.workingDirOf(tm.tabs[0].label)).toBe('/repo/src');
  });

  it('answers the project directory for a tab whose shell has reported no cwd yet', () => {
    const tm = makeTabManager();
    tm.tabs.push(makeTab('fresh', '#abc'));
    expect(tm.cwdOf('fresh')).toBeUndefined();
    expect(tm.workingDirOf('fresh')).toBe('/repo');
    expect(tm.workingDirOf('fresh')).not.toBe(process.cwd());
  });
});

// Callers used to scan the public `tabs` array themselves and then check the returned record's
// view payload — fifty-two times across thirty-one modules. These route the same question through
// the manager; `lookup.test.ts` covers what the accessors answer.
describe('TabManager by-label lookups', () => {
  it('byLabel answers for the manager\'s own tabs', () => {
    const tm = makeTabManager();
    expect(tm.byLabel(tm.tabs[0].label)).toBe(tm.tabs[0]);
    expect(tm.byLabel('ghost')).toBeUndefined();
  });

  it('the guard-typed accessors narrow a tab of their kind and refuse the others', () => {
    const tm = makeTabManager();
    const harness = {
      ...makeTab('claude', '#aaa'), view: 'harness' as const,
      harness: { name: 'claude', program: 'claude', ptyId: 'p1', status: 'running' as const },
    };
    tm.tabs.push(harness);

    expect(tm.harnessTab('claude')).toBe(harness);
    expect(tm.harnessTab(tm.tabs[0].label)).toBeUndefined();
    expect(tm.editorTab('claude')).toBeUndefined();
    expect(tm.filesTab('claude')).toBeUndefined();
    expect(tm.pluginTab('claude')).toBeUndefined();
    expect(tm.monitorTab('claude')).toBeUndefined();
  });

  it('tracks the live array rather than a snapshot taken at construction', () => {
    const tm = makeTabManager();
    expect(tm.byLabel('later')).toBeUndefined();
    tm.tabs.push(makeTab('later', '#bbb'));
    expect(tm.byLabel('later')?.label).toBe('later');
  });
});

describe('TabManager shorten', () => {
  it('reads a synced file in the shared git-sync clone as $git-sync and a project file as $root', () => {
    const tm = makeTabManager();
    expect(tm.shorten('/repo/.janissary/workspace/git-sync/product/backlog/issues.md'))
      .toBe('$git-sync/product/backlog/issues.md');
    expect(tm.shorten('/repo/product/backlog/issues.md')).toBe('$root/product/backlog/issues.md');
  });
});

describe('TabManager queue', () => {

  it('appends a system-schedule batch contiguously with one provenance key and one update', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } });
    const changed = vi.fn();
    const subscription = messageBus.on('state', 'dirty', changed);

    tm.enqueueSystemScheduleBatch('system', ['first', 'second', 'third'], 'schedule-key');

    expect(tm.queueFor('system')).toEqual(['first', 'second', 'third']);
    expect(tm.tabs.find((tab) => tab.label === 'system')?.runtime?.queue).toEqual([
      { line: 'first', origin: { kind: 'system-schedule', scheduleKey: 'schedule-key' } },
      { line: 'second', origin: { kind: 'system-schedule', scheduleKey: 'schedule-key' } },
      { line: 'third', origin: { kind: 'system-schedule', scheduleKey: 'schedule-key' } },
    ]);
    expect(changed).toHaveBeenCalledOnce();
    subscription.unsubscribe();
  });

  it('editQueued replaces the right index and no-ops out of range', () => {
    const tm = makeTabManager();
    tm.enqueue('janus', 'first');
    tm.enqueue('janus', 'second');

    tm.editQueued('janus', 1, 'edited');
    expect(tm.queueFor('janus')).toEqual(['first', 'edited']);

    tm.editQueued('janus', 5, 'ignored');
    expect(tm.queueFor('janus')).toEqual(['first', 'edited']);
  });

  it('deleteQueued splices the right index and no-ops out of range', () => {
    const tm = makeTabManager();
    tm.enqueue('janus', 'first');
    tm.enqueue('janus', 'second');

    tm.deleteQueued('janus', 0);
    expect(tm.queueFor('janus')).toEqual(['second']);

    tm.deleteQueued('janus', 5);
    expect(tm.queueFor('janus')).toEqual(['second']);
  });

  it('openEditorTab deduplicates by path and focuses the existing tab', () => {
    const tm = makeTabManager();
    const path = '/test/file.ts';
    tm.openEditorTab({ name: 'file.ts', path, size: '1 KB', url: '/open/1' });
    const countAfterFirst = tm.tabs.length;
    const firstActive = tm.activeTab;

    tm.openEditorTab({ name: 'file.ts', path, size: '1 KB', url: '/open/2' });
    expect(tm.tabs.length).toBe(countAfterFirst);
    expect(tm.activeTab).toBe(firstActive);
  });

  it('openEditorTab updates the existing tab\'s line when a new line is requested', () => {
    const tm = makeTabManager();
    const path = '/test/file.ts';
    tm.openEditorTab({ name: 'file.ts', path, size: '1 KB', url: '/open/1' });
    const count = tm.tabs.length;
    tm.openEditorTab({ name: 'file.ts', path, size: '1 KB', url: '/open/2', line: 42 });
    expect(tm.tabs.length).toBe(count);
    expect(tm.cur().editor!.line).toBe(42);
    expect(tm.cur().editor!.lineRequest).toBe(1);

    tm.openEditorTab({ name: 'file.ts', path, size: '1 KB', url: '/open/3', line: 42 });
    expect(tm.cur().editor!.lineRequest).toBe(2);

    tm.openEditorTab({ name: 'file.ts', path, size: '1 KB', url: '/open/4' });
    expect(tm.cur().editor!.line).toBe(42);
    expect(tm.cur().editor!.lineRequest).toBe(2);
  });

  it('openEditorTab creates a new tab when the path differs', () => {
    const tm = makeTabManager();
    tm.openEditorTab({ name: 'a.ts', path: '/test/a.ts', size: '1 KB', url: '/open/1' });
    tm.openEditorTab({ name: 'b.ts', path: '/test/b.ts', size: '1 KB', url: '/open/2' });
    expect(tm.tabs.length).toBe(3); // janus + a.ts + b.ts
  });

  it('openEditorTab places a new editor in an explicit group instead of the active tab group', () => {
    const tm = makeTabManager();
    tm.openEditorTab(
      { name: 'file.ts', path: '/test/file.ts', size: '1 KB', url: '/open/1' },
      undefined, { id: 7, name: 'review', color: '#0f0' },
    );

    const editor = tm.tabs.find((tab) => tab.editor !== undefined);
    expect(editor?.group).toBe(7);
    expect(editor?.groupName).toBe('review');
    expect(editor?.groupColor).toBe('#0f0');
    expect(tm.cur().group).toBe(7);
  });

  it('openEditorTab deduplicates across a group override without moving the existing editor', () => {
    const tm = makeTabManager();
    const filePath = '/test/file.ts';
    tm.openEditorTab({ name: 'file.ts', path: filePath, size: '1 KB', url: '/open/1' });
    const count = tm.tabs.length;

    tm.openEditorTab(
      { name: 'file.ts', path: filePath, size: '1 KB', url: '/open/2' },
      undefined, { id: 7, name: 'review', color: '#0f0' },
    );

    expect(tm.tabs).toHaveLength(count);
    expect(tm.tabs.find((tab) => tab.editor?.path === filePath)?.group).toBe(1);
  });

  it('openPluginTab creates a new tab when the instance key differs', () => {
    const tm = makeTabManager();
    const payload = (path: string) => ({ title: path, payload: { path } });
    openPlugin(tm, () => payload('/test/a.png'), { pluginId: 'image', labelPrefix: 'image', instanceKey: '/test/a.png' });
    openPlugin(tm, () => payload('/test/b.png'), { pluginId: 'image', labelPrefix: 'image', instanceKey: '/test/b.png' });
    expect(tm.tabs.length).toBe(3); // janus + a.png + b.png
  });

  // A plugin tab's label is allocated after its factory returns, so a terminal started in that factory
  // is adopted onto the label the host then mints — which is what puts it under the ordinary per-tab
  // release walk instead of needing a teardown path of its own.
  it('adopts a terminal a plugin spawned onto the label its new tab was given', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    openPlugin(tm, (resources) => {
      const terminal = resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: { ptyId: terminal.ptyId } };
    });

    const tab = tm.tabs.find((candidate) => candidate.plugin?.instanceKey === 'shell-1')!;
    expect(managers.pty.adopt).toHaveBeenCalledWith('pty1', tab.label);
  });

  it('records a plugin\'s terminal under the label its new tab was given, not the one it spawned under', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    managers.plugins.declarations.push({ id: 'shell', recordsTerminal: true });

    openPlugin(tm, (resources) => {
      const terminal = resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: { ptyId: terminal.ptyId } };
    });

    // The label is the whole reason recording starts after adoption rather than at spawn: the file is
    // named for the tab, and the tab-close release matches on that same label.
    const tab = tm.tabs.find((candidate) => candidate.plugin?.instanceKey === 'shell-1')!;
    expect(managers.terminalRuntime.registerShellObservers).toHaveBeenCalledWith('pty1', tab.label);
    expect(managers.shellTranscript.install).toHaveBeenCalledWith('pty1', tab.label);
  });

  it('records nothing for a plugin whose declaration did not ask for it', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/bash', args: [] });
      return { title: 'other', payload: {} };
    }, { pluginId: 'other', labelPrefix: 'other', instanceKey: 'other-1' });

    // The claim is read from the declaration rather than from a list of plugin names here, so a
    // third-party plugin cannot quietly have its terminal's output written to disk.
    expect(managers.terminalRuntime.registerShellObservers).not.toHaveBeenCalled();
    expect(managers.shellTranscript.install).not.toHaveBeenCalled();
  });

  // Whether `logEnabled` lets the terminal record is the runtime manager's gate, so the tab manager
  // hands every declared terminal to it.
  it('records a plugin\'s terminal by default, including for a project that set no config', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    managers.plugins.declarations.push({ id: 'shell', recordsTerminal: true });

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: {} };
    });

    expect(managers.terminalRuntime.registerShellObservers).toHaveBeenCalledTimes(1);
  });

  it('writes no shell transcript when logEnabled is false', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    managers.plugins.declarations.push({ id: 'shell', recordsTerminal: true });
    projectConfig({ logEnabled: false });

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: {} };
    });

    expect(managers.terminalRuntime.registerShellObservers).toHaveBeenCalledOnce();
    expect(managers.shellTranscript.install).not.toHaveBeenCalled();
  });

  // A shell still provisioning its clone or connection has started no terminal, and its flag must
  // already read "not recording" on the first broadcast rather than only once zsh starts.
  it('marks a recorded plugin\'s tab not recording from the moment it opens when logEnabled is false', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    managers.plugins.declarations.push({ id: 'shell', recordsTerminal: true });
    projectConfig({ logEnabled: false });
    let markedAtFirstBroadcast: boolean | undefined;
    const subscription = messageBus.on('state', 'dirty', () => {
      markedAtFirstBroadcast ??= tm.tabs.find((tab) => tab.plugin?.instanceKey === 'shell-1')?.recordingOff;
    });

    try {
      openPlugin(tm, () => ({ title: 'shell', payload: {} }));
    } finally {
      subscription.unsubscribe();
    }

    const tab = tm.tabs.find((candidate) => candidate.plugin?.instanceKey === 'shell-1')!;
    expect(tab.recordingOff).toBe(true);
    expect(markedAtFirstBroadcast).toBe(true);
    expect(managers.terminalRuntime.registerShellObservers).not.toHaveBeenCalled();
  });

  it('never marks a plugin tab not recording when its declaration did not ask to record', () => {
    const { tm } = makeTabManagerWithManagers();
    projectConfig({ logEnabled: false });

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/bash', args: [] });
      return { title: 'other', payload: {} };
    }, { pluginId: 'other', labelPrefix: 'other', instanceKey: 'other-1' });

    const tab = tm.tabs.find((candidate) => candidate.plugin?.instanceKey === 'other-1')!;
    expect(tab.recordingOff).toBeUndefined();
  });

  it('leaves a recorded plugin\'s tab unmarked when logEnabled is true', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    managers.plugins.declarations.push({ id: 'shell', recordsTerminal: true });

    openPlugin(tm, () => ({ title: 'shell', payload: {} }));

    const tab = tm.tabs.find((candidate) => candidate.plugin?.instanceKey === 'shell-1')!;
    expect(tab.recordingOff).toBeUndefined();
  });

  it('records every terminal one factory started, not only the first', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    managers.plugins.declarations.push({ id: 'shell', recordsTerminal: true });

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: {} };
    });

    expect(managers.terminalRuntime.registerShellObservers).toHaveBeenCalledTimes(2);
    expect(managers.shellTranscript.install).toHaveBeenCalledTimes(2);
  });

  it('retains the source workspace through shell and nested-shell lifetimes', () => {
    vi.useFakeTimers();
    try {
      const { tm, managers } = makeTabManagerWithManagers();
      const source = makeTab('worker', 'red', 2, [], [], '/repo/clone');
      source.offline = true;
      tm.tabs.push(source);
      tm.setCwd(source.label, '/repo/clone/subdir');
      let references = 1;
      vi.mocked(managers.workspace.retain).mockImplementation(() => { references += 1; });
      vi.mocked(managers.workspace.release).mockImplementation(() => { references -= 1; });
      const factory = (resources: TabPluginResources) => {
        resources.spawnTerminal({ cwd: '/repo/clone/subdir', workspace: { dir: '/repo/clone' } });
        return { title: 'shell', payload: { cwd: '/wrong', workspace: false } };
      };
      openPlugin(tm, factory, { instanceKey: 'first', sourceLabel: source.label });
      const shell = tm.cur();
      expect(shell).toMatchObject({ workspaceDir: '/repo/clone', offline: true });
      expect(tm.cwdOf(shell.label)).toBe('/repo/clone/subdir');
      expect(references).toBe(2);
      tm.closeTab(tm.tabs.findIndex((tab) => tab.label === source.label));
      vi.runOnlyPendingTimers();
      expect(references).toBe(1);
      openPlugin(tm, factory, { instanceKey: 'nested', sourceLabel: shell.label });
      const nested = tm.cur();
      expect(nested).toMatchObject({ workspaceDir: '/repo/clone', offline: true });
      expect(managers.pty.spawn).toHaveBeenLastCalledWith(
        '', expect.any(String), '', '/repo/clone/subdir', '/repo/clone', true,
        undefined, expect.any(Object),
      );
      tm.closeTab(tm.tabs.findIndex((tab) => tab.label === shell.label));
      vi.runOnlyPendingTimers();
      expect(references).toBe(1);
      tm.closeTab(tm.tabs.findIndex((tab) => tab.label === nested.label));
      vi.runOnlyPendingTimers();
      expect(references).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('records the directory a new shell started in when its source has left the bound', () => {
    const { tm } = makeTabManagerWithManagers();
    const source = makeTab('worker', 'red', 2, [], [], '/repo/clone');
    source.offline = true;
    tm.tabs.push(source);
    tm.setCwd(source.label, '/tmp');
    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo/clone', workspace: { dir: '/repo/clone' } });
      return { title: 'shell', payload: {} };
    }, { instanceKey: 'fallback', sourceLabel: source.label });
    const shell = tm.cur();
    expect(tm.cwdOf(shell.label)).toBe('/repo/clone');
    expect(shell).toMatchObject({ workspaceDir: '/repo/clone', offline: true });
  });

  it('records the project-root fallback rather than the source directory', () => {
    const { tm } = makeTabManagerWithManagers();
    tm.setCwd(tm.tabs[0].label, '/repo/a');
    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo' });
      return { title: 'shell', payload: {} };
    }, { instanceKey: 'root', sourceLabel: tm.tabs[0].label });
    expect(tm.cwdOf(tm.cur().label)).toBe('/repo');
  });

  it('does not retain a workspace for nonterminal tabs or failed factories', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    tm.tabs[0].workspaceDir = '/repo/clone';
    openPlugin(tm, () => ({ title: 'image', payload: {} }), { pluginId: 'image', labelPrefix: 'image', instanceKey: 'image' });
    expect(tm.cur().workspaceDir).toBeUndefined();
    expect(() => openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo' });
      throw new Error('failed factory');
    }, { instanceKey: 'failed' })).toThrow('failed factory');
    expect(managers.workspace.retain).not.toHaveBeenCalled();
  });

  it('kills a terminal rather than leaving it running when the factory that started it fails', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    expect(() => openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      throw new Error('produced an invalid payload');
    })).toThrow(/invalid payload/);

    expect(managers.pty.kill).toHaveBeenCalledWith('pty1');
    expect(tm.tabs.some((candidate) => candidate.plugin?.instanceKey === 'shell-1')).toBe(false);
  });

  it('refuses to start a terminal outside a payload factory', () => {
    const { tm } = makeTabManagerWithManagers();
    let stashed: TabPluginResources | undefined;
    openPlugin(tm, (resources) => {
      stashed = resources;
      return { title: 'shell', payload: {} };
    });

    expect(() => stashed?.spawnTerminal({ cwd: '/repo' })).toThrow(/no longer available/);
  });

  it('adopts every terminal one factory started, not only the first', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: {} };
    });

    const tab = tm.tabs.find((candidate) => candidate.plugin?.instanceKey === 'shell-1')!;
    // A terminal left on the label it was spawned under belongs to no tab, so nothing would ever
    // release it — neither the per-tab walk nor a plugin disable.
    expect(managers.pty.adopt).toHaveBeenCalledWith('pty1', tab.label);
    expect(managers.pty.adopt).toHaveBeenCalledWith('pty2', tab.label);
  });

  it('runs the shell itself when no argv is named, rather than a command through it', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    tm.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh' });

    // `undefined` would reach `spawnPty`'s fallback and produce `-i -c ''` — an interactive shell
    // whose one command is the empty string.
    expect(managers.pty.spawn).toHaveBeenCalledWith(
      '', 'zsh', '', '/repo', undefined, undefined, undefined,
      { shell: '/bin/zsh', args: [] },
    );
  });

  it('refuses to start a terminal outside the project root, and starts nothing', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    // A terminal is a fully interactive shell, so the bound `openInEditor` puts on a plugin's file
    // path is the bound here too: `/etc` is nowhere inside `/repo`, so no process begins.
    expect(() => tm.spawnTerminal({ cwd: '/etc', shell: '/bin/zsh' })).toThrow(
      new TabPluginRejection('Cannot start a terminal in /etc: it is outside the project root /repo.'),
    );
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('refuses a directory that is inside the project root only as written', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    expect(() => tm.spawnTerminal({ cwd: '/repo/a/../../etc', shell: '/bin/zsh' })).toThrow(TabPluginRejection);
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('answers a terminal that cannot start as a rejection naming the directory', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    vi.mocked(managers.pty.spawn).mockImplementationOnce(() => {
      throw new Error('posix_spawnp failed.\n    at spawn (node-pty)');
    });

    // A rejection rather than a plain error: one directory the process cannot start in is a bad
    // request for one tab, and must not disable the plugin that owns every other shell.
    expect(() => tm.spawnTerminal({ cwd: '/repo/gone', shell: '/bin/zsh' })).toThrow(
      new TabPluginRejection('Cannot start a terminal in /repo/gone: posix_spawnp failed.'),
    );
  });

  it('leaves no tab behind when a factory asks for a terminal outside the project root', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    const before = tm.tabs.length;

    expect(() => openPlugin(tm, (resources) => {
      const terminal = resources.spawnTerminal({ cwd: '/root/.ssh', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: { ptyId: terminal.ptyId } };
    })).toThrow(/outside the project root/);

    expect(tm.tabs).toHaveLength(before);
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('starts a terminal whose working directory is inside the project root', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    tm.spawnTerminal({ cwd: '/repo/.janissary/workspace/bekir', shell: '/bin/zsh' });

    // A workspace clone is where the bundled shell plugin starts a workspaced tab's shell, so the
    // bound has to admit it.
    expect(managers.pty.spawn).toHaveBeenCalledWith(
      '', 'zsh', '', '/repo/.janissary/workspace/bekir', undefined, undefined, undefined,
      { shell: '/bin/zsh', args: [] },
    );
  });

  it('refuses a second terminal when an open tab already holds this instance key', () => {
    const { tm, managers } = makeTabManagerWithManagers();

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: {} };
    });
    const before = managers.pty.spawn.mock.calls.length;
    // Same instance key: the de-dupe at the top of `openPluginTab` focuses the open tab and returns,
    // so the factory never runs and no process is started for a tab that will not exist.
    openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/repo', shell: '/bin/zsh', args: [] });
      return { title: 'shell', payload: {} };
    });

    expect(tm.tabs.filter((candidate) => candidate.plugin?.instanceKey === 'shell-1')).toHaveLength(1);
    expect(managers.pty.spawn.mock.calls).toHaveLength(before);
  });

  it('openEditorTab bypasses de-dupe for a new-file view, allowing multiple untitled tabs', () => {
    const tm = makeTabManager();
    const path = '/test/untitled.md';
    tm.openEditorTab({ name: 'untitled.md', path, size: 'unknown', url: '/open/1', newFile: true });
    tm.openEditorTab({ name: 'untitled.md', path, size: 'unknown', url: '/open/2', newFile: true });
    expect(tm.tabs.length).toBe(3); // janus + two untitled.md tabs
  });

  it('closeTab clears the label\'s queue entry', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });
    tm.enqueue('second', 'queued command');
    expect(tm.queueFor('second')).toEqual(['queued command']);

    const index = tm.findIndex('second');
    tm.closeTab(index);

    expect(tm.queueFor('second')).toEqual([]);
  });

  it('closing a tab makes the removal visible to a state:dirty listener registered before the close', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });
    const index = tm.findIndex('second');

    let labelsAtEmit: string[] = [];
    const sub = messageBus.on('state', 'dirty', () => { labelsAtEmit = tm.tabs.map((t) => t.label); });

    tm.closeTab(index);
    sub.unsubscribe();

    expect(labelsAtEmit).not.toContain('second');
  });

  // Every other kind of session row belongs to a manager that announces its own release. A plain ssh
  // tab belongs to none, so the close itself is what tells the sessions list its row has gone.
  it('closing an ssh tab announces it on the sessions channel, with the row already gone', () => {
    const tm = makeTabManager();
    tm.tabs.push({
      ...tm.cur(), label: 'host', number: 2, view: 'harness',
      harness: { name: 'ssh', program: 'ssh', ptyId: 'p1', status: 'running', destination: 'host' },
    });

    let labelsAtEmit: string[] = [];
    const sub = messageBus.on('sessions', 'changed', () => { labelsAtEmit = tm.tabs.map((t) => t.label); });

    tm.closeTab(tm.findIndex('host'));
    sub.unsubscribe();

    expect(labelsAtEmit).toEqual(['janus']);
  });

  it('closing an ordinary tab announces nothing on the sessions channel', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });
    const changed = vi.fn();
    const sub = messageBus.on('sessions', 'changed', changed);

    tm.closeTab(tm.findIndex('second'));
    sub.unsubscribe();

    expect(changed).not.toHaveBeenCalled();
  });
});

describe('TabManager close completion', () => {
  it('userCloseTab hides a system record idempotently without discarding its queue or resources', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    const system = { ...tm.cur(), label: 'system', number: 2, systemShell: true as const };
    tm.tabs.push(system);
    tm.enqueue('system', 'echo retained');
    const labelsAtEmit: string[][] = [];
    const subscription = messageBus.on('state', 'dirty', () => {
      labelsAtEmit.push(tm.tabs.map((tab) => tab.label));
    });

    tm.userCloseTab(1);
    tm.userCloseTab(1);
    subscription.unsubscribe();

    expect(labelsAtEmit).toEqual([['janus', 'system']]);
    expect(tm.tabs[1]).toBe(system);
    expect(system.hidden).toBe(true);
    expect(tm.queueFor('system')).toEqual(['echo retained']);
    expect(managers.pty.closeTab).not.toHaveBeenCalled();
    expect(managers.schedule.delete).not.toHaveBeenCalled();
  });

  it('removes a tab immediately and resolves after its workspace release', async () => {
    vi.useFakeTimers();
    try {
      const { tm, managers } = makeTabManagerWithManagers();
      tm.tabs.push(makeTab('keeper', '#bbb', 2));
      const tab = { ...makeTab('workspace-tab', '#ccc', 2), workspaceDir: '/repo/clone', dock: 'left' as const };
      tm.tabs.push(tab);
      const release = Promise.withResolvers<void>();
      vi.mocked(managers.workspace.release).mockImplementation(() => release.promise);

      const index = tm.tabs.findIndex((candidate) => candidate.label === tab.label);
      expect(index).toBeGreaterThanOrEqual(0);
      const closing = tm.closeTab(index);
      expect(closing).toBeDefined();
      expect(tm.byLabel(tab.label)).toBeUndefined();
      vi.runOnlyPendingTimers();
      await Promise.resolve();
      expect(managers.workspace.release).toHaveBeenCalledWith('/repo/clone');

      release.resolve();
      await closing;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('TabManager markUnread', () => {
  it('keeps both pane selections read while hidden tabs become unread', () => {
    const tm = makeTabManager();
    tm.tabs.push(
      { ...tm.cur(), label: 'right', number: 2 },
      { ...tm.cur(), label: 'hidden', number: 3 },
    );
    tm.moveTabToOtherPane(1);

    tm.append('janus', { output: 'left visible' });
    tm.append('right', { output: 'right visible' });
    tm.append('hidden', { output: 'hidden' });

    expect(tm.tabs.find((tab) => tab.label === 'janus')?.hasUnread).toBeFalsy();
    expect(tm.tabs.find((tab) => tab.label === 'right')?.hasUnread).toBeFalsy();
    expect(tm.tabs.find((tab) => tab.label === 'hidden')?.hasUnread).toBe(true);
  });

  it('append does not mark a docked, non-active tab unread', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'notifications', number: 2, view: 'notifications' });
    tm.setDock(1, 'left');

    tm.append('notifications', { output: 'new line' });

    expect(tm.tabs.find((t) => t.label === 'notifications')?.hasUnread).toBeFalsy();
  });

  it('append still marks a non-docked, non-active tab unread', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });

    tm.append('second', { output: 'new line' });

    expect(tm.tabs.find((t) => t.label === 'second')?.hasUnread).toBe(true);
  });

  it('clearUnread drops a hidden tab\'s badge and ignores an unknown label', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });
    tm.markUnread('second');

    tm.clearUnread('second');
    tm.clearUnread('ghost');

    expect(tm.tabs.find((t) => t.label === 'second')?.hasUnread).toBe(false);
  });
});

describe('TabManager open and activation', () => {
  // The unread dwell resolves the tabs array when its interval is up, because a close maps every
  // surviving tab into a fresh object. This path replaces the array too, so a dwell begun here that
  // captured it would clear a detached copy and leave the live tab badged for good. The pair is split
  // across panes because `repairPaneSelections` only reaches the dwell once there is a split to
  // repair.
  it('clears the live tab\'s badge after a close replaces the array mid-dwell', () => {
    vi.useFakeTimers();
    try {
      const tm = makeTabManager();
      tm.tabs.push({ ...tm.cur(), label: 'second', number: 2, pane: 'right' });
      tm.tabs[1].hasUnread = true;

      tm.applyOpenResult({ tabs: [...tm.tabs], activeTab: 1 });
      expect(tm.tabs[tm.activeTab].label).toBe('second');

      // What `removeTabAt` does on a close: every surviving tab becomes a new object.
      tm.tabs = tm.tabs.map((t) => ({ ...t }));

      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(tm.tabs[1].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it('drops a pending unread dwell on dispose', () => {
    vi.useFakeTimers();
    try {
      const tm = makeTabManager();
      tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });
      tm.tabs[1].hasUnread = true;
      tm.setActiveTab(1);

      // The release `Controller.shutdown` reaches through `MANAGER_DISPOSE_ORDER`.
      tm.dispose();
      vi.advanceTimersByTime(UNREAD_DWELL_MS * 2);

      expect(tm.tabs[1].hasUnread).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
  // The same shape, on a strip with no split — which is where `open` had no dwell at all, because
  // `repairPaneSelections` returned before reaching one. A badge that never comes off here is a badge
  // the user cannot clear by looking at the tab.
  it('dwells the badge of a tab an open activates in a strip with no split', () => {
    vi.useFakeTimers();
    try {
      const tm = makeTabManager();
      tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });
      tm.tabs[1].hasUnread = true;

      tm.applyOpenResult({ tabs: [...tm.tabs], activeTab: 1 });

      expect(tm.tabs[1].hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(tm.tabs[1].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('TabManager insertTabInGroup', () => {
  // A background launch inserts into the caller's group without activating the new tab, so a user
  // viewing a later group must stay on the tab they were looking at.
  it('keeps the active tab when a tab joins an earlier group', () => {
    const tm = makeTabManager();
    tm.tabs.push(makeTab('later', '#bbb', 2, [], [], undefined, 2));
    tm.setActiveTab(1);

    tm.insertTabInGroup(makeTab('child', '#ccc', 0, [], [], undefined, tm.tabs[0].group));

    expect(tm.tabs.map((tab) => tab.label)).toEqual(['janus', 'child', 'later']);
    expect(tm.cur().label).toBe('later');
  });
});

describe('TabManager split panes', () => {
  it('creates a split, swaps focused selections across panes, and clears unread', () => {
    vi.useFakeTimers();
    try {
      const tm = makeTabManager();
      tm.tabs.push(
        { ...tm.cur(), label: 'second', number: 2 },
        { ...tm.cur(), label: 'third', number: 3 },
      );
      tm.setActiveTab(1);
      tm.setActiveTab(2);
      tm.moveTabToOtherPane(2);
      expect(tm.tabs[tm.activeTab].label).toBe('third');
      expect(tm.secondaryTabLabel).toBe('second');

      tm.tabs[1].hasUnread = true;
      tm.tabs[2].hasUnread = true;
      tm.setActiveTab(1);
      expect(tm.tabs[tm.activeTab].label).toBe('second');
      expect(tm.secondaryTabLabel).toBe('third');
      // The tab that became active is being visited, so its badge waits out the dwell; the tab left
      // showing in the other pane is on screen without being visited, so its badge goes at once.
      expect(tm.tabs[1].hasUnread).toBe(true);
      expect(tm.tabs[2].hasUnread).toBe(false);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(tm.tabs[1].hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('new center tabs inherit the focused pane', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'right', number: 2 });
    tm.moveTabToOtherPane(1);
    tm.openEditorTab({ name: 'file.ts', path: '/test/file.ts', size: '1 KB', url: '/open/1' });
    expect(tm.cur().pane).toBe('right');
    expect(tm.secondaryTabLabel).toBe('janus');
  });

  it('closing or docking the last member collapses and normalizes the split', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'right', number: 2 });
    tm.moveTabToOtherPane(1);
    tm.closeTab(1);
    expect(tm.secondaryTabLabel).toBeUndefined();
    expect(tm.tabs.every((tab) => tab.pane === undefined)).toBe(true);

    tm.tabs.push({ ...tm.cur(), label: 'right-again', number: 2 });
    tm.moveTabToOtherPane(1);
    tm.setDock(1, 'right');
    expect(tm.secondaryTabLabel).toBeUndefined();
    expect(tm.tabs.filter((tab) => !tab.dock).every((tab) => tab.pane === undefined)).toBe(true);
  });
});

describe('TabManager focus history', () => {
  it('closing the active tab restores the tab active immediately before it, not just the adjacent slot', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'bob', number: 2 }, { ...tm.cur(), label: 'carol', number: 3 });
    tm.setActiveTab(1); // -> bob (from janus)
    tm.setActiveTab(2); // -> carol (from bob)
    tm.setActiveTab(0); // -> janus (from carol)
    tm.setActiveTab(1); // -> bob (from janus)
    expect(tm.activeTab).toBe(1);

    tm.closeTab(1); // close bob, the active tab

    // The tab that slides into bob's old slot is carol, but janus was actually focused right
    // before bob — that's what should be restored.
    expect(tm.tabs[tm.activeTab].label).toBe('janus');
  });

  it('opening a new editor tab and closing it immediately returns focus to the previously active tab', () => {
    const tm = makeTabManager();
    tm.openEditorTab({ name: 'file.ts', path: '/test/file.ts', size: '1 KB', url: '/open/1' });
    const editorIndex = tm.activeTab;
    expect(tm.tabs[editorIndex].editor?.path).toBe('/test/file.ts');

    tm.closeTab(editorIndex);

    expect(tm.tabs[tm.activeTab].label).toBe('janus');
  });

  it('closing the active tab with no recorded focus history falls back to clamping to a valid index', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'second', number: 2 });
    tm.activeTab = 1; // bypasses setActiveTab, so nothing is recorded

    expect(() => tm.closeTab(1)).not.toThrow();
    expect(tm.tabs[tm.activeTab].label).toBe('janus');
  });
});

describe('TabManager mostRecentFileNavigatorLabel', () => {
  it('returns the most-recently-left file-navigator tab from the focus history', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'files1', number: 2, view: 'files' });
    tm.setActiveTab(1); // -> files1 (records leaving janus)
    tm.setActiveTab(0); // -> janus (records leaving files1)

    expect(tm.mostRecentFileNavigatorLabel()).toBe('files1');
  });

  it('returns a docked file-navigator tab rather than skipping it (unlike popFocusHistory)', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'files1', number: 2, view: 'files' });
    tm.setActiveTab(1); // -> files1
    tm.setActiveTab(0); // -> janus (files1 now in focus history)
    tm.setDock(1, 'left'); // files1 becomes docked

    expect(tm.mostRecentFileNavigatorLabel()).toBe('files1');
  });

  it('does not mutate the focus history (repeated calls return the same label)', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'files1', number: 2, view: 'files' });
    tm.setActiveTab(1);
    tm.setActiveTab(0);

    expect(tm.mostRecentFileNavigatorLabel()).toBe('files1');
    expect(tm.mostRecentFileNavigatorLabel()).toBe('files1');
  });

  it('falls back to the first file-navigator tab in tab order when none is in the focus history', () => {
    const tm = makeTabManager();
    tm.tabs.push(
      { ...tm.cur(), label: 'files1', number: 2, view: 'files' },
      { ...tm.cur(), label: 'files2', number: 3, view: 'files' },
    );
    // Never focused either files tab, so neither is in the focus history.
    expect(tm.mostRecentFileNavigatorLabel()).toBe('files1');
  });

  it('returns undefined when no file-navigator tab exists', () => {
    const tm = makeTabManager();
    tm.tabs.push({ ...tm.cur(), label: 'bob', number: 2 });

    expect(tm.mostRecentFileNavigatorLabel()).toBeUndefined();
  });
});

describe('TabManager renameTab for editor tabs', () => {
  it('renaming a not-yet-saved new-file editor updates its pending basename literally (no extension appended)', () => {
    const tm = makeTabManager();
    tm.openEditorTab({ name: 'untitled.md', path: '/test/untitled.md', size: 'unknown', url: '/open/1', newFile: true });
    const index = tm.activeTab;

    tm.renameTab(index, 'notes');

    const tab = tm.tabs[index];
    expect(tab.editor?.name).toBe('notes');
    expect(tab.editor?.path).toBe('/test/notes');
    expect(tab.title).toBe('notes');
  });

  it('renaming a saved new-file editor renames the file on disk and retargets the editor', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-rename-'));
    const filePath = path.join(dir, 'untitled.md');
    writeFileSync(filePath, 'content');
    const tm = makeTabManager();
    tm.openEditorTab({ name: 'untitled.md', path: filePath, size: '7 B', url: '/open/1', newFile: true });
    const index = tm.activeTab;
    tm.tabs[index].editor!.newFile = false; // simulate a completed save

    tm.renameTab(index, 'final');

    const newPath = path.join(dir, 'final');
    const tab = tm.tabs[index];
    expect(existsSync(newPath)).toBe(true);
    expect(existsSync(filePath)).toBe(false);
    expect(tab.editor?.path).toBe(newPath);
    expect(tab.editor?.name).toBe('final');
    expect(tab.title).toBe('final');
  });

  it('renaming a normal editor tab renames the file on disk and retargets the editor', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-rename-'));
    const filePath = path.join(dir, 'existing.ts');
    writeFileSync(filePath, 'content');
    const tm = makeTabManager();
    const originalUrl = tm.registerFile(filePath);
    tm.openEditorTab({ name: 'existing.ts', path: filePath, size: '7 B', url: originalUrl });
    const index = tm.activeTab;

    tm.renameTab(index, 'aliased');

    const newPath = path.join(dir, 'aliased');
    const tab = tm.tabs[index];
    expect(existsSync(newPath)).toBe(true);
    expect(existsSync(filePath)).toBe(false);
    expect(tab.editor?.path).toBe(newPath);
    expect(tab.editor?.name).toBe('aliased');
    expect(tab.title).toBe('aliased');
    expect(tm.openFilePath(originalUrl.slice('/open/'.length))).toBeUndefined();
    expect(tm.openFilePath(tab.editor!.url.slice('/open/'.length))).toBe(newPath);
  });

  it('renaming a shell tab still sets an alias only', () => {
    const tm = makeTabManager();
    tm.renameTab(0, 'newlabel');
    expect(tm.tabs[0].title).toBe('newlabel');
  });

  it('renaming a shell tab allows up to 50 characters, independent of tabNameMaxLength', () => {
    const tm = makeTabManager();
    tm.renameTab(0, 'a'.repeat(60));
    expect(tm.tabs[0].title).toBe('a'.repeat(50));
  });

  it('renaming an editor tab allows a file name up to 50 characters, independent of tabNameMaxLength', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-rename-'));
    const filePath = path.join(dir, 'existing.ts');
    writeFileSync(filePath, 'content');
    const tm = makeTabManager();
    tm.openEditorTab({ name: 'existing.ts', path: filePath, size: '7 B', url: '/open/1' });
    const index = tm.activeTab;

    tm.renameTab(index, 'a'.repeat(60));

    const tab = tm.tabs[index];
    expect(tab.editor?.name).toBe('a'.repeat(50));
  });
});

describe('TabManager retargetEditorTab', () => {
  it('updates the matching editor tab\'s path, name, url, and title, and rewatches at the new path', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    const originalUrl = tm.registerFile('/tree/notes.txt');
    tm.openEditorTab({ name: 'notes.txt', path: '/tree/notes.txt', size: '2 B', url: originalUrl });
    const index = tm.activeTab;
    const label = tm.tabs[index].label;

    tm.retargetEditorTab('/tree/notes.txt', '/tree/renamed.txt');

    const tab = tm.tabs[index];
    expect(tab.editor?.path).toBe('/tree/renamed.txt');
    expect(tab.editor?.name).toBe('renamed.txt');
    expect(tm.openFilePath(originalUrl.slice('/open/'.length))).toBeUndefined();
    expect(tm.openFilePath(tab.editor!.url.slice('/open/'.length))).toBe('/tree/renamed.txt');
    expect(tab.title).toBe('renamed.txt');
    expect(managers.editorWatch.watch).toHaveBeenCalledWith(label, '/tree/renamed.txt');
  });

  it('is a no-op when no open editor tab matches the old path', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    tm.openEditorTab({ name: 'notes.txt', path: '/tree/notes.txt', size: '2 B', url: '/open/1' });
    const index = tm.activeTab;
    (managers.editorWatch.watch as ReturnType<typeof vi.fn>).mockClear();

    tm.retargetEditorTab('/tree/other.txt', '/tree/renamed.txt');

    const tab = tm.tabs[index];
    expect(tab.editor?.path).toBe('/tree/notes.txt');
    expect(managers.editorWatch.watch).not.toHaveBeenCalled();
  });

  it('retargets editors inside a moved directory without matching path-prefix siblings', () => {
    const { tm, managers } = makeTabManagerWithManagers();
    tm.openEditorTab({ name: 'notes.txt', path: '/tree/src/notes.txt', size: '2 B', url: '/open/1' });
    tm.openEditorTab({ name: 'index.ts', path: '/tree/src-old/index.ts', size: '2 B', url: '/open/2' });
    const nestedEditor = tm.tabs[tm.activeTab - 1]!;
    const siblingEditor = tm.tabs[tm.activeTab]!;
    (managers.editorWatch.watch as ReturnType<typeof vi.fn>).mockClear();

    tm.retargetEditorTab('/tree/src', '/tree/lib');

    expect(nestedEditor.editor?.path).toBe('/tree/lib/notes.txt');
    expect(nestedEditor.editor?.name).toBe('notes.txt');
    expect(siblingEditor.editor?.path).toBe('/tree/src-old/index.ts');
    expect(managers.editorWatch.watch).toHaveBeenCalledTimes(1);
    expect(managers.editorWatch.watch).toHaveBeenCalledWith(nestedEditor.label, '/tree/lib/notes.txt');
  });
});

describe('plugin-owned field writes', () => {
  const plugin = {
    id: 'fixture', instanceKey: 'k', schemaVersion: 1, payload: {}, fileRefs: [], sourceLabel: 'janus',
  };

  it('setPluginBusy writes the plugin busy dot and broadcasts the change', () => {
    const tm = makeTabManager();
    const tab = { ...makeTab('plugin-tab', '#abc'), plugin: { ...plugin } };
    tm.tabs.push(tab);
    const emit = vi.spyOn(messageBus, 'emit');

    tm.setPluginBusy(tab, true);

    expect(tab.plugin.busy).toBe(true);
    expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });
    emit.mockRestore();
  });

  it('setPluginBusy ignores a tab without a plugin record', () => {
    const tm = makeTabManager();
    const tab = makeTab('plain', '#abc');
    const emit = vi.spyOn(messageBus, 'emit');

    tm.setPluginBusy(tab, true);

    expect(emit).not.toHaveBeenCalled();
    emit.mockRestore();
  });

  it('setPageSnapshot writes text and a fresh timestamp without broadcasting', () => {
    const tm = makeTabManager();
    const tab = makeTab('plugin-tab', '#abc');
    tm.tabs.push(tab);
    const emit = vi.spyOn(messageBus, 'emit');
    const before = Date.now();

    tm.setPageSnapshot(tab, 'visible');

    expect(tab.pageSnapshot).toMatchObject({ text: 'visible' });
    expect(tab.pageSnapshot?.capturedAt).toBeGreaterThanOrEqual(before);
    expect(emit).not.toHaveBeenCalled();
    emit.mockRestore();
  });
});
