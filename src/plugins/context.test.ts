import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { getConfig, loadConfig } from '../config.js';
import type { Managers } from '../managers.js';
import { fakeNotificationsHost } from '../notifications/tab-test-fixture.js';
import { NotificationQueue } from '../notifications/queue.js';
import {
  TAB_PLUGIN_API_VERSION,
  TAB_PLUGIN_CAPABILITY_NAMES,
  type TabPluginActivation,
  type TabPluginCapabilityName,
  type TabPluginDeclaration,
  type TabPluginServerCapabilities,
} from './api.js';
import { createPluginContext } from './context.js';
import { sqlManifest } from './sql/manifest.js';
import { HARNESS_NAMES } from '../harness/index.js';
import { BUNDLED_MODEL_CATALOG, type ModelCatalog } from '../models/catalog-file.js';
import { EFFORT_LEVELS } from '../harness/effort-levels.js';
import { messageBus } from '../bus.js';
import { pluginTabByInstanceKey } from '../tab/lookup.js';
import { setPageSnapshot, setPluginBusy } from '../tab/operations.js';
import type { Tab } from '../tab/types.js';
import { TabPluginHost } from './host.js';
import { MANAGER_TAB_RELEASE } from '../managers.js';

const { armEscalation, cancelEscalation } = vi.hoisted(() => ({
  armEscalation: vi.fn(),
  cancelEscalation: vi.fn(),
}));

vi.mock('../harness/idle-notification.js', () => ({
  armHarnessIdleEscalation: armEscalation,
  cancelHarnessIdleEscalation: cancelEscalation,
}));

const origin = { label: 'janus', command: 'fixture' };

function declaration(
  capabilities: readonly TabPluginCapabilityName[],
  notifications?: TabPluginDeclaration['notifications'],
): TabPluginDeclaration {
  return {
    id: 'fixture', version: '1.0.0', apiVersion: TAB_PLUGIN_API_VERSION,
    payloadSchemaVersion: 1, tabLabelPrefix: 'fixture', fileExtensions: { '.fixture': 'text/plain' },
    capabilities, notifications,
  };
}

function makeManagers(modelCatalog: ModelCatalog = BUNDLED_MODEL_CATALOG) {
  const append = vi.fn();
  const tabs = [{ label: 'janus', dotColor: '#fff', log: [] }];
  const modelsFor = (harness: string) => (modelCatalog[harness] ?? [])
    .filter((record) => record.disabled !== true)
    .map((record) => record.id);
  const managers = {
    models: { modelsFor, reload: vi.fn() },
    tab: {
      tabs, append, closeTab: vi.fn(), openPluginTab: vi.fn(), cur: () => tabs[0],
      launchDir: '/repo',
      ...fakeNotificationsHost(tabs),
      pluginTabByInstanceKey: vi.fn((id: string, key: string) =>
        pluginTabByInstanceKey(tabs as unknown as Tab[], id, key)),
      setPluginBusy: vi.fn(setPluginBusy), setPageSnapshot: vi.fn(setPageSnapshot),
      markUnread: vi.fn(() => false), clearUnread: vi.fn(),
    },
    openFile: { runAs: vi.fn(async () => {}) },
    notifications: new NotificationQueue(),
  } as unknown as Managers;
  return { append, managers };
}

function activationFor(): TabPluginActivation {
  return {
    isPayload: () => true, intent: () => null, opener: { inline: () => {}, external: () => {} },
  };
}

function contextFor(
  capabilities: readonly TabPluginCapabilityName[],
  isEnabled: () => boolean = () => true,
  openRequests: string[] = [],
  managers: Managers = makeManagers().managers,
): TabPluginServerCapabilities {
  return createPluginContext(
    managers, declaration(capabilities), activationFor(), origin, isEnabled, { openRequests },
  );
}

// The `capabilities` field is a manifest's statement of its own reach. Enforcing it is what keeps
// that statement meaningful: while every plugin received the whole context regardless, an
// under-declared manifest kept working and the declaration described nothing.
describe('declared capability enforcement', () => {
  it('grants exactly what the declaration asked for', () => {
    const capabilities = contextFor(['note']);

    expect(() => { capabilities.note('allowed'); }).not.toThrow();
    expect(() => { capabilities.openClaimedFiles('clip.fixture'); })
      .toThrow('used capability "openClaimedFiles" without declaring it');
    expect(() => capabilities.configuredViewer())
      .toThrow('used capability "configuredViewer" without declaring it');
    expect(() => capabilities.setUnread('key', true))
      .toThrow('used capability "setUnread" without declaring it');
  });

  it('refuses every capability when the declaration asked for none', () => {
    const capabilities = contextFor([]);

    for (const name of TAB_PLUGIN_CAPABILITY_NAMES) {
      expect(() => (capabilities[name] as () => unknown)())
        .toThrow(`used capability "${name}" without declaring it`);
    }
  });

  it('keeps every capability reachable when the declaration asked for all of them', () => {
    const capabilities = contextFor(TAB_PLUGIN_CAPABILITY_NAMES);

    expect(() => { capabilities.note('fine'); }).not.toThrow();
    expect(capabilities.configuredViewer()).toBe('');
    expect(() => capabilities.rejectRequest('a bad request')).toThrow('a bad request');
  });

  it('disables the plugin when it reaches past its declaration', async () => {
    const { append, managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration(['note'])], {
      fixture: async () => ({
        activate: () => ({
          isPayload: () => true,
          intent: () => null,
          opener: {
            external: () => {},
            inline: (_file: string, capabilities: TabPluginServerCapabilities) => {
              capabilities.openOrFocusTab('key', () => ({ title: 't', payload: {} }));
            },
          },
        }),
      }),
    });

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);

    // A capability violation is the plugin's own mistake, so it crosses the failure boundary
    // rather than being answered as a bad request.
    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled' });
    expect(append).toHaveBeenCalledWith('janus', expect.objectContaining({
      output: 'Tab plugin "fixture" disabled: used capability "openOrFocusTab" without declaring it.',
    }));
  });
});

