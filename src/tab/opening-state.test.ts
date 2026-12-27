import { describe, it, expect, vi } from 'vitest';
import { TabManager } from './manager.js';
import type { PluginTabRequest } from './openers.js';
import type { Managers } from '../managers.js';
import { agentNames } from '../agent/names.js';
import { seedRootTab } from './root-tab-test-fixture.js';

function pluginTabRequest(overrides: Partial<PluginTabRequest> = {}): PluginTabRequest {
  return {
    pluginId: 'fixture',
    labelPrefix: 'fixture',
    instanceKey: 'one',
    schemaVersion: 1,
    sourceLabel: 'janus',
    factory: () => ({ title: 'fixture', payload: {} }),
    ...overrides,
  };
}

function openPlugin(
  tm: TabManager, factory: PluginTabRequest['factory'], overrides: Partial<PluginTabRequest> = {},
): void {
  tm.openPluginTab(pluginTabRequest({ ...overrides, factory }));
}

function makeTabManager(extra: Record<string, unknown> = {}): TabManager {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers);
  Object.assign(managers, {
    workspace: { remove: vi.fn(), cancel: vi.fn() },
    shell: { close: vi.fn() },
    acp: { close: vi.fn() },
    browser: { closeTab: vi.fn() },
    pty: { closeTab: vi.fn() },
    fileNavigator: { closeTab: vi.fn() },
    editorWatch: { closeTab: vi.fn(), watch: vi.fn() },
    schedule: { delete: vi.fn() },
    questions: { cancelTab: vi.fn(), pendingFor: vi.fn() },
    database: { forgetTab: vi.fn(), closeAll: vi.fn() },
    ...extra,
  } as unknown as Managers);
  return managers.tab;
}

