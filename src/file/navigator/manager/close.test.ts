import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeFileNavigatorTabs } from './close.js';
import type { FilesTabState } from '../state.js';
import type { Managers } from '../../../managers.js';

afterEach(() => {
  vi.useRealTimers();
});

function stateFor(overrides: Partial<FilesTabState> = {}): FilesTabState {
  return {
    root: '/ws',
    watchers: new Map(), pendingWatchers: new Map(),
    filesystem: { dispose: vi.fn() },
    ...overrides,
  } as unknown as FilesTabState;
}

function filesTab(label: string, state?: FilesTabState) {
  return {
    label,
    runtime: { busy: false, context: [] as string[], queue: [] as unknown[], ...(state && { filesState: state }) },
  };
}

// A tab list that answers `findIndex` and `closeTab` for real, so the deferred removal is the same
// splice the tab manager would do rather than a call recorded out of context.
function makeManagers(tabs: ReturnType<typeof filesTab>[] = []) {
  const release = vi.fn();
  const labels = tabs.map((tab) => tab.label);
  const closeTab = vi.fn((index: number) => labels.splice(index, 1)[0]);
  const managers = {
    remote: { release },
    tab: {
      tabs,
      byLabel: (label: string) => tabs.find((tab) => tab.label === label),
      findIndex: (label: string) => labels.indexOf(label),
      closeTab,
    },
  } as unknown as Managers;
  return { managers, release, closeTab, labels };
}

const remote = () => ({ host: 'devbox', address: 'devbox' });

describe('closeFileNavigatorTabs', () => {
  it('drops the named navigator\'s state and releases the remote it held', () => {
    const dispose = vi.fn();
    const tab = filesTab('files-1', stateFor({ remote: remote(), filesystem: { dispose } } as never));
    const { managers, release } = makeManagers([tab]);

    closeFileNavigatorTabs(managers, 'files-1');

    expect(tab.runtime.filesState).toBeUndefined();
    expect(dispose).toHaveBeenCalledOnce();
    expect(release).toHaveBeenCalledWith('files-1');
  });

  it('drops a local navigator\'s state without releasing any remote', () => {
    const tab = filesTab('files-1', stateFor());
    const { managers, release } = makeManagers([tab]);

    closeFileNavigatorTabs(managers, 'files-1');

    expect(tab.runtime.filesState).toBeUndefined();
    expect(release).not.toHaveBeenCalled();
  });

  // A remote navigator is tied to the source tab that opened it, so closing the source has to take
  // the navigators it owns with it. The visible tab comes down on the next turn, not inline, so
  // source-tab cleanup is never re-entered from inside itself.
  it('also closes the navigators the tab owns, removing their tabs on the next turn', async () => {
    vi.useFakeTimers();
    const owned1 = filesTab('files-1', stateFor({ ownerLabel: 'agent', remote: remote() } as never));
    const owned2 = filesTab('files-2', stateFor({ ownerLabel: 'agent' } as never));
    const { managers, release, closeTab, labels } = makeManagers([filesTab('agent'), owned1, owned2]);

    closeFileNavigatorTabs(managers, 'agent');
    expect(owned1.runtime.filesState).toBeUndefined();
    expect(owned2.runtime.filesState).toBeUndefined();
    expect(release).toHaveBeenCalledWith('files-1');
    // Still all three: nothing is removed from the visible list until the deferred turn.
    expect(labels).toEqual(['agent', 'files-1', 'files-2']);

    await vi.advanceTimersByTimeAsync(0);
    // Each removal re-resolves its own index, so the second finds the slot the first left behind.
    expect(closeTab.mock.calls).toEqual([[1], [1]]);
    expect(labels).toEqual(['agent']);
  });

  it('leaves a navigator another tab owns alone', () => {
    const closing = filesTab('files-1', stateFor());
    const owned = filesTab('files-2', stateFor({ ownerLabel: 'other' } as never));
    const { managers, closeTab } = makeManagers([filesTab('other'), closing, owned]);

    closeFileNavigatorTabs(managers, 'files-1');

    expect(closing.runtime.filesState).toBeUndefined();
    expect(owned.runtime.filesState).toBeDefined();
    expect(closeTab).not.toHaveBeenCalled();
  });

  it('does nothing for a label that names no navigator', () => {
    const tab = filesTab('files-1', stateFor({ remote: remote() } as never));
    const { managers, release, closeTab } = makeManagers([tab]);

    closeFileNavigatorTabs(managers, 'gone');

    expect(tab.runtime.filesState).toBeDefined();
    expect(release).not.toHaveBeenCalled();
    expect(closeTab).not.toHaveBeenCalled();
  });

  // The deferred removal has to tolerate the index coming back as "no such tab" rather than
  // closing whatever shifted into that slot, when the owned tab is already gone by the next turn.
  it('tolerates an owned navigator whose visible tab is already gone', async () => {
    vi.useFakeTimers();
    const owned = filesTab('files-2', stateFor({ ownerLabel: 'agent' } as never));
    const { managers, closeTab, labels } = makeManagers([filesTab('agent'), owned]);

    closeFileNavigatorTabs(managers, 'agent');
    expect(owned.runtime.filesState).toBeUndefined();
    // The visible tab is removed by another path before the deferred turn runs.
    labels.splice(1, 1);

    await vi.advanceTimersByTimeAsync(0);

    expect(closeTab).not.toHaveBeenCalled();
  });
});