describe('openMemoryTarget', () => {
  const memory = { session: 'session-1', process: 'remote-pty', store: 'store-1' };
  const memoryOrigin = { ...origin, memory };

  it('returns the origin memory field for the SQL declaration and grants no target without it', () => {
    const { managers } = makeManagers();
    const sql = createPluginContext(
      managers, declaration(sqlManifest.capabilities), activationFor(), memoryOrigin, () => true,
    );
    const undeclared = createPluginContext(
      managers, declaration(['note']), activationFor(), memoryOrigin, () => true,
    );

    expect(sql.openMemoryTarget()).toEqual(memory);
    expect(() => undeclared.openMemoryTarget())
      .toThrow('used capability "openMemoryTarget" without declaring it');
  });

  it('answers no target once the plugin is disabled', () => {
    const { managers } = makeManagers();
    const revoked = createPluginContext(
      managers, declaration(sqlManifest.capabilities), activationFor(), memoryOrigin, () => false,
    );

    expect(revoked.openMemoryTarget()).toBeUndefined();
  });
});

describe('setUnread', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('marks only a plugin-owned tab and arms escalation only when the badge was raised', () => {
    const { managers } = makeManagers();
    const tab = { label: 'shell1' };
    vi.mocked(managers.tab.pluginTabByInstanceKey).mockReturnValue(tab as never);
    vi.mocked(managers.tab.markUnread).mockReturnValue(true);

    contextFor(['setUnread'], () => true, [], managers).setUnread('shell-1', true);

    expect(managers.tab.markUnread).toHaveBeenCalledWith('shell1');
    expect(armEscalation).toHaveBeenCalledWith(managers, 'shell1');
  });

  it('does not arm escalation for an ineligible tab or an unknown instance', () => {
    const { managers } = makeManagers();
    const tab = { label: 'shell1' };
    vi.mocked(managers.tab.pluginTabByInstanceKey).mockReturnValue(tab as never);

    contextFor(['setUnread'], () => true, [], managers).setUnread('shell-1', true);
    expect(armEscalation).not.toHaveBeenCalled();

    vi.mocked(managers.tab.pluginTabByInstanceKey).mockReturnValue(undefined);
    contextFor(['setUnread'], () => true, [], managers).setUnread('other-plugin-tab', true);
    expect(managers.tab.markUnread).toHaveBeenCalledTimes(1);
  });

  it('clears the badge and cancels its pending escalation', () => {
    const { managers } = makeManagers();
    vi.mocked(managers.tab.pluginTabByInstanceKey).mockReturnValue({ label: 'shell1' } as never);

    contextFor(['setUnread'], () => true, [], managers).setUnread('shell-1', false);

    expect(managers.tab.clearUnread).toHaveBeenCalledWith('shell1');
    expect(cancelEscalation).toHaveBeenCalledWith(managers, 'shell1');
  });
});

describe('setBusy', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('lights the dot on a plugin-owned tab and broadcasts the change', () => {
    const { managers } = makeManagers();
    const tab = { label: 'shell1', plugin: { id: 'fixture', instanceKey: 'shell-1' } as { busy?: boolean } };
    vi.mocked(managers.tab.pluginTabByInstanceKey).mockReturnValue(tab as never);
    const emit = vi.spyOn(messageBus, 'emit');

    contextFor(['setBusy'], () => true, [], managers).setBusy('shell-1', true);

    expect(managers.tab.pluginTabByInstanceKey).toHaveBeenCalledWith('fixture', 'shell-1');
    expect(managers.tab.setPluginBusy).toHaveBeenCalledWith(tab, true);
    expect(tab.plugin.busy).toBe(true);
    expect(emit).toHaveBeenCalledWith('state', { type: 'dirty' });
  });

  it('broadcasts nothing when the dot already shows the requested state', () => {
    const { managers } = makeManagers();
    vi.mocked(managers.tab.pluginTabByInstanceKey).mockReturnValue({ label: 'shell1', plugin: {} } as never);
    const emit = vi.spyOn(messageBus, 'emit');

    contextFor(['setBusy'], () => true, [], managers).setBusy('shell-1', false);

    expect(emit).not.toHaveBeenCalled();
  });

  it('ignores an instance key this plugin has no open tab for', () => {
    const { managers } = makeManagers();
    vi.mocked(managers.tab.pluginTabByInstanceKey).mockReturnValue(undefined);
    const emit = vi.spyOn(messageBus, 'emit');

    expect(() => contextFor(['setBusy'], () => true, [], managers).setBusy('gone', true)).not.toThrow();
    expect(emit).not.toHaveBeenCalled();
  });

  it('is refused to a plugin that did not declare it', () => {
    expect(() => contextFor(['note']).setBusy('shell-1', true))
      .toThrow('used capability "setBusy" without declaring it');
  });
});

