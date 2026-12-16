import { describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import type { RemoteAddress } from '../remote/address.js';
import type { Tab } from '../tab/types.js';
import { startSshBridge } from './ssh-bridge.js';

vi.mock('../harness/remote-launch.js', () => ({
  startRemoteLaunch: vi.fn(() => ({
    ptyId: 'rpty1',
    ready: new Promise(() => {}),
    cwd: () => '/remote/ws',
  })),
}));

function makeManagers(): { managers: Managers; tabs: Tab[] } {
  const tabs: Tab[] = [];
  const managers = {
    tab: {
      tabs,
      insertTabInGroup: vi.fn((tab: Tab) => { tabs.push(tab); }),
      setCwd: vi.fn(),
      addBusy: vi.fn(),
      setActiveTab: vi.fn(),
      findIndex: vi.fn(() => 0),
    },
  } as unknown as Managers;
  return { managers, tabs };
}

function bridge(managers: Managers, address: RemoteAddress): void {
  startSshBridge(managers, {
    resolved: 'claude-attach',
    address,
    cwd: '/remote/ws',
    resume: { session: 'session-1', workspaceDir: '/remote/ws', onResult: vi.fn() },
  });
}

describe('startSshBridge', () => {
  it('stamps the bridge tab with the saved host name from the restored address', () => {
    const { managers, tabs } = makeManagers();

    bridge(managers, {
      address: 'admin@devbox:/srv/proj', destination: 'admin@devbox', host: 'devbox', hostName: 'lab',
    });

    expect(tabs[0]?.remote).toEqual({ address: 'admin@devbox:/srv/proj', host: 'devbox', hostName: 'lab' });
  });

  it('stamps a literal restored address without a saved host name', () => {
    const { managers, tabs } = makeManagers();

    bridge(managers, { address: 'admin@devbox:/srv/proj', destination: 'admin@devbox', host: 'devbox' });

    expect(tabs[0]?.remote).toEqual({ address: 'admin@devbox:/srv/proj', host: 'devbox' });
  });
});
