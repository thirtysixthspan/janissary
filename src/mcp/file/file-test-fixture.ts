import { vi } from 'vitest';
import type { Managers } from '../../managers.js';
import { OpenFileManager } from '../../open/file-manager.js';
import { TabPluginHost } from '../../plugins/host/index.js';
import { makeHarnessTab } from '../../tab/index.js';
import { TabManager } from '../../tab/manager.js';
import { seedRootTab } from '../../tab/root-tab-test-fixture.js';

// The wiring every MCP file suite builds the same way: a tab manager seeded with the root
// tab, a `build` harness tab in group review, an editor-watch stub, an open-file manager,
// and a real plugin host over a `nativeCommandSettings` stub. The host is tracked in the
// caller's `hosts` array so the suite keeps owning disposal in its own `afterEach`.
export function installTestPluginHost(managers: Managers, hosts: TabPluginHost[]): TabPluginHost {
  managers.nativeCommandSettings = {
    subscribe: () => () => {},
  } as unknown as Managers['nativeCommandSettings'];
  managers.plugins = new TabPluginHost(managers);
  hosts.push(managers.plugins);
  return managers.plugins;
}

export function mcpFileFixture(root: string, hosts: TabPluginHost[], workspaceDir: string | undefined = root) {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers, root);
  seedRootTab(managers.tab);
  managers.tab.tabs.push(makeHarnessTab(
    'build', '#00f', 2, 2, '#0f0',
    { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' },
    workspaceDir, 'review',
  ));
  managers.tab.activeTab = 0;
  Object.assign(managers, { editorWatch: { watch: vi.fn() } } as unknown as Managers);
  managers.openFile = new OpenFileManager(managers);
  installTestPluginHost(managers, hosts);
  return { managers, tm: managers.tab };
}
