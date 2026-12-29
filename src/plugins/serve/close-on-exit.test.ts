import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTabControllerAdapter } from '../../controller/tab-adapter.js';
import { MANAGER_TAB_RELEASE, type Managers } from '../../managers.js';
import { NotificationQueue } from '../../notifications/queue.js';
import { TabManager } from '../../tab/manager.js';
import { seedRootTab } from '../../tab/root-tab-test-fixture.js';
import { TabPluginHost } from '../host/index.js';
import { activate } from './activate.js';
import { serveManifest } from './manifest.js';
import { isServePayload } from './shared.js';

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'serve-close-')));
  mkdirSync(path.join(root, 'site'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

// A stand-in PTY registry that keeps ownership the way the real one does: an entry per running
// terminal, re-pointed at its tab's label on adoption and gone once the process exits.
function fakePty() {
  const owners = new Map<string, string>();
  let spawned = 0;
  return {
    owners,
    spawn: vi.fn(() => {
      spawned += 1;
      owners.set(`pty${spawned}`, '');
      return `pty${spawned}`;
    }),
    adopt: (ptyId: string, label: string) => { if (owners.has(ptyId)) owners.set(ptyId, label); },
    isRunning: (ptyId: string) => owners.has(ptyId),
    isRunningFor: (ptyId: string, labels: readonly string[]) => {
      const owner = owners.get(ptyId);
      return owner !== undefined && labels.includes(owner);
    },
    terminalIdFor: (label: string) => [...owners].find(([, owner]) => owner === label)?.[0],
    spawnDimensions: () => ({ cols: 80, rows: 24 }),
    kill: vi.fn(),
    closeTab: vi.fn(),
    exit: (ptyId: string) => { owners.delete(ptyId); },
  };
}

function makeManagers() {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers, root);
  const origin = seedRootTab(managers.tab);
  Object.assign(origin, { view: 'plugin', plugin: { id: 'shell', instanceKey: 'shell-1', payload: {} } });
  const pty = fakePty();
  const releasers = Object.fromEntries(MANAGER_TAB_RELEASE.map((name) => [name, { closeTab: vi.fn() }]));
  Object.assign(managers, releasers, {
    notifications: new NotificationQueue(),
    pty,
    workspace: { retain: vi.fn(), release: vi.fn(), remove: vi.fn(), cancel: vi.fn(), provisioning: () => false },
    terminalRuntime: { registerShellObservers: vi.fn(), closeTab: vi.fn() },
    shellTranscript: { install: vi.fn(), closeTab: vi.fn() },
    sessions: { view: () => [] },
  } as unknown as Managers);
  managers.plugins = new TabPluginHost(managers, [serveManifest], { serve: () => Promise.resolve({ activate }) });
  return { managers, pty, originLabel: origin.label };
}

async function openServer() {
  const fixture = makeManagers();
  await fixture.managers.plugins.runCommand('serve', 'serve web site', { label: fixture.originLabel, command: 'serve web site' });
  const tab = fixture.managers.tab.tabs.find((candidate) => candidate.plugin?.id === 'serve');
  const payload = tab?.plugin?.payload;
  if (!tab || !isServePayload(payload)) throw new Error(`serve web opened no server tab: ${JSON.stringify(fixture.managers.tab.tabs[0].log)}`);
  return { ...fixture, label: tab.label, ptyId: payload.ptyId };
}

function serveTabs(managers: Managers) {
  return managers.tab.tabs.filter((tab) => tab.plugin?.id === 'serve');
}

describe('a web server tab whose server exits on its own', () => {
  it('is reported on mount and then closed by the client\'s terminal-exit close', async () => {
    const { managers, pty, label, ptyId } = await openServer();
    pty.exit(ptyId);

    const status = await managers.plugins.intent(label, 'terminal-status', { ptyId });
    createTabControllerAdapter(managers).closeTab(label, ptyId);

    expect(status).toEqual({ ptyId, running: false });
    expect(managers.notifications.all).toMatchObject([{ message: `Web server "${label}" stopped.` }]);
    expect(serveTabs(managers)).toHaveLength(0);
  });

  it('stays open for a terminal-exit close while its server still runs', async () => {
    const { managers, label, ptyId } = await openServer();

    createTabControllerAdapter(managers).closeTab(label, ptyId);

    expect(serveTabs(managers)).toHaveLength(1);
    expect(managers.notifications.all).toHaveLength(0);
  });
});
