import { describe, it, expect, vi } from 'vitest';
import { closeTabResources } from './cleanup.js';
import { makeTab } from './index.js';
import { tabRuntime } from './runtime.js';
import { messageBus } from '../bus.js';
import { MANAGER_TAB_RELEASE, type Managers } from '../managers.js';

function makeManagers(): Managers {
  return {
    workspace: { release: vi.fn(), cancel: vi.fn() },
    shell: { closeTab: vi.fn() },
    acp: { closeTab: vi.fn() },
    browser: { closeTab: vi.fn() },
    pty: { closeTab: vi.fn() },
    harness: { closeTab: vi.fn() },
    terminalRuntime: { closeTab: vi.fn() },
    shellTranscript: { closeTab: vi.fn() },
    tab: { deleteBusy: vi.fn() },
    fileNavigator: { closeTab: vi.fn() },
    editorWatch: { closeTab: vi.fn() },
    schedule: { closeTab: vi.fn() },
    questions: { closeTab: vi.fn() },
    plugins: { closeTab: vi.fn() },
    database: { forgetTab: vi.fn(), closeTab: vi.fn(), closeAll: vi.fn() },
    remote: { closeTab: vi.fn() },
    mcp: { closeTab: vi.fn() },
    communication: { closeTab: vi.fn() },
    command: { closeTab: vi.fn() },
  } as unknown as Managers;
}

