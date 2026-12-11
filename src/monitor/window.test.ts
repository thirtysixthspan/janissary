import { describe, it, expect, vi } from 'vitest';
import { monitorTabs, openMonitorTab, pushSuggestion, closeMonitorTab, updateMonitorMeta } from './window.js';
import { findSuggestion, removeSuggestion, runSuggestion } from './suggestions.js';
import { makeTab } from '../tab/index.js';
import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import type { MonitorSuggestion } from './suggestion.js';
import { monitorTab } from '../tab/lookup.js';

function makeSuggestion(id: string): MonitorSuggestion {
  return { id, text: 'looks off', timestamp: Date.now(), persona: 'reviewer', about: 'main' };
}

function makeManagers(tabs: Tab[] = []): { managers: Managers; dispatchTo: ReturnType<typeof vi.fn> } {
  const dispatchTo = vi.fn();
  const managers = {
    tab: {
      tabs,
      // Delegates to the real lookup over the manager's live array rather than re-implementing the
      // scan, so the fake cannot answer differently from the manager it stands in for.
      monitorTab: (label: string) => monitorTab(managers.tab.tabs, label),
      findIndex: (label: string) => managers.tab.tabs.findIndex((t: Tab) => t.label === label),
      closeTab: vi.fn((index: number) => { managers.tab.tabs = managers.tab.tabs.toSpliced(index, 1); }),
    },
    command: { dispatchTo },
  } as unknown as Managers;
  return { managers, dispatchTo };
}

describe('monitorTabs', () => {
  it('returns only tabs with view "monitor"', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');
    expect(monitorTabs(managers)).toHaveLength(1);
    expect(monitorTabs(managers)[0].label).toBe('reviewer');
  });
});

describe('openMonitorTab', () => {
  it('creates a new monitor tab appended after existing tabs', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const emitSpy = vi.spyOn(messageBus, 'emit');

    const tab = openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');

    expect(tab.view).toBe('monitor');
    expect(tab.label).toBe('reviewer');
    expect(tab.title).toBe('reviewer');
    expect(tab.monitor).toEqual({ suggestions: [], name: 'reviewer', persona: 'reviewer', targets: '', contextBytes: 0 });
    expect(tab.number).toBe(2);
    expect(managers.tab.tabs).toHaveLength(2);
    expect(emitSpy).toHaveBeenCalledWith('state', { type: 'dirty' });
    emitSpy.mockRestore();
  });

  // A profile can name a monitor something other than its persona; the tab is labelled with the
  // name and records the persona beside it, rather than storing the name under `persona`.
  it('labels the tab with the name and records the persona separately', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);

    const tab = openMonitorTab(managers, 'nightly-security', 'security', 'blue');

    expect(tab.label).toBe('nightly-security');
    expect(tab.monitor.name).toBe('nightly-security');
    expect(tab.monitor.persona).toBe('security');
  });

  it('reuses an existing monitor tab with the same name', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const first = openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');
    const second = openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');
    expect(second).toBe(first);
    expect(managers.tab.tabs).toHaveLength(2);
  });
});

describe('pushSuggestion', () => {
  it('opens the monitor tab if needed and appends a suggestion', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    const suggestion = makeSuggestion('s1');

    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', suggestion);

    const tabs = monitorTabs(managers);
    expect(tabs).toHaveLength(1);
    expect(tabs[0].monitor?.suggestions).toEqual([suggestion]);
  });

  it('appends to an already-open monitor tab', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', makeSuggestion('s1'));
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', makeSuggestion('s2'));

    expect(monitorTabs(managers)[0].monitor?.suggestions.map((s) => s.id)).toEqual(['s1', 's2']);
  });
});

describe('updateMonitorMeta', () => {
  it('updates targets and contextBytes on an existing monitor tab', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');

    updateMonitorMeta(managers, 'reviewer', 'agent2, group:3', 512);

    const tab = monitorTabs(managers)[0];
    expect(tab.monitor).toMatchObject({ targets: 'agent2, group:3', contextBytes: 512 });
  });

  it('mutates the monitor object in place rather than replacing it', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');
    const monitor = monitorTabs(managers)[0].monitor;

    updateMonitorMeta(managers, 'reviewer', 'agent2', 100);

    expect(monitorTabs(managers)[0].monitor).toBe(monitor);
  });

  it('emits a dirty state event', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');
    const emitSpy = vi.spyOn(messageBus, 'emit');

    updateMonitorMeta(managers, 'reviewer', 'agent2', 100);

    expect(emitSpy).toHaveBeenCalledWith('state', { type: 'dirty' });
    emitSpy.mockRestore();
  });

  it('is a no-op when no monitor tab matches the name', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    expect(() => updateMonitorMeta(managers, 'ghost', 'agent2', 100)).not.toThrow();
  });
});

describe('closeMonitorTab', () => {
  it('closes the named monitor tab', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    openMonitorTab(managers, 'reviewer', 'reviewer', 'blue');

    closeMonitorTab(managers, 'reviewer');

    expect(monitorTabs(managers)).toHaveLength(0);
  });

  it('is a no-op when no monitor tab matches the name', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    expect(() => closeMonitorTab(managers, 'ghost')).not.toThrow();
    expect(managers.tab.tabs).toHaveLength(1);
  });
});

describe('findSuggestion', () => {
  it('finds a suggestion across every monitor feed', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', makeSuggestion('s1'));
    pushSuggestion(managers, 'security', 'security', 'green', makeSuggestion('s2'));

    expect(findSuggestion(managers, 's2')?.persona).toBe('reviewer');
  });

  it('returns undefined when no feed has the id', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    expect(findSuggestion(managers, 'ghost')).toBeUndefined();
  });
});

describe('removeSuggestion', () => {
  it('removes a suggestion from whichever feed holds it', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', makeSuggestion('s1'));
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', makeSuggestion('s2'));

    removeSuggestion(managers, 's1');

    expect(monitorTabs(managers)[0].monitor?.suggestions.map((s) => s.id)).toEqual(['s2']);
  });

  it('does not emit a dirty event when the id is not found', () => {
    const { managers } = makeManagers([makeTab('main', 'red')]);
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', makeSuggestion('s1'));
    const emitSpy = vi.spyOn(messageBus, 'emit');

    removeSuggestion(managers, 'ghost');

    expect(emitSpy).not.toHaveBeenCalled();
    emitSpy.mockRestore();
  });
});

describe('runSuggestion', () => {
  it('dispatches the suggestion command to the tab it is about', () => {
    const { managers, dispatchTo } = makeManagers([makeTab('main', 'red')]);
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', { ...makeSuggestion('s1'), command: 'clear', about: 'main' });

    runSuggestion(managers, 's1');

    expect(dispatchTo).toHaveBeenCalledWith('main', 'clear');
  });

  it('does nothing when the suggestion has no command', () => {
    const { managers, dispatchTo } = makeManagers([makeTab('main', 'red')]);
    pushSuggestion(managers, 'reviewer', 'reviewer', 'blue', makeSuggestion('s1'));

    runSuggestion(managers, 's1');

    expect(dispatchTo).not.toHaveBeenCalled();
  });

  it('does nothing when the suggestion id is not found', () => {
    const { managers, dispatchTo } = makeManagers([makeTab('main', 'red')]);
    runSuggestion(managers, 'ghost');
    expect(dispatchTo).not.toHaveBeenCalled();
  });
});