describe('ownTabKeys', () => {
  function withTabs(tabs: object[]): Managers {
    const { managers } = makeManagers();
    (managers.tab as unknown as { tabs: object[] }).tabs = tabs;
    return managers;
  }

  const tabs = [
    { label: 'janus' },
    { label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } },
    { label: 'other-1', plugin: { id: 'other', instanceKey: 'theirs' } },
    { label: 'fixture-2', plugin: { id: 'fixture', instanceKey: 'two' } },
  ];

  it('answers the instance keys of the calling plugin\'s own open tabs, in strip order', () => {
    expect(contextFor(['ownTabKeys'], () => true, [], withTabs(tabs)).ownTabKeys()).toEqual(['one', 'two']);
  });

  it('answers nothing once the plugin is disabled', () => {
    expect(contextFor(['ownTabKeys'], () => false, [], withTabs(tabs)).ownTabKeys()).toEqual([]);
  });

  it('is refused to a plugin that did not declare it', () => {
    expect(() => contextFor(['note']).ownTabKeys()).toThrow('used capability "ownTabKeys" without declaring it');
  });
});

describe('plugin-owned tab lookups are scoped to the calling plugin', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  const pluginTab = (label: string, id: string, instanceKey: string): Tab => ({
    label, dotColor: '#ddd', log: [], view: 'plugin',
    plugin: { id, instanceKey, schemaVersion: 1, payload: {}, fileRefs: [], sourceLabel: label },
  }) as Tab;

  function owners() {
    const { managers } = makeManagers();
    const own = pluginTab('fixture-1', 'fixture', 'one');
    const other = pluginTab('other-1', 'other', 'theirs');
    managers.tab.tabs.push(own, other);
    return { managers, own, other };
  }

  it('lists only this plugin\'s own instance keys', () => {
    const { managers } = owners();
    expect(contextFor(['ownTabKeys'], () => true, [], managers).ownTabKeys()).toEqual(['one']);
  });

  it('does not busy or snapshot another plugin\'s tab', () => {
    const { managers, own, other } = owners();
    const emit = vi.spyOn(messageBus, 'emit');
    const capabilities = contextFor(['setBusy', 'snapshotTab'], () => true, [], managers);

    capabilities.setBusy('theirs', true);
    capabilities.snapshotTab('theirs', 'leaked');

    expect(other.plugin?.busy).toBeUndefined();
    expect(other.pageSnapshot).toBeUndefined();
    expect(emit).not.toHaveBeenCalled();

    capabilities.setBusy('one', true);
    capabilities.snapshotTab('one', 'mine');
    expect(managers.tab.setPluginBusy).toHaveBeenCalledOnce();
    expect(managers.tab.setPluginBusy).toHaveBeenCalledWith(own, true);
    expect(managers.tab.setPageSnapshot).toHaveBeenCalledWith(own, 'mine');
    expect(own.plugin?.busy).toBe(true);
    expect(own.pageSnapshot).toMatchObject({ text: 'mine' });
  });

  it('does not unread, dock or close another plugin\'s tab', () => {
    const { managers, other } = owners();
    const capabilities = contextFor(['setUnread', 'dockTab', 'closeOwnTab'], () => true, [], managers);

    capabilities.setUnread('theirs', true);
    capabilities.dockTab('theirs', 'right');
    capabilities.closeOwnTab('theirs');

    expect(managers.tab.markUnread).not.toHaveBeenCalled();
    expect(other.dock).toBeUndefined();
    expect(managers.tab.closeTab).not.toHaveBeenCalled();
  });
});

