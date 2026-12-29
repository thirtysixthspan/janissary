import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { messageBus, type Subscription } from '../../../bus.js';
import type { Managers } from '../../../managers.js';
import type { Tab } from '../../../tab/types.js';
import { reportKeepAliveState } from './state.js';

function setup(withKeepAlive = true): { tab: Tab; managers: Managers } {
  const tab = {
    label: 'claude',
    harness: {
      name: 'claude', program: 'claude', ptyId: 'pty1', status: 'running',
      ...(withKeepAlive && { keepAlive: { setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' as const } }),
    },
  } as unknown as Tab;
  const managers = {
    tab: { harnessTab: (label: string) => (label === 'claude' ? tab : undefined) },
  } as unknown as Managers;
  return { tab, managers };
}

let dirtyCount = 0;
let subscription: Subscription;

beforeEach(() => {
  dirtyCount = 0;
  subscription = messageBus.on('state', 'dirty', () => { dirtyCount += 1; });
});

afterEach(() => { subscription.unsubscribe(); });

describe('reportKeepAliveState', () => {
  it('writes a changed state, emits exactly one dirty, and leaves the setting untouched', () => {
    const { tab, managers } = setup();
    const setting = tab.harness!.keepAlive!.setting;

    reportKeepAliveState(managers, 'claude', 'active');

    expect(tab.harness!.keepAlive).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'active' });
    expect(tab.harness!.keepAlive!.setting).toBe(setting);
    expect(dirtyCount).toBe(1);
  });

  it('writes nothing and emits no dirty for a missing tab', () => {
    const { managers } = setup();

    reportKeepAliveState(managers, 'gone', 'active');

    expect(dirtyCount).toBe(0);
  });

  it('creates no keepAlive property and emits no dirty on a tab carrying none', () => {
    const { tab, managers } = setup(false);

    reportKeepAliveState(managers, 'claude', 'active');

    expect(tab.harness && 'keepAlive' in tab.harness).toBe(false);
    expect(dirtyCount).toBe(0);
  });

  it('writes nothing and emits no dirty when the state is unchanged', () => {
    const { tab, managers } = setup();

    reportKeepAliveState(managers, 'claude', 'waiting');

    expect(tab.harness!.keepAlive).toEqual({ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' });
    expect(dirtyCount).toBe(0);
  });
});
