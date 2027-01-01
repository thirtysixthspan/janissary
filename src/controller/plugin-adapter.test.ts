import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { TabManager } from '../tab/manager.js';
import { TAB_PLUGIN_API_VERSION, type TabPluginDeclaration } from '../plugins/api/index.js';
import { TabPluginHost } from '../plugins/host/index.js';
import { createPluginControllerAdapter } from './plugin-adapter.js';
import { NotificationQueue } from '../notifications/queue.js';
import { seedRootTab, seedTestTab } from '../tab/root-tab-test-fixture.js';

const hosts: TabPluginHost[] = [];
afterEach(() => {
  for (const host of hosts) host.dispose();
  hosts.length = 0;
});

const chat: TabPluginDeclaration = {
  id: 'fixture', version: '1.0.0', apiVersion: TAB_PLUGIN_API_VERSION,
  payloadSchemaVersion: 1, tabLabelPrefix: 'fixture', fileExtensions: {},
  defaultMenu: { label: 'Chat about this' }, capabilities: [],
};

function fixture(declarations: TabPluginDeclaration[] = [chat]) {
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers);
  seedRootTab(managers.tab);
  const handler = vi.fn();
  const loader = vi.fn(async () => ({ activate: () => ({
    isPayload: () => true, intent: () => null,
    opener: { inline: () => {}, external: () => {} }, defaultMenuAction: handler,
  }) }));
  const loaders = Object.fromEntries(declarations.map((declaration) => [declaration.id, loader]));
  const host = new TabPluginHost(managers, declarations, loaders);
  hosts.push(host);
  managers.plugins = host;
  const adapter = createPluginControllerAdapter(managers);
  const origin = { label: managers.tab.tabs[0].label, command: 'default menu' };
  return { host, adapter, handler, loader, origin, adapterManagers: managers };
}

describe('default-menu plugin eligibility', () => {
  it('offers declared contributions without loading or activating them', () => {
    const { host, adapter, loader } = fixture();
    expect(adapter.defaultMenuSelectionAction()).toEqual([{ label: 'Chat about this' }]);
    expect(host.statusFor('fixture')?.state).toBe('declared');
    expect(loader).not.toHaveBeenCalled();
  });

  it('keeps active contributions eligible without reactivating them', async () => {
    const { host, adapter, handler, loader, origin } = fixture();
    await host.runDefaultMenuAction('fixture', 'Chat about this', 'selection', origin);
    expect(host.statusFor('fixture')?.state).toBe('active');
    expect(adapter.defaultMenuSelectionAction()).toEqual([{ label: 'Chat about this' }]);
    adapter.runDefaultMenuSelectionAction('next selection', 'Chat about this');
    await vi.waitFor(() => { expect(handler).toHaveBeenCalledTimes(2); });
    expect(handler.mock.calls[1][0]).toBe('next selection');
    expect(loader).toHaveBeenCalledOnce();
  });

  it('omits a disabled contribution and refuses an action offered before failure', async () => {
    const { host, adapter, handler, origin } = fixture();
    const [offered] = adapter.defaultMenuSelectionAction();
    handler.mockImplementation(() => { throw new Error('handler failed'); });
    await host.runDefaultMenuAction('fixture', offered.label, 'selection', origin);
    expect(host.statusFor('fixture')?.state).toBe('disabled');
    expect(adapter.defaultMenuSelectionAction()).toEqual([]);
    const dispatch = vi.spyOn(host, 'runDefaultMenuAction');
    adapter.runDefaultMenuSelectionAction('stale selection', offered.label);
    expect(dispatch).not.toHaveBeenCalled();
    expect(handler).toHaveBeenCalledOnce();
  });

  it('offers every distinct contribution in order and runs the one named by its label', () => {
    const search: TabPluginDeclaration = {
      ...chat, id: 'search', defaultMenu: { label: 'Search for this', order: 1 },
    };
    const shortcutChat: TabPluginDeclaration = {
      ...chat, defaultMenu: { label: 'Chat about this', order: 2, shortcut: true },
    };
    const { host, adapter } = fixture([shortcutChat, search]);
    const dispatch = vi.spyOn(host, 'runDefaultMenuAction').mockResolvedValue();
    expect(adapter.defaultMenuSelectionAction()).toEqual([
      { label: 'Search for this' },
      { label: 'Chat about this', shortcut: true },
    ]);
    adapter.runDefaultMenuSelectionAction('selection', 'Search for this');
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      'search', 'Search for this', 'selection', expect.objectContaining({ command: 'default menu' }),
    );
  });

  it('refuses unknown labels and a label more than one plugin contributes without dispatching', () => {
    const single = fixture();
    const singleDispatch = vi.spyOn(single.host, 'runDefaultMenuAction');
    single.adapter.runDefaultMenuSelectionAction('selection', 'Unknown action');
    expect(singleDispatch).not.toHaveBeenCalled();
    const multiple = fixture([chat, { ...chat, id: 'second' }]);
    const multipleDispatch = vi.spyOn(multiple.host, 'runDefaultMenuAction');
    expect(multiple.adapter.defaultMenuSelectionAction()).toEqual([]);
    multiple.adapter.runDefaultMenuSelectionAction('selection', 'Chat about this');
    expect(multipleDispatch).not.toHaveBeenCalled();
    expect(multiple.loader).not.toHaveBeenCalled();
  });

  describe('origin', () => {
    function withSecondTab() {
      const setup = fixture();
      const dispatch = vi.spyOn(setup.host, 'runDefaultMenuAction').mockResolvedValue();
      const root = setup.origin.label;
      const second = seedTestTab(setup.adapterManagers.tab, 'shell-2');
      setup.adapterManagers.tab.setActiveTab(0);
      return { ...setup, dispatch, root, second };
    }

    it('uses the open tab the request names', () => {
      const { adapter, dispatch, second } = withSecondTab();
      adapter.runDefaultMenuSelectionAction('selection', 'Chat about this', second.label);
      expect(dispatch).toHaveBeenCalledExactlyOnceWith(
        'fixture', 'Chat about this', 'selection', { label: 'shell-2', command: 'default menu' },
      );
    });

    it('falls back to the active tab for an unknown or absent tab', () => {
      const { adapter, dispatch, root } = withSecondTab();
      adapter.runDefaultMenuSelectionAction('selection', 'Chat about this', 'missing-9');
      adapter.runDefaultMenuSelectionAction('selection', 'Chat about this');
      const fallback = { label: root, command: 'default menu' };
      expect(dispatch.mock.calls.map((call) => call[3])).toEqual([fallback, fallback]);
    });
  });
});

describe('pluginFailed', () => {
  it('does nothing for a label with no open tab', () => {
    const { host, adapter } = fixture();
    const clientFailed = vi.spyOn(host, 'clientFailed').mockImplementation(() => {});
    expect(() => { adapter.pluginFailed('closed-1', 'boom'); }).not.toThrow();
    expect(clientFailed).not.toHaveBeenCalled();
  });

  it('forwards a report naming an open tab to the plugin host', () => {
    const { host, adapter, adapterManagers } = fixture();
    const clientFailed = vi.spyOn(host, 'clientFailed').mockImplementation(() => {});
    seedTestTab(adapterManagers.tab, 'image-1');
    adapter.pluginFailed('image-1', 'boom');
    expect(clientFailed).toHaveBeenCalledExactlyOnceWith('image-1', 'boom');
  });
});