// Everything a plugin produces — a tab payload, an intent result — is broadcast or replied to as
// JSON. Values JavaScript is happy with but JSON is not would be silently rewritten in transit, so
// the host refuses them at the boundary rather than letting a client receive something else.
// Capabilities are revoked the moment a plugin stops being the host's live plugin — after a timeout
// it lost, after disablement, after shutdown. A handler that kept running does not get to keep
// acting through the object it was handed.
describe('capability revocation', () => {
  it('returns each topic zero value after the plugin is disabled', () => {
    const { managers } = makeManagers();
    const activation: TabPluginActivation = {
      isPayload: () => true, intent: () => null,
      opener: { inline: () => {}, external: () => {} },
    };
    const conversations = createPluginContext(
      managers,
      declaration(['topicData'], ['conversations']),
      activation,
      origin,
      () => false,
    );
    expect(conversations.topicData('conversations')).toEqual({
      summaries: [], windows: [], models: [],
    });
  });

  it('turns side-effecting capabilities into no-ops once the plugin is no longer enabled', () => {
    const { managers } = makeManagers();
    const openRequests: string[] = [];
    const revoked = createPluginContext(
      managers,
      declaration(TAB_PLUGIN_CAPABILITY_NAMES),
      { isPayload: () => true, intent: () => null, opener: { inline: () => {}, external: () => {} } },
      origin,
      () => false,
      { openRequests },
    );

    revoked.note('too late');
    revoked.openOrFocusTab('key', () => ({ title: 'late', payload: {} }));
    revoked.openClaimedFiles('clip.fixture');

    expect(managers.tab.append).not.toHaveBeenCalled();
    expect(managers.tab.openPluginTab).not.toHaveBeenCalled();
    expect(openRequests).toEqual([]);
    expect(revoked.configuredViewer()).toBe('');
    expect(revoked.openExternally('/tmp/clip.fixture')).toBe(false);
  });

  it('drops a note and a tab whose originating transcript has already closed', () => {
    const { managers } = makeManagers();
    managers.tab.tabs.length = 0;
    const orphaned = createPluginContext(
      managers,
      declaration(TAB_PLUGIN_CAPABILITY_NAMES),
      { isPayload: () => true, intent: () => null, opener: { inline: () => {}, external: () => {} } },
      origin,
      () => true,
    );

    orphaned.note('nobody is listening');
    orphaned.openOrFocusTab('key', () => ({ title: 'orphan', payload: {} }));
    expect(managers.tab.append).not.toHaveBeenCalled();
    expect(managers.tab.openPluginTab).not.toHaveBeenCalled();
  });

  // The title is the tab's display identity, so an empty one would leave a tab the user cannot name
  // in the strip. Both this and the payload guard run inside the factory wrapper, before the host
  // has created anything — so the tab manager here has to actually call the factory to reach them.
  it('refuses a tab title that is empty or only whitespace', () => {
    const { managers } = makeManagers();
    const openPluginTab = vi.fn((
      _id: string, _prefix: string, _key: string, _schema: number, _source: string,
      factory: (resources: { registerFile(file: string): string }) => unknown,
    ) => { factory({ registerFile: () => '/open/ref' }); });
    managers.tab.openPluginTab = openPluginTab as unknown as typeof managers.tab.openPluginTab;
    const capabilities = createPluginContext(
      managers,
      declaration(TAB_PLUGIN_CAPABILITY_NAMES),
      { isPayload: () => true, intent: () => null, opener: { inline: () => {}, external: () => {} } },
      origin,
      () => true,
    );

    expect(() => { capabilities.openOrFocusTab('key', () => ({ title: '', payload: {} })); })
      .toThrow('produced an empty tab title');
    expect(() => { capabilities.openOrFocusTab('key', () => ({ title: '\t\n ', payload: {} })); })
      .toThrow('produced an empty tab title');
    expect(() => { capabilities.openOrFocusTab('key', () => ({ title: 'fine', payload: {} })); })
      .not.toThrow();
  });

  it('asks the tab manager for an agent name only when the declaration does', () => {
    const { managers } = makeManagers();
    const openPluginTab = managers.tab.openPluginTab as unknown as ReturnType<typeof vi.fn>;
    const activation = activationFor();
    const named = createPluginContext(
      managers, { ...declaration(TAB_PLUGIN_CAPABILITY_NAMES), agentNamedTabs: true }, activation, origin, () => true,
    );
    const plain = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activation, origin, () => true,
    );

    named.openOrFocusTab('one', () => ({ title: 'shell', payload: {} }));
    plain.openOrFocusTab('two', () => ({ title: 'shell', payload: {} }));

    expect(openPluginTab.mock.calls.map((call) => call.at(-1))).toEqual([true, false]);
  });

  // The tab `originTab` reports: a ➕ sibling opened from a plugin tab's intent lands beside that tab
  // and starts from it, even after the tab that created it has closed.
  it('opens from the answering tab when one asked, whatever became of the origin', () => {
    const { managers } = makeManagers();
    managers.tab.tabs.length = 0;
    managers.tab.tabs.push({ label: 'shell1', dotColor: '#fff', log: [] } as unknown as typeof managers.tab.tabs[number]);
    Object.assign(managers.tab, { byLabel: (label: string) => managers.tab.tabs.find((tab) => tab.label === label) });
    const openPluginTab = managers.tab.openPluginTab as unknown as ReturnType<typeof vi.fn>;
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
      { answeringLabel: 'shell1' },
    );

    capabilities.openOrFocusTab('key', () => ({ title: 'shell', payload: {} }));

    expect(openPluginTab).toHaveBeenCalledOnce();
    expect(openPluginTab.mock.calls[0]?.[4]).toBe('shell1');
  });

  it('queues a claimed open for the host rather than running it inside the guarded call', () => {
    const openRequests: string[] = [];
    const capabilities = contextFor(TAB_PLUGIN_CAPABILITY_NAMES, () => true, openRequests);
    capabilities.openClaimedFiles('~/clips/*.fixture');
    expect(openRequests).toEqual(['~/clips/*.fixture']);
  });

  it('opens a line in an editor tab through the ordinary edit pipeline', () => {
    const { managers } = makeManagers();
    const edit = vi.fn();
    (managers.openFile as unknown as { edit: unknown }).edit = edit;
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
    );

    capabilities.openInEditor('/repo/src/a.ts', 42);

    expect(edit).toHaveBeenCalledWith(
      'fixture /repo/src/a.ts:42', '/repo/src/a.ts', 'janus', 42,
    );
  });

  it('refuses a line in a file outside the launch directory', () => {
    const { managers } = makeManagers();
    const edit = vi.fn();
    (managers.openFile as unknown as { edit: unknown }).edit = edit;
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
    );

    // The capability is the plugin's whole reach over the filesystem, so the boundary lives here
    // rather than in each plugin that asks — a plugin holding one must not be able to name any
    // path on the machine and have it opened and served.
    capabilities.openInEditor('/etc/passwd', 1);
    capabilities.openInEditor('/repo/../etc/passwd', 1);
    capabilities.openInEditor('/repo-evil/a.ts', 1);

    expect(edit).not.toHaveBeenCalled();
  });

  it('does nothing for a revoked plugin asking to open a line', () => {
    const { managers } = makeManagers();
    const edit = vi.fn();
    (managers.openFile as unknown as { edit: unknown }).edit = edit;
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => false,
    );

    capabilities.openInEditor('/repo/src/a.ts', 42);

    expect(edit).not.toHaveBeenCalled();
  });

  it('serves the project file list the projectFiles RPC serves to quick open', async () => {
    const { managers } = makeManagers();
    (managers.tab as unknown as { launchDir: string }).launchDir = '/repo';
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
    );

    const list = await capabilities.projectFileList();

    expect(list.root).toBe('/repo');
  });

  it('answers an empty file list to a revoked plugin rather than reading the project', async () => {
    const { managers } = makeManagers();
    (managers.tab as unknown as { launchDir: string }).launchDir = '/repo';
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => false,
    );

    expect(await capabilities.projectFileList()).toEqual({ root: '', paths: [] });
  });

  it('serves the harness launch catalog the launcher dialog reads', () => {
    const { managers } = makeManagers();
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
    );

    const catalog = capabilities.harnessLaunchCatalog();

    expect(Object.keys(catalog.models)).toEqual(HARNESS_NAMES);
    expect(catalog.models.claude).toEqual(managers.models.modelsFor('claude'));
    expect(catalog.efforts).toEqual([...EFFORT_LEVELS]);
  });

  it('returns enabled models from the latest manager catalog', () => {
    const modelCatalog: ModelCatalog = {
      claude: [{ id: 'enabled' }, { id: 'disabled', disabled: true }],
    };
    const { managers } = makeManagers(modelCatalog);
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
    );

    expect(capabilities.harnessLaunchCatalog().models.claude).toEqual(['enabled']);
    modelCatalog.claude = [{ id: 'after-refresh' }];
    expect(capabilities.harnessLaunchCatalog().models.claude).toEqual(['after-refresh']);
  });

  it('re-reads the catalog file before answering, so a catalog fetched elsewhere is offered', () => {
    const modelCatalog: ModelCatalog = { claude: [{ id: 'loaded-at-startup' }] };
    const { managers } = makeManagers(modelCatalog);
    const reload = vi.mocked(managers.models.reload);
    reload.mockImplementation(() => { modelCatalog.claude = [{ id: 'fetched-elsewhere' }]; });
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
    );

    expect(capabilities.harnessLaunchCatalog().models.claude).toEqual(['fetched-elsewhere']);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('answers an empty catalog to a revoked plugin', () => {
    const { managers } = makeManagers();
    const capabilities = createPluginContext(
      managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => false,
    );

    expect(capabilities.harnessLaunchCatalog()).toEqual({ models: {}, efforts: [...EFFORT_LEVELS] });
    expect(managers.models.reload).not.toHaveBeenCalled();
  });

  it('reads and saves settings under the declaring plugin\'s own id', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'context-settings-test-'));
    try {
      loadConfig(directory);
      const capabilities = contextFor(TAB_PLUGIN_CAPABILITY_NAMES);

      expect(capabilities.readSettings()).toEqual({});
      expect(capabilities.saveSettings({ regex: true })).toBe(true);

      expect(capabilities.readSettings()).toEqual({ regex: true });
      expect(getConfig().pluginSettings).toEqual({ fixture: { regex: true } });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('reads nothing and saves nothing for a revoked plugin', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'context-settings-test-'));
    try {
      loadConfig(directory);
      contextFor(TAB_PLUGIN_CAPABILITY_NAMES).saveSettings({ regex: true });
      const revoked = contextFor(TAB_PLUGIN_CAPABILITY_NAMES, () => false);

      expect(revoked.readSettings()).toEqual({});
      expect(revoked.saveSettings({ regex: false })).toBe(false);
      expect(getConfig().pluginSettings).toEqual({ fixture: { regex: true } });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('treats settings that are not a plain JSON object as a plugin bug', () => {
    const capabilities = contextFor(TAB_PLUGIN_CAPABILITY_NAMES);

    for (const value of [null, ['regex'], 'regex', { size: NaN }]) {
      expect(() => capabilities.saveSettings(value as never))
        .toThrow('saved settings that are not a JSON object');
    }
  });

  it('reports a thrown non-Error as a failure without losing what it said', () => {
    const capabilities = contextFor(TAB_PLUGIN_CAPABILITY_NAMES);
    expect(() => capabilities.reportFailure('plain string reason')).toThrow('plain string reason');
    expect(() => capabilities.reportFailure(new Error('already an error')))
      .toThrow('already an error');
  });
});

