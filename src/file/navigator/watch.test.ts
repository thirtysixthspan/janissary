import { describe, expect, it, vi } from 'vitest';
import { unwatchAllDirs, unwatchDir, watchDir } from './watch.js';
import type { FilesTabState } from './state.js';
import type { Managers } from '../../managers.js';
import type { WatchHandle } from './filesystem-port.js';

const handle = (): WatchHandle => ({ stop: vi.fn() });

function stateFor(watch: ReturnType<typeof vi.fn>) {
  return {
    root: '/ws', filesystem: { watch }, watchers: new Map<string, WatchHandle>(),
    pendingWatchers: new Map<string, symbol>(),
  };
}

function managersFor(state: ReturnType<typeof stateFor>) {
  const tab = {
    label: 'files-1',
    runtime: { busy: false, context: [] as string[], queue: [] as unknown[], filesState: state as unknown as FilesTabState },
  };
  const managers = {
    tab: { byLabel: (label: string) => (label === 'files-1' ? tab : undefined) },
  } as unknown as Managers;
  return { managers, tab };
}

const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

describe('watchDir', () => {
  it('starts a watch on the tree root and records the handle', () => {
    const started = handle();
    const watch = vi.fn(() => started);
    const state = stateFor(watch);
    const { managers } = managersFor(state);
    const onChange = vi.fn();

    watchDir(managers, 'files-1', '/ws/src', 'src', onChange);

    expect(watch).toHaveBeenCalledWith('/ws', 'src', onChange);
    expect(state.watchers.get('src')).toBe(started);
  });

  // An unknown label is a navigator that closed between the tree being drawn and the watch landing;
  // an already-watched path is a redraw. Either way there is nothing to start.
  it('starts nothing for an unknown label or a path already watched', () => {
    const started = handle();
    const watch = vi.fn(() => started);
    const state = stateFor(watch);
    const { managers } = managersFor(state);

    watchDir(managers, 'gone', '/ws/src', 'src', vi.fn());
    expect(watch).not.toHaveBeenCalled();

    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());
    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());
    expect(watch).toHaveBeenCalledOnce();
  });

  it('deduplicates a pending acquisition for the same path', () => {
    const { promise } = Promise.withResolvers<WatchHandle>();
    const watch = vi.fn(() => promise);
    const state = stateFor(watch);
    const { managers } = managersFor(state);

    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());
    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());

    expect(watch).toHaveBeenCalledOnce();
    expect(state.pendingWatchers.has('src')).toBe(true);
  });

  // A remote watch resolves late, and the tab it was for may be gone by then: the handle belongs to
  // the state that is still there, or to nobody, in which case it is stopped rather than leaked.
  it('records a late handle against the state still holding the label', async () => {
    const late = handle();
    const watch = vi.fn(() => Promise.resolve(late));
    const state = stateFor(watch);
    const { managers } = managersFor(state);

    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());
    expect(state.watchers.size).toBe(0);

    await flush();
    expect(state.watchers.get('src')).toBe(late);
    expect(late.stop).not.toHaveBeenCalled();
  });

  it('stops a late handle whose state was replaced while the watch was in flight', async () => {
    const late = handle();
    const { promise, resolve: land } = Promise.withResolvers<WatchHandle>();
    const watch = vi.fn(() => promise);
    const state = stateFor(watch);
    const { managers, tab } = managersFor(state);

    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());
    tab.runtime.filesState = stateFor(vi.fn(() => handle())) as unknown as FilesTabState;
    land(late);
    await flush();

    expect(late.stop).toHaveBeenCalledOnce();
  });

  it('stops a late handle after collapse revokes its pending acquisition', async () => {
    const late = handle();
    const { promise, resolve: land } = Promise.withResolvers<WatchHandle>();
    const state = stateFor(vi.fn(() => promise));
    const { managers } = managersFor(state);
    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());

    unwatchDir(state, 'src');
    land(late);
    await flush();

    expect(state.watchers.has('src')).toBe(false);
    expect(state.pendingWatchers.has('src')).toBe(false);
    expect(late.stop).toHaveBeenCalledOnce();
  });

  it.each([
    ['old-first', 0, 1, true],
    ['new-first', 1, 0, false],
  ])('keeps the new-root watcher when old and new requests settle %s', async (_order, first, second, stillPending) => {
    const oldHandle = handle();
    const newHandle = handle();
    const oldRequest = Promise.withResolvers<WatchHandle>();
    const newRequest = Promise.withResolvers<WatchHandle>();
    const watch = vi.fn()
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);
    const state = stateFor(watch);
    const { managers } = managersFor(state);

    watchDir(managers, 'files-1', '/ws', '', vi.fn());
    unwatchDir(state, '');
    state.root = '/new-root';
    watchDir(managers, 'files-1', '/new-root', '', vi.fn());

    const settle = [
      () => { oldRequest.resolve(oldHandle); },
      () => { newRequest.resolve(newHandle); },
    ];
    settle[first]();
    await flush();
    expect(state.pendingWatchers.has('')).toBe(stillPending);
    settle[second]();
    await flush();

    expect(state.watchers.get('')).toBe(newHandle);
    expect(oldHandle.stop).toHaveBeenCalledOnce();
    expect(newHandle.stop).not.toHaveBeenCalled();
  });

  it('stops a late handle whose path was already claimed', async () => {
    const late = handle();
    const { promise, resolve: land } = Promise.withResolvers<WatchHandle>();
    const watch = vi.fn(() => promise);
    const state = stateFor(watch);
    const { managers } = managersFor(state);

    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());
    const claimed = handle();
    state.watchers.set('src', claimed);
    land(late);
    await flush();

    expect(state.watchers.get('src')).toBe(claimed);
    expect(late.stop).toHaveBeenCalledOnce();
  });

  // A refused or unavailable remote watch is not an error: the tree still works, refreshing on
  // toggle instead of live, so the rejection is swallowed rather than surfacing.
  it('swallows a watch that never lands', async () => {
    const watch = vi.fn(() => Promise.reject(new Error('remote watch unavailable')));
    const state = stateFor(watch);
    const { managers } = managersFor(state);

    watchDir(managers, 'files-1', '/ws/src', 'src', vi.fn());
    await flush();

    expect(state.watchers.size).toBe(0);
  });
});

describe('unwatchDir', () => {
  it('stops and forgets the watcher at the path', () => {
    const started = handle();
    const state = stateFor(vi.fn(() => started));
    state.watchers.set('src', started);

    unwatchDir(state, 'src');

    expect(started.stop).toHaveBeenCalledOnce();
    expect(state.watchers.has('src')).toBe(false);
  });

  it('does nothing for a path with no watcher', () => {
    const state = stateFor(vi.fn(() => handle()));
    expect(() => { unwatchDir(state, 'src'); }).not.toThrow();
    expect(state.watchers.size).toBe(0);
  });
});

describe('unwatchAllDirs', () => {
  it('revokes pending acquisitions and stops every resolved watcher', () => {
    const started = handle();
    const state = stateFor(vi.fn());
    state.watchers.set('src', started);
    state.pendingWatchers.set('docs', Symbol('docs'));

    unwatchAllDirs(state);

    expect(started.stop).toHaveBeenCalledOnce();
    expect(state.watchers.size).toBe(0);
    expect(state.pendingWatchers.size).toBe(0);
  });
});
