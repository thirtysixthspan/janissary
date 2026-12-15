import { act, renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { StateEvent } from '@shared/protocol';
import { DEFAULT_ACTIVE_TAB_NAME_MAX_LENGTH, DEFAULT_CLIPBOARD_HISTORY_MAX_ENTRIES, DEFAULT_TAB_NAME_MAX_LENGTH } from '@shared/shared/config-defaults';
import { useAppSettings, useServerState } from './useServerState';

type StateListener = Parameters<Parameters<typeof useServerState>[0]['onState']>[0];

const makeClient = () => {
  let listener: StateListener | undefined;
  return {
    onState: vi.fn((l: StateListener) => { listener = l; return () => {}; }),
    emitSnapshot: (snapshot: StateEvent) => listener?.(snapshot),
    emit: (secondary?: number) => {
      listener?.({
        t: 'state', tabs: [], activeTab: 0, secondaryTab: secondary,
        tabNameMaxLength: 16, activeTabNameMaxLength: 50, clipboardHistoryMaxEntries: 15, globalHistory: [],
        syntaxTheme: 'github-dark', theme: 'dark', tasks: [],
        profiles: [], projectDir: '', version: '', harnessLaunch: null, scheduleLaunch: null,
        disabledApplicationCommands: [],
      });
    },
  };
};

const makeSetters = () => ({
  setTabs: vi.fn(),
  setActiveTab: vi.fn(),
  setSecondaryTab: vi.fn(),
  setHarnessLaunch: vi.fn(),
  setScheduleLaunch: vi.fn(),
  setSettings: vi.fn(),
  setGlobalHistory: vi.fn(),
  setSyntaxTheme: vi.fn(),
  setTheme: vi.fn(),
  setTasks: vi.fn(),
  setProfiles: vi.fn(),
  setDisabledApplicationCommands: vi.fn(),
});

describe('useAppSettings', () => {
  it('seeds all three limits from the shared server defaults', () => {
    const { result } = renderHook(() => useAppSettings());
    expect(result.current.settings).toEqual({
      tabNameMaxLength: DEFAULT_TAB_NAME_MAX_LENGTH,
      activeTabNameMaxLength: DEFAULT_ACTIVE_TAB_NAME_MAX_LENGTH,
      clipboardHistoryMaxEntries: DEFAULT_CLIPBOARD_HISTORY_MAX_ENTRIES,
    });
  });

  it('merges a partial update without dropping the other limits', () => {
    const { result } = renderHook(() => useAppSettings());
    act(() => { result.current.setSettings({ tabNameMaxLength: 24 }); });
    expect(result.current.settings).toEqual({
      tabNameMaxLength: 24,
      activeTabNameMaxLength: DEFAULT_ACTIVE_TAB_NAME_MAX_LENGTH,
      clipboardHistoryMaxEntries: DEFAULT_CLIPBOARD_HISTORY_MAX_ENTRIES,
    });
  });
});

describe('useServerState', () => {
  it('fans out a complete named snapshot and updates the project title', () => {
    const client = makeClient();
    const setters = makeSetters();
    renderHook(() => useServerState(client as never, setters));
    const snapshot: StateEvent = {
      t: 'state', tabs: [], activeTab: 2, secondaryTab: 5,
      tabNameMaxLength: 19, activeTabNameMaxLength: 63, clipboardHistoryMaxEntries: 15, globalHistory: ['previous-command'],
      syntaxTheme: 'monokai', theme: 'light',
      tasks: [{ path: 'task.md', name: 'task', depth: 3, dir: false, source: 'project' }],
      profiles: [{ name: 'profile', source: 'janissary' }],
      projectDir: '/projects/example', version: '4.5.6',
      harnessLaunch: { names: ['claude'], models: { claude: ['opus'] }, autoApprove: ['claude'], autoResume: [], roleEntries: [], launchableRoleNames: [] },
      scheduleLaunch: { targets: ['agent'], active: 'agent', runscripts: [] },
      disabledApplicationCommands: [{ name: 'theme', aliases: [], forms: ['theme', 'theme sync'] }],
    };
    act(() => { client.emitSnapshot(snapshot); });
    expect(setters.setTabs).toHaveBeenCalledWith(snapshot.tabs);
    expect(setters.setActiveTab).toHaveBeenCalledWith(2);
    expect(setters.setSecondaryTab).toHaveBeenCalledWith(5);
    expect(setters.setSettings).toHaveBeenCalledWith({
      tabNameMaxLength: 19,
      activeTabNameMaxLength: 63,
      clipboardHistoryMaxEntries: 15,
    });
    expect(setters.setGlobalHistory).toHaveBeenCalledWith(['previous-command']);
    expect(setters.setSyntaxTheme).toHaveBeenCalledWith('monokai');
    expect(setters.setTheme).toHaveBeenCalledWith('light');
    expect(setters.setTasks).toHaveBeenCalledWith(snapshot.tasks);
    expect(setters.setProfiles).toHaveBeenCalledWith(snapshot.profiles);
    expect(setters.setDisabledApplicationCommands).toHaveBeenCalledWith(snapshot.disabledApplicationCommands);
    expect(setters.setHarnessLaunch).toHaveBeenCalledWith(snapshot.harnessLaunch);
    expect(setters.setScheduleLaunch).toHaveBeenCalledWith(snapshot.scheduleLaunch);
    expect(document.title).toBe('Janissary (4.5.6): /projects/example');

    act(() => { client.emit(); });
    expect(setters.setSecondaryTab).toHaveBeenLastCalledWith(undefined);
    expect(setters.setHarnessLaunch).toHaveBeenLastCalledWith(null);
    expect(setters.setScheduleLaunch).toHaveBeenLastCalledWith(null);
    expect(setters.setDisabledApplicationCommands).toHaveBeenLastCalledWith([]);
  });

  it('fans out the synchronized secondary selection', () => {
    const client = makeClient();
    const setters = makeSetters();
    renderHook(() => useServerState(client as never, setters));
    client.emit(3);
    expect(setters.setSecondaryTab).toHaveBeenCalledWith(3);
  });
});