// A command that names a tab other than its own asks about it through `originTab` with a label, which
// is the only way a plugin learns anything about a tab it was not invoked from — it reaches no tab
// list of its own. Called bare, it answers exactly what it always did.
describe('originTab with a label', () => {
  function managersWith(tabs: unknown[], workspaceProvisioning: (dir: string) => boolean = () => false) {
    const managers = {
      tab: {
        tabs, launchDir: '/repo', cwdOf: () => '/repo/src', workingDirOf: () => '/repo/src',
        byLabel: (label: string) => tabs.find((tab) => tab.label === label),
        byLabelOrAlias: (name: string) => tabs.find((tab) => tab.label?.toLowerCase() === name.toLowerCase()
          || tab.title?.toLowerCase() === name.toLowerCase()),
      },
      remote: {
        workspaceOf: (label: string) => (label === 'remote' || label === 'child-1' ? '/srv/work' : undefined),
        projectedChildOf: (label: string) => (label === 'child-1'
          ? { processId: 'child1', label, directory: '/srv/run-clone' }
          : undefined),
      },
      workspace: { provisioning: workspaceProvisioning },
    } as unknown as Managers;
    return { managers };
  }

  const contextWith = (managers: Managers) => createPluginContext(
    managers, declaration(TAB_PLUGIN_CAPABILITY_NAMES), activationFor(), origin, () => true,
  );

  it('answers the record of the tab the label names', () => {
    const { managers } = managersWith([
      { label: 'shell1', workspaceDir: '/repo/.janissary/workspace/demir', offline: false },
    ]);

    expect(contextWith(managers).originTab('shell1')).toEqual({
      label: 'shell1', cwd: '/repo/src', root: '/repo',
      workspace: { dir: '/repo/.janissary/workspace/demir', offline: false, label: 'demir', display: '$workspace/demir' },
    });
  });

  it('resolves a display alias the way a command naming a tab does', () => {
    const { managers } = managersWith([{ label: 'shell-2', title: 'Reviewer' }]);

    expect(contextWith(managers).originTab('reviewer')).toMatchObject({ label: 'shell-2' });
  });

  it('reads a remote tab workspace from the session, since the tab holds no local directory', () => {
    const { managers } = managersWith([
      { label: 'remote', remote: { address: 'devbox', host: 'devbox' }, offline: false },
    ]);

    expect(contextWith(managers).originTab('remote')).toMatchObject({
      label: 'remote', remote: true, workspace: { dir: '/srv/work' },
    });
  });

  it('answers null for a label no open tab holds', () => {
    const { managers } = managersWith([{ label: 'shell1' }]);

    expect(contextWith(managers).originTab('nobody')).toBeNull();
  });

  it('names the tab\'s view and the plugin behind it, and omits both for one that has neither', () => {
    const { managers } = managersWith([
      { label: 'shell1', view: 'plugin', workspaceDir: '/repo/.janissary/workspace/demir', plugin: { id: 'shell' } },
      { label: 'editor-1', view: 'editor', editor: { name: 'a.txt' } },
    ]);

    expect(contextWith(managers).originTab('shell1')).toEqual({
      label: 'shell1', cwd: '/repo/src', root: '/repo', view: 'plugin', plugin: 'shell',
      workspace: { dir: '/repo/.janissary/workspace/demir', offline: false, label: 'demir', display: '$workspace/demir' },
    });
    expect(contextWith(managers).originTab('editor-1')).toEqual({
      label: 'editor-1', cwd: '/repo/src', root: '/repo', view: 'editor',
    });
  });

  it('names the instance key only for a tab this plugin owns', () => {
    const { managers } = managersWith([
      { label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'mine' } },
      { label: 'other-1', plugin: { id: 'other', instanceKey: 'theirs' } },
    ]);

    expect(contextWith(managers).originTab('fixture-1')).toEqual({
      label: 'fixture-1', cwd: '/repo/src', root: '/repo', plugin: 'fixture', instanceKey: 'mine',
    });
    expect(contextWith(managers).originTab('other-1')).toEqual({
      label: 'other-1', cwd: '/repo/src', root: '/repo', plugin: 'other',
    });
  });

  it('answers a record with no view for a plain agent tab, exactly as before', () => {
    const { managers } = managersWith([{ label: 'agent-1' }]);

    expect(contextWith(managers).originTab('agent-1')).toEqual({
      label: 'agent-1', cwd: '/repo/src', root: '/repo',
    });
  });

  it('reports a local tab whose clone is still landing, and omits the flag once it has', () => {
    const dir = '/repo/.janissary/workspace/demir';
    const cloning = managersWith(
      [{ label: 'shell1', workspaceDir: dir, offline: false }], (asked) => asked === dir,
    );
    const settled = managersWith([{ label: 'shell1', workspaceDir: dir, offline: false }]);

    expect(contextWith(cloning.managers).originTab('shell1')).toEqual({
      label: 'shell1', cwd: '/repo/src', root: '/repo',
      workspace: { dir, offline: false, label: 'demir', display: '$workspace/demir' }, provisioning: true,
    });
    expect(contextWith(settled.managers).originTab('shell1')).toEqual({
      label: 'shell1', cwd: '/repo/src', root: '/repo',
      workspace: { dir, offline: false, label: 'demir', display: '$workspace/demir' },
    });
  });

  it('reports a remote tab whose far-side workspace has not answered, and omits it once it has', () => {
    const landing = managersWith([
      { label: 'remote-1', remote: { address: 'devbox:/srv/project', host: 'devbox' }, offline: false },
    ]);
    const landed = managersWith([
      { label: 'remote', remote: { address: 'devbox:/srv/project', host: 'devbox' }, offline: false },
    ]);

    expect(contextWith(landing.managers).originTab('remote-1')).toMatchObject({
      label: 'remote-1', remote: true, provisioning: true,
    });
    expect(contextWith(landed.managers).originTab('remote')).toMatchObject({
      label: 'remote', remote: true, workspace: { dir: '/srv/work' },
    });
    expect(contextWith(landed.managers).originTab('remote')?.provisioning).toBeUndefined();
  });

  it('answers a projected child\'s own run clone instead of its caller\'s entry workspace', () => {
    const { managers } = managersWith([
      { label: 'remote', remote: { address: 'devbox:/srv/project', host: 'devbox' }, offline: false },
      {
        label: 'child-1', view: 'harness',
        remote: { address: 'devbox:/srv/project', host: 'devbox' }, offline: false,
      },
    ]);

    expect(contextWith(managers).originTab('child-1')).toMatchObject({
      label: 'child-1', remote: true,
      workspace: { dir: '/srv/run-clone', label: 'run-clone', display: '$workspace/run-clone' },
    });
    expect(contextWith(managers).originTab('remote')).toMatchObject({
      label: 'remote', remote: true, workspace: { dir: '/srv/work' },
    });
  });

  it('still answers the invoking tab when called with no label', () => {
    const { managers } = managersWith([{ label: 'janus' }, { label: 'shell1', workspaceDir: '/repo/w' }]);

    expect(contextWith(managers).originTab()).toEqual({ label: 'janus', cwd: '/repo/src', root: '/repo' });
  });
});

