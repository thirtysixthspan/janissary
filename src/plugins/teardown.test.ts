import { assert, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { TabManager } from '../tab/manager.js';
import type { TabPluginActivation, TabPluginDeclaration } from './api/index.js';
import { TAB_PLUGIN_API_VERSION } from './api/index.js';
import { TabPluginHost } from './host/index.js';
import { NotificationQueue } from '../notifications/queue.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';
import { messageBus } from '../bus.js';

const manifest: TabPluginDeclaration = {
  id: 'fixture', version: '1.0.0', apiVersion: TAB_PLUGIN_API_VERSION,
  payloadSchemaVersion: 1, tabLabelPrefix: 'fixture', fileExtensions: { '.fixture': 'text/plain' },
  capabilities: ['openOrFocusTab', 'reportFailure', 'updateTab'],
};

function makeManagers(): Managers {
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers);
  seedRootTab(managers.tab);
  Object.assign(managers, {
    workspace: { remove: vi.fn(), cancel: vi.fn() },
    shell: { close: vi.fn(), closeTab: vi.fn() },
    acp: { close: vi.fn(), closeTab: vi.fn() },
    browser: { closeTab: vi.fn() },
    pty: { closeTab: vi.fn() },
    harness: { closeTab: vi.fn() },
    terminalRuntime: { closeTab: vi.fn() },
    shellTranscript: { closeTab: vi.fn() },
    fileNavigator: { closeTab: vi.fn() },
    editorWatch: { closeTab: vi.fn(), watch: vi.fn() },
    schedule: { delete: vi.fn(), closeTab: vi.fn() },
    questions: { cancelTab: vi.fn(), closeTab: vi.fn(), pendingFor: vi.fn() },
    communication: { closeTab: vi.fn() },
    command: { closeTab: vi.fn() },
    database: { forgetTab: vi.fn(), closeTab: vi.fn(), closeAll: vi.fn() },
    remote: { closeTab: vi.fn() },
    plugins: { closeTab: vi.fn() },
    mcp: { closeTab: vi.fn() },
  } as unknown as Managers);
  return managers;
}

function openFixture(managers: Managers, key: string, file: string, pluginId = 'fixture'): void {
  const prefix = pluginId === 'shell' ? 'janus' : pluginId;
  managers.tab.openPluginTab({
    pluginId, labelPrefix: prefix, instanceKey: key, schemaVersion: 1, sourceLabel: 'janus',
    factory: (resources) => ({
      title: key,
      payload: { resource: resources.registerFile(file) },
    }),
  });
}

