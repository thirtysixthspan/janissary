import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '../deferred.js';
import { createDisabledPlugins, createLazyPluginLoader, guardPluginCall } from './guard.js';

// The deadline a plugin handler runs under, and the one way out of it: work the host does on the
// plugin's behalf, which is the host's time rather than the plugin's.
describe('guardPluginCall', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  // Work that takes `ms` on the fake clock.
  function after<Value>(ms: number, value: Value): Promise<Value> {
    const { promise, resolve } = deferred<Value>();
    setTimeout(() => { resolve(value); }, ms);
    return promise;
  }

  it('resolves with what a call returns inside its deadline', async () => {
    const guarded = guardPluginCall(() => after(10, 'done'), 50);
    await vi.advanceTimersByTimeAsync(10);
    await expect(guarded).resolves.toBe('done');
  });

  it('rejects a call that runs past its deadline', async () => {
    const guarded = guardPluginCall(() => after(100, 'late'), 50);
    const settled = expect(guarded).rejects.toThrow('handler timed out after 50 ms');
    await vi.advanceTimersByTimeAsync(50);
    await settled;
  });

  it('does not charge exempted host work to the call', async () => {
    const guarded = guardPluginCall((deadline) => deadline.exempt(() => after(500, 'reply')), 50);
    await vi.advanceTimersByTimeAsync(500);
    await expect(guarded).resolves.toBe('reply');
  });

  it('keeps one clock across overlapping exempted work', async () => {
    const guarded = guardPluginCall((deadline) => Promise.all([
      deadline.exempt(() => after(200, 'a')),
      deadline.exempt(() => after(400, 'b')),
    ]), 50);
    await vi.advanceTimersByTimeAsync(400);
    await expect(guarded).resolves.toEqual(['a', 'b']);
  });

  it('still counts the plugin time on either side of exempted work', async () => {
    const guarded = guardPluginCall(async (deadline) => {
      await after(30, null);
      await deadline.exempt(() => after(500, null));
      return after(30, 'too slow');
    }, 50);
    const settled = expect(guarded).rejects.toThrow('handler timed out after 50 ms');
    await vi.advanceTimersByTimeAsync(30 + 500 + 20);
    await settled;
  });
});

describe('createLazyPluginLoader', () => {
  it('loads once across concurrent and later calls', async () => {
    const load = vi.fn(async () => ({ default: 'module' }));
    const pluginLoader = createLazyPluginLoader({ fixture: load }, (loaded) => loaded.default, 50);

    const [first, second] = await Promise.all([
      pluginLoader.load('fixture'), pluginLoader.load('fixture'),
    ]);
    const third = await pluginLoader.load('fixture');

    expect([first, second, third]).toEqual(['module', 'module', 'module']);
    expect(load).toHaveBeenCalledTimes(1);
    expect(pluginLoader.cached('fixture')).toBe('module');
    expect(pluginLoader.loadedPlugins()).toEqual(['fixture']);
  });

  it('rejects a missing loader and a module the validator refuses', async () => {
    const pluginLoader = createLazyPluginLoader(
      { fixture: async () => ({ default: 1 }) },
      (loaded) => {
        if (typeof loaded.default !== 'string') throw new Error('exports no handler');
        return loaded.default;
      },
      50,
    );

    await expect(pluginLoader.load('missing')).rejects.toThrow('has no loader');
    await expect(pluginLoader.load('fixture')).rejects.toThrow('exports no handler');
  });

  it('times out a load that never settles', async () => {
    const pluginLoader = createLazyPluginLoader(
      { fixture: () => new Promise(() => { /* never settles */ }) },
      (loaded) => loaded,
      5,
    );

    await expect(pluginLoader.load('fixture')).rejects.toThrow('handler timed out after 5 ms');
  });

  it('reloads after forget instead of serving the forgotten module', async () => {
    let next = 0;
    const pluginLoader = createLazyPluginLoader(
      { fixture: async () => ({ default: ++next }) },
      (loaded) => loaded.default,
      50,
    );

    expect(await pluginLoader.load('fixture')).toBe(1);
    expect(await pluginLoader.load('fixture')).toBe(1);
    expect(pluginLoader.forget('fixture')).toBe(1);
    expect(pluginLoader.cached('fixture')).toBeUndefined();
    expect(await pluginLoader.load('fixture')).toBe(2);
  });

  it('does not cache a load that finishes after forget', async () => {
    const gate = deferred<void>();
    const pluginLoader = createLazyPluginLoader(
      { fixture: async () => { await gate.promise; return { default: 'late' }; } },
      (loaded) => loaded.default,
      50,
    );

    const pending = pluginLoader.load('fixture');
    pluginLoader.forget('fixture');
    gate.resolve();

    await expect(pending).resolves.toBe('late');
    expect(pluginLoader.cached('fixture')).toBeUndefined();
  });
});

describe('createDisabledPlugins', () => {
  it('disables each plugin once, keeping the first reason', () => {
    const onDisabled = vi.fn();
    const disabled = createDisabledPlugins(onDisabled);

    disabled.disable('a', 'first');
    disabled.disable('a', 'second');
    disabled.disable('b', 'other');

    expect(onDisabled).toHaveBeenCalledTimes(2);
    expect(onDisabled).toHaveBeenCalledWith('a', 'first');
    expect(onDisabled).toHaveBeenCalledWith('b', 'other');
    expect(disabled.has('a')).toBe(true);
    expect(disabled.reason('a')).toBe('first');
    expect(disabled.disabled()).toEqual(['a', 'b']);

    disabled.clear();
    expect(disabled.has('a')).toBe(false);
    expect(disabled.disabled()).toEqual([]);
    disabled.disable('a', 'again');
    expect(onDisabled).toHaveBeenCalledTimes(3);
  });
});