// The two reads a plugin tab makes against a remote workspace it rides. Both are answered through the
// channel the tab holds, and both answer null when the tab rides none.
describe('remote workspace capabilities', () => {
  const port = {
    changeSet: vi.fn(() => ({ kind: 'files', files: [] })),
    readFile: vi.fn(async () => new Uint8Array()),
    dispose: vi.fn(),
  };
  const hosts: { dispose(): void }[] = [];
  const makeChannel = () => ({ attachNavigator: vi.fn(), detachNavigator: vi.fn() });

  function managersRiding() {
    const tab = { label: 'diff' };
    const channel = makeChannel();
    const tabs = [tab];
    return {
      tab: {
        tabs, launchDir: '/repo', cwdOf: () => '/repo', workingDirOf: () => '/repo', deleteBusy: vi.fn(),
        byLabel: (label: string) => tabs.find((candidate) => candidate.label === label),
      },
      remote: {
        get: () => channel,
        readyOf: () => Promise.resolve('/srv/work'),
        workspaceOf: () => '/srv/work',
        addressOf: () => ({ address: 'devbox', host: 'devbox' }),
        workspaceLabelOf: () => 'remote',
        entryOf: () => ({
          address: { destination: 'alice@devbox' }, workspaceDir: '/srv/work', workspaceLabel: 'remote',
        }),
      },
    } as unknown as Managers;
  }

  function managersForCleanup(managers: Managers): Managers {
    for (const name of MANAGER_TAB_RELEASE) {
      const registry = managers as unknown as Record<string, { closeTab?: ReturnType<typeof vi.fn> }>;
      registry[name] ??= { closeTab: vi.fn() };
      registry[name].closeTab ??= vi.fn();
    }
    return managers;
  }

  beforeEach(() => {
    vi.resetModules();
    vi.doMock('../file-navigator/remote/port.js', () => ({
      RemoteFileSystemPort: vi.fn(function portFactory() { return port; }),
    }));
    port.changeSet.mockReturnValue({ kind: 'files', files: [] });
    port.readFile.mockResolvedValue(new Uint8Array());
    port.dispose.mockClear();
  });

  afterEach(() => {
    for (const host of hosts) host.dispose();
    hosts.length = 0;
    vi.doUnmock('../file-navigator/remote/port.js');
    vi.resetModules();
  });

  const capabilitiesFor = async (managers: Managers) => {
    const { TabPluginHost: FreshTabPluginHost } = await import('./host.js');
    let capabilities: TabPluginServerCapabilities | undefined;
    const activation = activationFor();
    activation.opener.inline = (_request, context) => { capabilities = context; };
    const host = new FreshTabPluginHost(managers, [declaration(['readWorkspaceChangeSet', 'materializeRemoteFile'])], {
      fixture: async () => ({ activate: () => activation }),
    });
    managers.plugins = host;
    hosts.push(host);
    await host.runOpener('fixture', 'inline', 'test.fixture', { label: 'diff', command: 'open' });
    if (!capabilities) throw new Error('The test opener did not receive its capabilities.');
    return capabilities;
  };

  it('answers the change set the far side sent, unchanged', async () => {
    const capabilities = await capabilitiesFor(managersRiding());

    await expect(Promise.resolve(capabilities.readWorkspaceChangeSet([])))
      .resolves.toEqual({ kind: 'files', files: [] });
    expect(port.changeSet).toHaveBeenCalledWith('/srv/work', [], 'all');
    expect(port.dispose).not.toHaveBeenCalled();
  });

  it('reuses one port while the plugin tab continues riding its channel', async () => {
    const managers = managersRiding();
    const capabilities = await capabilitiesFor(managers);
    const { RemoteFileSystemPort } = await import('../file-navigator/remote/port.js');

    capabilities.readWorkspaceChangeSet([]);
    capabilities.readWorkspaceChangeSet([]);

    expect(RemoteFileSystemPort).toHaveBeenCalledOnce();
    expect(port.changeSet).toHaveBeenCalledTimes(2);
  });

  it('closes the plugin port with its tab while leaving the remote channel available', async () => {
    const managers = managersForCleanup(managersRiding());
    const channel = managers.remote.get('diff');
    const capabilities = await capabilitiesFor(managers);
    const { closeTabResources } = await import('../tab/cleanup.js');
    capabilities.readWorkspaceChangeSet([]);

    await closeTabResources({ label: 'diff' } as never, managers, new Map());

    expect(port.dispose).toHaveBeenCalledOnce();
    expect(managers.remote.get('diff')).toBe(channel);
  });

  it('creates a fresh port when a closed tab label is reused on another channel', async () => {
    const managers = managersForCleanup(managersRiding());
    const capabilities = await capabilitiesFor(managers);
    const { closeTabResources } = await import('../tab/cleanup.js');
    const { RemoteFileSystemPort } = await import('../file-navigator/remote/port.js');
    capabilities.readWorkspaceChangeSet([]);
    await closeTabResources({ label: 'diff' } as never, managers, new Map());
    managers.tab.tabs[0] = { label: 'diff' } as never;
    const nextChannel = makeChannel();
    managers.remote.get = () => nextChannel as never;

    capabilities.readWorkspaceChangeSet([]);

    expect(RemoteFileSystemPort).toHaveBeenCalledTimes(2);
    expect(port.dispose).toHaveBeenCalledOnce();
  });

  it('answers null when the tab rides no channel', async () => {
    const managers = managersRiding();
    const noChannel = { ...managers.remote } as Record<string, unknown>;
    noChannel.get = () => null;
    (managers as { remote: unknown }).remote = noChannel;
    const capabilities = await capabilitiesFor(managers);

    expect(capabilities.readWorkspaceChangeSet([])).toBeNull();
    await expect(capabilities.materializeRemoteFile('a.txt')).resolves.toBeNull();
  });

  it('materializes a remote file to a local path the ordinary openers can open', async () => {
    const cache = mkdtempSync(path.join(tmpdir(), 'janus-remote-cache-'));
    const { initRemoteFileCache, clearRemoteFileCache, isRemoteCacheFile } =
      await import('../file-navigator/remote/file-cache.js');
    initRemoteFileCache(cache);
    port.readFile.mockResolvedValue(new TextEncoder().encode('remote bytes'));
    const capabilities = await capabilitiesFor(managersRiding());

    const local = await capabilities.materializeRemoteFile('src/a.txt');

    expect(local).toBeTruthy();
    expect(readFileSync(local!, 'utf8')).toBe('remote bytes');
    expect(isRemoteCacheFile(local!)).toBe(true);
    // The record the cache leaves names the port the tab rides, so a save from an editor opened out
    // of the diff tab writes back to the workspace for as long as that tab holds the channel.
    clearRemoteFileCache();
    rmSync(cache, { recursive: true, force: true });
  });

  it('does not materialize a read that completes after its tab closes', async () => {
    const cache = mkdtempSync(path.join(tmpdir(), 'janus-remote-cache-'));
    const { initRemoteFileCache, clearRemoteFileCache } =
      await import('../file-navigator/remote/file-cache.js');
    const { closeTabResources } = await import('../tab/cleanup.js');
    const managers = managersForCleanup(managersRiding());
    const { promise, resolve } = Promise.withResolvers<Uint8Array>();
    port.readFile.mockReturnValue(promise);
    initRemoteFileCache(cache);
    const capabilities = await capabilitiesFor(managers);
    const pending = capabilities.materializeRemoteFile('src/late.txt');

    await closeTabResources({ label: 'diff' } as never, managers, new Map());
    resolve(new TextEncoder().encode('too late'));

    await expect(pending).resolves.toBeNull();
    expect(existsSync(path.join(cache, '.janissary', 'remote-files'))).toBe(false);
    clearRemoteFileCache();
    rmSync(cache, { recursive: true, force: true });
  });

  it('releases plugin ports during host shutdown', async () => {
    const managers = managersRiding();
    const capabilities = await capabilitiesFor(managers);
    capabilities.readWorkspaceChangeSet([]);
    managers.plugins.dispose();

    expect(port.dispose).toHaveBeenCalledOnce();
  });

  it('keeps the same tab label independent across two hosts', async () => {
    const first = managersRiding();
    const second = managersRiding();
    const firstCapabilities = await capabilitiesFor(first);
    const secondCapabilities = await capabilitiesFor(second);
    const { RemoteFileSystemPort } = await import('../file-navigator/remote/port.js');

    firstCapabilities.readWorkspaceChangeSet([]);
    secondCapabilities.readWorkspaceChangeSet([]);
    expect(port.dispose).not.toHaveBeenCalled();
    expect(RemoteFileSystemPort).toHaveBeenCalledTimes(2);

    first.plugins.dispose();
    expect(port.dispose).toHaveBeenCalledOnce();
    secondCapabilities.readWorkspaceChangeSet([]);
    expect(RemoteFileSystemPort).toHaveBeenCalledTimes(2);
    second.plugins.dispose();
    expect(port.dispose).toHaveBeenCalledTimes(2);
  });

  it('answers null when the remote file could not be read', async () => {
    port.readFile.mockRejectedValue(new Error('the connection closed'));
    const capabilities = await capabilitiesFor(managersRiding());

    await expect(capabilities.materializeRemoteFile('a.txt')).resolves.toBeNull();
  });
});