describe('plugin teardown', () => {
  it('closes every disabled plugin tab, releases its files, and preserves its failure', async () => {
    const managers = makeManagers();
    openFixture(managers, 'first', '/tmp/first.fixture');
    openFixture(managers, 'second', '/tmp/second.fixture');
    managers.tab.registerFile('/tmp/unrelated.txt');
    const pluginTab = managers.tab.tabs.find((tab) => tab.plugin?.instanceKey === 'first')!;
    const host = new TabPluginHost(managers, [manifest], {});

    host.clientFailed(pluginTab.label, 'client render exploded');

    expect(managers.tab.tabs.filter((tab) => tab.plugin?.id === 'fixture')).toEqual([]);
    expect([...managers.tab.openFiles.values()]).toEqual(['/tmp/unrelated.txt']);
    expect(host.statusFor('fixture')).toEqual({
      state: 'disabled', reason: 'client render exploded',
    });
    await expect(host.intent(pluginTab.label, 'retry', {}))
      .rejects.toThrow('Tab plugin "fixture" disabled: client render exploded.');
  });

  it('releases outstanding queue receipts when the owning plugin is disabled', () => {
    const managers = makeManagers();
    openFixture(managers, 'queued', '/tmp/queued.fixture');
    const pluginTab = managers.tab.tabs.find((tab) => tab.plugin?.instanceKey === 'queued');
    assert(pluginTab, 'The plugin tab was not created.');
    pluginTab.runtime?.queue.push('work');
    const receipt = managers.tab.dequeueCommand(pluginTab.label, 'fixture');
    expect(pluginTab.runtime?.queueReceipts?.size).toBe(1);
    const host = new TabPluginHost(managers, [manifest], {});

    host.clientFailed(pluginTab.label, 'plugin disabled');

    expect(pluginTab.runtime?.queueReceipts?.size).toBe(0);
    expect(receipt).toMatchObject({ line: 'work' });
  });

  it('keeps a core tab when the failed launch shell owns the final central tab', () => {
    const managers = makeManagers();
    const root = managers.tab.tabs[0];
    assert(root, 'The test root tab was not created.');
    root.dock = 'right';
    openFixture(managers, 'launch', '/tmp/launch.fixture', 'shell');
    const shellManifest = { ...manifest, id: 'shell', tabLabelPrefix: 'janus' };
    const host = new TabPluginHost(managers, [shellManifest], {});
    const emit = vi.spyOn(messageBus, 'emit');
    const launchTab = managers.tab.tabs.find((tab) => tab.plugin?.id === 'shell');
    assert(launchTab, 'The launch shell tab was not created.');

    host.clientFailed(launchTab.label, 'launch shell crashed');

    expect(managers.tab.tabs.some((tab) => tab.plugin?.id === 'shell')).toBe(false);
    expect(managers.tab.tabs.some((tab) => tab.view === 'notifications' && !tab.dock)).toBe(true);
    expect(managers.tab.tabs.find((tab) => tab.label === root.label)?.dock).toBe('right');
    expect(managers.tab.cur().view).toBe('notifications');
    expect(managers.tab.openFiles.size).toBe(0);
    expect(emit).not.toHaveBeenCalledWith('app', { type: 'exit' });
    emit.mockRestore();
  });

  it('removes multiple failed central tabs while preserving focus and an unrelated docked tab', () => {
    const managers = makeManagers();
    const root = managers.tab.tabs[0];
    assert(root, 'The test root tab was not created.');
    root.dock = 'left';
    openFixture(managers, 'first-central', '/tmp/first-central.fixture');
    openFixture(managers, 'second-central', '/tmp/second-central.fixture');
    const first = managers.tab.tabs.find((tab) => tab.plugin?.instanceKey === 'first-central');
    assert(first, 'The first plugin tab was not created.');
    const host = new TabPluginHost(managers, [manifest], {});
    const emit = vi.spyOn(messageBus, 'emit');

    host.clientFailed(first.label, 'plugin crashed');

    expect(managers.tab.tabs.filter((tab) => tab.plugin?.id === 'fixture')).toEqual([]);
    expect([...managers.tab.openFiles.values()]).toEqual([]);
    expect(managers.tab.tabs.find((tab) => tab.label === root.label)?.dock).toBe('left');
    expect(managers.tab.cur().view).toBe('notifications');
    expect(managers.tab.activeTab).toBeGreaterThanOrEqual(0);
    expect(managers.tab.activeTab).toBeLessThan(managers.tab.tabs.length);
    expect(emit).not.toHaveBeenCalledWith('app', { type: 'exit' });
    emit.mockRestore();
  });

  it('opens no tab and leaks no file when payload validation fails before mount', async () => {
    const managers = makeManagers();
    const activation: TabPluginActivation = {
      isPayload: () => false,
      opener: {
        inline: (file, capabilities) => {
          capabilities.openOrFocusTab(file, (resources) => ({
            title: 'invalid', payload: { resource: resources.registerFile(file) },
          }));
        },
        external: () => {},
      },
      intent: () => null,
    };
    const host = new TabPluginHost(
      managers, [manifest], { fixture: async () => ({ activate: () => activation }) },
    );

    await host.runOpener('fixture', 'inline', '/tmp/invalid.fixture', {
      label: 'janus', command: 'open invalid.fixture',
    });

    // Counted by view rather than by total: reporting the failure opens the notifications feed.
    expect(managers.tab.tabs.filter((tab) => tab.view === 'plugin')).toHaveLength(0);
    expect(managers.tab.openFiles.size).toBe(0);
    expect(host.statusFor('fixture')).toMatchObject({
      state: 'disabled', reason: 'produced an invalid tab payload',
    });
  });

  it('disables a plugin when updateTab refuses an invalid payload without throwing', async () => {
    const managers = makeManagers();
    openFixture(managers, 'update-refusal');
    const pluginTab = managers.tab.tabs.find((tab) => tab.plugin?.instanceKey === 'update-refusal');
    assert(pluginTab, 'The plugin tab was not created.');
    const activation: TabPluginActivation = {
      isPayload: () => true,
      intent: (_request, capabilities) => {
        capabilities.updateTab('update-refusal', () => ({ payload: { invalid: undefined } }));
        return null;
      },
    };
    const host = new TabPluginHost(
      managers, [manifest], { fixture: async () => ({ activate: () => activation }) },
    );

    await expect(host.intent(pluginTab.label, 'update', {})).resolves.toBeNull();

    expect(host.statusFor('fixture')).toMatchObject({
      state: 'disabled', reason: 'produced an invalid tab payload',
    });
    expect(managers.tab.tabs.some((tab) => tab.plugin?.id === 'fixture')).toBe(false);
  });
});