describe('TabOpeningState.openPluginTab', () => {
  const openClip = (tm: TabManager, factory = vi.fn((registerFile: (path: string) => string) => ({
    title: 'clip.mp4',
    payload: { path: '/tmp/clip.mp4', url: registerFile('/tmp/clip.mp4') },
  }))) => {
    openPlugin(tm, (resources) => factory(resources.registerFile), {
      pluginId: 'video', labelPrefix: 'video', instanceKey: '/tmp/clip.mp4',
    });
    return factory;
  };

  it('adds a generic plugin tab and makes it active', () => {
    const tm = makeTabManager();
    const before = tm.tabs.length;

    openClip(tm);

    expect(tm.tabs.length).toBe(before + 1);
    expect(tm.activeTab).toBe(tm.tabs.length - 1);
    expect(tm.tabs[tm.activeTab].plugin).toMatchObject({
      id: 'video', instanceKey: '/tmp/clip.mp4', schemaVersion: 1,
      payload: { path: '/tmp/clip.mp4' }, sourceLabel: 'janus',
    });
    expect(tm.openFiles).toHaveLength(1);
  });

  it('places a launched plugin tab into a named group and reuses its identity', () => {
    const tm = makeTabManager();
    seedRootTab(tm);
    const openShell = (instanceKey: string, group: string) => openPlugin(
      tm, () => ({ title: 'shell', payload: {} }),
      {
        pluginId: 'shell', labelPrefix: 'shell', instanceKey,
        preset: { label: instanceKey, group },
      },
    );

    openShell('shell-review', 'Review');
    openShell('shell-review-2', 'review');

    expect(tm.tabs.filter((tab) => tab.group === 2).map((tab) => [tab.groupName, tab.groupColor]))
      .toEqual([['Review', tm.tabs[1].groupColor], ['Review', tm.tabs[1].groupColor]]);
  });

  it('adopts a remote terminal without treating its workspace as a local clone', () => {
    const channel = {};
    const registerRemotePty = vi.fn(() => 'remote-pty-1');
    const tm = makeTabManager({
      remote: { workspaceOf: vi.fn(() => '/remote/workspace'), get: vi.fn(() => channel) },
      pty: {
        registerRemotePty, spawnDimensions: () => ({ cols: 80, rows: 24 }), isRunning: () => true,
        adopt: vi.fn(),
      },
      plugins: { declarations: [] },
    });
    openPlugin(tm, (resources) => {
      resources.spawnTerminal({
        cwd: '/remote/workspace/src', workspace: { dir: '/remote/workspace', offline: false },
        zshHooks: { nonce: 'a'.repeat(32) },
      });
      return { title: 'shell', payload: {} };
    }, {
      instanceKey: 'remote-shell',
      preset: {
        label: 'remote-shell', remote: { address: 'dev@example.test', host: 'example.test' },
        workspace: { dir: '/remote/workspace', offline: true },
        recordedPtyId: 'rpty-adopted',
      },
    });

    expect(tm.tabs[tm.activeTab].remote).toEqual({ address: 'dev@example.test', host: 'example.test' });
    expect(tm.tabs[tm.activeTab].workspaceDir).toBeUndefined();
    expect(registerRemotePty).toHaveBeenCalledWith('remote-shell', channel, expect.objectContaining({
      cwd: '/remote/workspace/src', offline: false, shell: { nonce: 'a'.repeat(32) },
    }), 'rpty-adopted');
    expect(tm.tabs[tm.activeTab].runtime?.cwd).toBe('/remote/workspace/src');
  });

  it('routes a terminal confined to a projected child source\'s clone over its channel', () => {
    const channel = {};
    const registerRemotePty = vi.fn(() => 'remote-pty-2');
    const tm = makeTabManager({
      remote: {
        workspaceOf: vi.fn(() => '/remote/workspace'),
        projectedChildOf: vi.fn((label: string) => (
          label === 'child-1' ? { processId: 'run-1', label, directory: '/remote/run-1' } : undefined
        )),
        get: vi.fn(() => channel),
      },
      pty: {
        registerRemotePty, spawnDimensions: () => ({ cols: 80, rows: 24 }), isRunning: () => true,
        adopt: vi.fn(),
      },
      plugins: { declarations: [] },
    });
    tm.tabs.push({ label: 'child-1', remote: { address: 'dev@example.test', host: 'example.test' } } as never);

    openPlugin(tm, (resources) => {
      resources.spawnTerminal({
        cwd: '/remote/run-1', workspace: { dir: '/remote/run-1', offline: false },
        zshHooks: { nonce: 'a'.repeat(32) },
      });
      return { title: 'shell', payload: {} };
    }, {
      instanceKey: 'remote-shell',
      sourceLabel: 'child-1',
      preset: {
        label: 'remote-shell', remote: { address: 'dev@example.test', host: 'example.test' },
      },
    });

    expect(registerRemotePty).toHaveBeenCalledWith('remote-shell', channel, expect.objectContaining({
      cwd: '/remote/run-1',
    }));
    expect(tm.tabs[tm.activeTab].runtime?.cwd).toBe('/remote/run-1');
  });

  it('refuses a remote workspace when opening without a preset label', () => {
    const tm = makeTabManager({ remote: { workspaceOf: vi.fn(() => '/remote/workspace') } });
    tm.tabs.push({ label: 'remote-shell', remote: { address: 'dev@example.test', host: 'example.test' } } as never);

    expect(() => openPlugin(tm, (resources) => {
      resources.spawnTerminal({ cwd: '/remote/workspace', workspace: { dir: '/remote/workspace' } });
      return { title: 'shell', payload: {} };
    }, { sourceLabel: 'remote-shell' })).toThrow('Cannot confine a terminal to /remote/workspace');
  });

  it('deduplicates before running the payload factory or registering another file', () => {
    const tm = makeTabManager();
    openClip(tm);
    const opened = tm.tabs.length;
    tm.setActiveTab(0);
    const duplicateFactory = vi.fn(() => ({ title: 'wrong', payload: {} }));

    openClip(tm, duplicateFactory);

    expect(tm.tabs.length).toBe(opened);
    expect(tm.tabs[tm.activeTab].plugin?.instanceKey).toBe('/tmp/clip.mp4');
    expect(duplicateFactory).not.toHaveBeenCalled();
    expect(tm.openFiles).toHaveLength(1);
  });

  it('revokes a retained resource registrar after the synchronous factory returns', () => {
    const tm = makeTabManager();
    let registerFile: ((path: string) => string) | undefined;
    openPlugin(tm, (resources) => {
      registerFile = resources.registerFile;
      return { title: 'one', payload: {} };
    });

    expect(() => registerFile?.('/tmp/late.fixture'))
      .toThrow('plugin tab resources are no longer available');
    expect(tm.openFiles).toHaveLength(0);
  });

  it('names an agent-named tab past every pool name a sessions row still holds', () => {
    const [free, ...held] = agentNames;
    const view = vi.fn(() => held.map((label) => ({ label, kind: 'shell', state: 'detached', host: 'box' })));
    const tm = makeTabManager({ sessions: { view } });

    openPlugin(tm, () => ({ title: 'shell', payload: {} }), {
      pluginId: 'shell', labelPrefix: 'shell', instanceKey: 'shell-1', agentNamed: true,
    });

    expect(view).toHaveBeenCalledOnce();
    expect(tm.tabs[tm.activeTab].label).toBe(free);
  });
});

describe('TabOpeningState.openEditorTab', () => {
  it('releases a duplicate open registration and retains the existing editor reference', () => {
    const tm = makeTabManager();
    const path = '/tmp/notes.txt';
    const existingUrl = tm.registerFile(path);
    tm.openEditorTab({ name: 'notes.txt', path, size: '1 B', url: existingUrl });
    const duplicateUrl = tm.registerFile(path);

    tm.openEditorTab({ name: 'notes.txt', path, size: '1 B', url: duplicateUrl });

    expect(tm.openFiles).toHaveLength(1);
    expect(tm.openFilePath(existingUrl.slice('/open/'.length))).toBe(path);
    expect(tm.openFilePath(duplicateUrl.slice('/open/'.length))).toBeUndefined();
  });
});