describe('closeTabResources', () => {
  it('cancels a pending editor commit flash when its tab closes', async () => {
    vi.useFakeTimers();
    try {
      const tab = makeTab('editor', 'red');
      const reset = vi.fn();
      const runtime = tabRuntime(tab);
      runtime.editorCommit = { resetTimer: setTimeout(reset, 3000) };

      await closeTabResources(tab, makeManagers(), new Map());
      vi.advanceTimersByTime(3000);

      expect(reset).not.toHaveBeenCalled();
      expect(runtime.editorCommit).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes every per-tab resource keyed by the tab label', () => {
    const tab = makeTab('main', 'red');
    const managers = makeManagers();

    closeTabResources(tab, managers, new Map());

    expect(managers.shell.closeTab).toHaveBeenCalledWith('main');
    expect(managers.acp.closeTab).toHaveBeenCalledWith('main');
    expect(managers.browser.closeTab).toHaveBeenCalledWith('main');
    expect(managers.pty.closeTab).toHaveBeenCalledWith('main');
    expect(managers.terminalRuntime.closeTab).toHaveBeenCalledWith('main');
    expect(managers.harness.closeTab).toHaveBeenCalledWith('main');
    expect(managers.shellTranscript.closeTab).toHaveBeenCalledWith('main');
    expect(managers.fileNavigator.closeTab).toHaveBeenCalledWith('main');
    expect(managers.editorWatch.closeTab).toHaveBeenCalledWith('main');
    expect(managers.schedule.closeTab).toHaveBeenCalledWith('main');
    expect(managers.questions.closeTab).toHaveBeenCalledWith('main');
    expect(managers.plugins.closeTab).toHaveBeenCalledWith('main');
    expect(managers.database.closeTab).toHaveBeenCalledWith('main');
    expect(managers.mcp.closeTab).toHaveBeenCalledWith('main');
  });

  it('walks exactly the declared release list, skipping the stated exceptions', () => {
    const tab = makeTab('main', 'red');
    const visited: string[] = [];
    const managers = makeManagers();
    for (const name of MANAGER_TAB_RELEASE) {
      if (name === 'remote' && !tab.remote) continue;
      const walk = managers[name].closeTab as ReturnType<typeof vi.fn>;
      walk.mockImplementation((_label: string) => { visited.push(name); });
    }
    for (const name of ['monitor', 'connection', 'profile', 'ssh', 'openFile', 'gitSync', 'conversations', 'workspace']) {
      (managers as unknown as Record<string, unknown>)[name] = undefined;
    }

    closeTabResources(tab, managers, new Map());

    expect(visited).toEqual([...MANAGER_TAB_RELEASE].filter((name) => name !== 'remote'));
  });

  it('releases the remote channel only when the closed tab carries the remote payload', () => {
    const managers = makeManagers();
    closeTabResources(makeTab('main', 'red'), managers, new Map());
    expect(managers.remote.closeTab).not.toHaveBeenCalled();

    const remote = { ...makeTab('claude', 'red'), remote: { address: 'devbox', host: 'devbox' } };
    closeTabResources(remote, managers, new Map());
    expect(managers.remote.closeTab).toHaveBeenCalledWith('claude');
  });

  it('removes the workspace clone in the background only when the tab has one', async () => {
    const managers = makeManagers();
    closeTabResources(makeTab('main', 'red'), managers, new Map());

    const workspaced = { ...makeTab('ws', 'red'), workspaceDir: '/tmp/ws-main' };
    closeTabResources(workspaced, managers, new Map());
    // Deferred off the synchronous close path so the rmSync of the clone can't freeze the UI.
    expect(managers.workspace.release).not.toHaveBeenCalled();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(managers.workspace.release).toHaveBeenCalledTimes(1);
    expect(managers.workspace.release).toHaveBeenCalledWith('/tmp/ws-main');
  });

  it('cancels an in-flight clone immediately when closing a still-provisioning tab', () => {
    const managers = makeManagers();
    const workspaced = { ...makeTab('ws', 'red'), label: 'ws', workspaceDir: '/tmp/ws-provisioning' };

    closeTabResources(workspaced, managers, new Map());

    expect(managers.workspace.cancel).toHaveBeenCalledWith('ws');
  });

  // The regression this guards: a remote tab's clone lives on the other host, so storing its path
  // in `workspaceDir` would point a local recursive delete at a path that means something else
  // entirely on this machine. A remote tab leaves that field unset, and closing it must delete
  // nothing locally.
  it('schedules no local workspace removal when closing a remote tab', async () => {
    const managers = makeManagers();
    const remote = {
      ...makeTab('claude', 'red'),
      label: 'claude',
      remote: { address: 'devbox:/srv/proj', host: 'devbox' },
    };

    closeTabResources(remote, managers, new Map());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(managers.workspace.release).not.toHaveBeenCalled();
    expect(managers.workspace.cancel).not.toHaveBeenCalled();
  });

  it('still removes a local workspaced tab\'s clone alongside remote tabs', async () => {
    const managers = makeManagers();
    const remote = { ...makeTab('claude', 'red'), workspaceDir: undefined };
    const local = { ...makeTab('ws', 'red'), workspaceDir: '/tmp/ws-local' };

    closeTabResources(remote, managers, new Map());
    closeTabResources(local, managers, new Map());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(managers.workspace.release).toHaveBeenCalledTimes(1);
    expect(managers.workspace.release).toHaveBeenCalledWith('/tmp/ws-local');
  });

  it('does not cancel anything for a tab with no workspace', () => {
    const managers = makeManagers();

    closeTabResources(makeTab('main', 'red'), managers, new Map());

    expect(managers.workspace.cancel).not.toHaveBeenCalled();
  });

  // SQLite connections are global and close at shutdown; a tab's release only drops its attributions.
  it('never closes every database connection', () => {
    const managers = makeManagers();
    closeTabResources(makeTab('main', 'red'), managers, new Map());
    expect(managers.database.closeTab).toHaveBeenCalledWith('main');
    expect(managers.database.closeAll).not.toHaveBeenCalled();
  });

  it('emits a tab:removed transcript event', () => {
    const managers = makeManagers();
    const emitSpy = vi.spyOn(messageBus, 'emit');

    closeTabResources(makeTab('main', 'red'), managers, new Map());

    expect(emitSpy).toHaveBeenCalledWith('transcript', { type: 'tab:removed', tabLabel: 'main' });
    emitSpy.mockRestore();
  });

  it('drops every plugin-owned reference and leaves unrelated references', () => {
    const managers = makeManagers();
    const tab = {
      ...makeTab('video', 'red'),
      plugin: {
        id: 'video', instanceKey: '/tmp/clip.mp4', schemaVersion: 1,
        payload: {}, fileRefs: ['video', 'poster'], sourceLabel: 'main',
      },
    };
    const openFiles = new Map([
      ['video', '/tmp/clip.mp4'], ['poster', '/tmp/poster.png'], ['keep', '/tmp/keep.txt'],
    ]);

    closeTabResources(tab, managers, openFiles);

    expect([...openFiles]).toEqual([['keep', '/tmp/keep.txt']]);
  });

  it('leaves unrelated open-file entries untouched for a plain tab', () => {
    const managers = makeManagers();
    const openFiles = new Map([['keep', '/tmp/keep.png']]);

    closeTabResources(makeTab('main', 'red'), managers, openFiles);

    expect(openFiles.has('keep')).toBe(true);
  });

  it('drops an editor-owned reference and leaves unrelated references', () => {
    const managers = makeManagers();
    const tab = {
      ...makeTab('notes.txt', 'red'),
      editor: { name: 'notes.txt', path: '/tmp/notes.txt', size: '1 B', url: '/open/editor' },
    };
    const openFiles = new Map([['editor', '/tmp/notes.txt'], ['keep', '/tmp/keep.txt']]);

    closeTabResources(tab, managers, openFiles);

    expect([...openFiles]).toEqual([['keep', '/tmp/keep.txt']]);
  });

  it('drops the current reference after an editor has been retargeted', () => {
    const managers = makeManagers();
    const tab = {
      ...makeTab('untitled-2.md', 'red'),
      editor: { name: 'untitled-2.md', path: '/tmp/untitled-2.md', size: '5 B', url: '/open/current' },
    };
    const openFiles = new Map([['current', '/tmp/untitled-2.md'], ['keep', '/tmp/keep.txt']]);

    closeTabResources(tab, managers, openFiles);

    expect([...openFiles]).toEqual([['keep', '/tmp/keep.txt']]);
  });

  it('continues releasing resources and file references after an early manager fails', async () => {
    const managers = makeManagers();
    const failure = new Error('shell release failed');
    vi.mocked(managers.shell.closeTab).mockImplementation(() => { throw failure; });
    const tab = {
      ...makeTab('video', 'red'),
      plugin: {
        id: 'video', instanceKey: '/tmp/clip.mp4', schemaVersion: 1,
        payload: {}, fileRefs: ['video'], sourceLabel: 'main',
      },
    };
    const openFiles = new Map([['video', '/tmp/clip.mp4'], ['keep', '/tmp/keep.txt']]);

    const closing = closeTabResources(tab, managers, openFiles);

    expect(managers.acp.closeTab).toHaveBeenCalledWith('video');
    expect(managers.tab.deleteBusy).toHaveBeenCalledWith('video');
    expect([...openFiles]).toEqual([['keep', '/tmp/keep.txt']]);
    await expect(closing).rejects.toMatchObject({ errors: [failure] });
  });

  it('aggregates transcript-listener and deferred workspace-release failures', async () => {
    const managers = makeManagers();
    const listenerFailure = new Error('transcript listener failed');
    const workspaceFailure = new Error('workspace release failed');
    vi.mocked(managers.workspace.release).mockRejectedValue(workspaceFailure);
    const subscription = messageBus.on('transcript', 'tab:removed', () => { throw listenerFailure; });
    const tab = { ...makeTab('ws', 'red'), workspaceDir: '/tmp/ws-main' };
    const openFiles = new Map([['keep', '/tmp/keep.txt']]);

    try {
      const closing = closeTabResources(tab, managers, openFiles);
      await expect(closing).rejects.toMatchObject({ errors: [listenerFailure, workspaceFailure] });
    } finally {
      subscription.unsubscribe();
    }

    expect(managers.acp.closeTab).toHaveBeenCalledWith('ws');
    expect([...openFiles]).toEqual([['keep', '/tmp/keep.txt']]);
  });
});
