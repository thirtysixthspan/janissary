import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { messageBus } from '../../bus.js';
import type { Managers } from '../../managers.js';
import { makeTab } from '../../tab/index.js';
import { closeTabResources } from '../../tab/cleanup.js';
import type { Tab } from '../../tab/types.js';
import type { TabPluginDeclaration } from '../api/index.js';
import { remoteJoinCapabilities } from './join-capabilities.js';
import { PluginRemoteResources } from './resources.js';

const remoteResources = new PluginRemoteResources();

const declaration = { id: 'search' } as TabPluginDeclaration;
const SOURCE = 'agent-1';
const OWN = 'search-1';

type Setup = { own: Tab; source: Tab; managers: Managers; remote: Record<string, ReturnType<typeof vi.fn>> };

function setup(): Setup {
  const own = makeTab(OWN, 'red');
  const source = makeTab(SOURCE, 'blue');
  source.remote = { address: 'dev@box', host: 'box' };
  const tabs = [own, source];
  const remote = {
    get: vi.fn((label: string) => (label === SOURCE ? {} : undefined)),
    reconnectingOf: vi.fn(() => false),
    attach: vi.fn(() => true),
    release: vi.fn(() => true),
    setRemoteTarget: vi.fn((tab: Tab, target: { address: string; host: string }) => {
      tab.remote = target;
      messageBus.emit('state', { type: 'dirty' });
    }),
    clearRemoteTarget: vi.fn((tab: Tab) => {
      delete tab.remote;
      messageBus.emit('state', { type: 'dirty' });
    }),
    entryOf: vi.fn(),
    closeTab: vi.fn(),
  };
  const noop = { closeTab: vi.fn() };
  const managers = {
    tab: {
      pluginTabByInstanceKey: vi.fn((id: string, key: string) => (id === 'search' && key === 'k1' ? own : undefined)),
      byLabel: vi.fn((label: string) => tabs.find((tab) => tab.label === label)),
      deleteBusy: vi.fn(),
    },
    remote,
    workspace: { release: vi.fn(), cancel: vi.fn() },
    shell: noop, acp: noop, browser: noop, pty: noop, harness: noop, terminalRuntime: noop, shellTranscript: noop,
    fileNavigator: noop, editorWatch: noop, schedule: noop, questions: noop, mcp: noop,
    plugins: { closeTab: (label: string) => remoteResources.release(label) },
    database: { forgetTab: vi.fn(), closeTab: vi.fn(), closeAll: vi.fn() },
    communication: noop, command: noop,
  } as unknown as Managers;
  return { own, source, managers, remote };
}

describe('remoteJoinCapabilities', () => {
  let emit: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { emit = vi.spyOn(messageBus, 'emit'); vi.spyOn(remoteResources, 'release'); });
  afterEach(() => { vi.restoreAllMocks(); });

  const caps = (managers: Managers, enabled = true) =>
    remoteJoinCapabilities({ managers, declaration, remoteResources, isEnabled: () => enabled });

  it('joins in place, copying the source remote and emitting dirty', () => {
    const { own, source, managers, remote } = setup();
    expect(caps(managers).joinRemoteWorkspace('k1', SOURCE)).toBe(true);
    expect(remote.attach).toHaveBeenCalledWith(OWN, SOURCE);
    expect(remote.setRemoteTarget).toHaveBeenCalledWith(own, { address: 'dev@box', host: 'box' });
    expect(own.remote).toEqual({ address: 'dev@box', host: 'box' });
    expect(own.remote).not.toBe(source.remote);
    expect(own.label).toBe(OWN);
    expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });
  });

  it('copies the saved host name from a source launched from one', () => {
    const { own, source, managers, remote } = setup();
    source.remote = { address: 'admin@devbox:/srv/proj', host: 'devbox', hostName: 'lab' };

    expect(caps(managers).joinRemoteWorkspace('k1', SOURCE)).toBe(true);
    expect(remote.setRemoteTarget).toHaveBeenCalledWith(own, { address: 'admin@devbox:/srv/proj', host: 'devbox', hostName: 'lab' });
    expect(own.remote).toEqual({ address: 'admin@devbox:/srv/proj', host: 'devbox', hostName: 'lab' });
    expect(own.remote).not.toBe(source.remote);
  });

  it('refuses a source with no remote, no channel, or reconnecting, without attaching', () => {
    const noRemote = setup();
    delete noRemote.source.remote;
    expect(caps(noRemote.managers).joinRemoteWorkspace('k1', SOURCE)).toBe(false);
    const noChannel = setup();
    noChannel.remote.get.mockImplementation(() => {});
    expect(caps(noChannel.managers).joinRemoteWorkspace('k1', SOURCE)).toBe(false);
    const reconnecting = setup();
    reconnecting.remote.reconnectingOf.mockReturnValue(true);
    expect(caps(reconnecting.managers).joinRemoteWorkspace('k1', SOURCE)).toBe(false);
    for (const item of [noRemote, noChannel, reconnecting]) {
      expect(item.remote.attach).not.toHaveBeenCalled();
      expect(item.own.remote).toBeUndefined();
    }
    expect(emit).not.toHaveBeenCalled();
  });

  it('refuses when attach answers false', () => {
    const { own, managers, remote } = setup();
    remote.attach.mockReturnValue(false);
    expect(caps(managers).joinRemoteWorkspace('k1', SOURCE)).toBe(false);
    expect(own.remote).toBeUndefined();
    expect(emit).not.toHaveBeenCalled();
  });

  it('releases the channel, clears remote, and drops the port', () => {
    const { own, managers, remote } = setup();
    const capabilities = caps(managers);
    capabilities.joinRemoteWorkspace('k1', SOURCE);
    emit.mockClear();
    capabilities.releaseRemoteWorkspace('k1');
    expect(remote.release).toHaveBeenCalledWith(OWN);
    expect(remote.clearRemoteTarget).toHaveBeenCalledWith(own);
    expect(own.remote).toBeUndefined();
    expect(remoteResources.release).toHaveBeenCalledWith(OWN);
    expect(remoteResources.release).toHaveBeenCalledBefore(remote.release);
    expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });
  });

  it('changes nothing while disabled', () => {
    const { own, managers, remote } = setup();
    const capabilities = caps(managers, false);
    expect(capabilities.joinRemoteWorkspace('k1', SOURCE)).toBe(false);
    own.remote = { address: 'dev@box', host: 'box' };
    capabilities.releaseRemoteWorkspace('k1');
    expect(remote.attach).not.toHaveBeenCalled();
    expect(remote.release).not.toHaveBeenCalled();
    expect(own.remote).toBeDefined();
    expect(emit).not.toHaveBeenCalled();
  });

  it('release on a tab riding nothing or an unknown key does nothing', () => {
    const { managers, remote } = setup();
    const capabilities = caps(managers);
    capabilities.releaseRemoteWorkspace('k1');
    capabilities.releaseRemoteWorkspace('missing');
    expect(remote.release).not.toHaveBeenCalled();
    expect(remoteResources.release).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('closing a joined tab releases through cleanup, and a released one does not', async () => {
    const { own, managers, remote } = setup();
    const capabilities = caps(managers);
    capabilities.joinRemoteWorkspace('k1', SOURCE);
    await closeTabResources(own, managers, new Map());
    expect(remote.closeTab).toHaveBeenCalledWith(OWN);
    remote.closeTab.mockClear();
    capabilities.releaseRemoteWorkspace('k1');
    await closeTabResources(own, managers, new Map());
    expect(remote.closeTab).not.toHaveBeenCalled();
  });
});
