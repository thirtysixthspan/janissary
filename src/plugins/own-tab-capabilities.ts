import type { Managers } from '../managers.js';
import { closeQuitsApp } from '../tab/placement.js';
import { armHarnessIdleEscalation, cancelHarnessIdleEscalation } from '../harness/idle-notification.js';
import type { TabPluginDeclaration, TabPluginServerCapabilities } from './api/index.js';
import { ownedPluginTabs } from '../tab/lookup.js';
import { settleInBackground } from '../background.js';
import { errorFirstLine } from '../error-text.js';
import { notify } from '../notifications/index.js';

// The capabilities that act on one of this plugin's own tabs, each addressed by instance key the way
// `updateTab` is: the badge, the busy dot, where the tab sits, the server-only snapshot a monitor
// watching it feeds on, and closing it — plus the list of those keys still open. Grouped because they
// are one shape — resolve the tab, do one thing to it — and because they depend on nothing beyond
// what they are handed.

export function ownTabCapabilities(input: {
  managers: Managers;
  declaration: TabPluginDeclaration;
  isEnabled: () => boolean;
}): Pick<TabPluginServerCapabilities, 'setUnread' | 'setBusy' | 'dockTab' | 'snapshotTab' | 'closeOwnTab' | 'ownTabKeys'> {
  const { managers, declaration, isEnabled } = input;
  return {
    setUnread: (instanceKey, unread) => {
      if (!isEnabled()) return;
      const tab = managers.tab.pluginTabByInstanceKey(declaration.id, instanceKey);
      if (!tab) return;
      if (unread) {
        if (managers.tab.markUnread(tab.label)) armHarnessIdleEscalation(managers, tab.label);
      } else {
        managers.tab.clearUnread(tab.label);
        cancelHarnessIdleEscalation(managers, tab.label);
      }
    },
    // The dot only, on the plugin's own record: a broadcast goes out when it changes, and nothing the
    // host routes by — the tab's runtime busy flag — moves with it.
    setBusy: (instanceKey, busy) => {
      if (!isEnabled()) return;
      const tab = managers.tab.pluginTabByInstanceKey(declaration.id, instanceKey);
      if (!tab || (tab.plugin.busy ?? false) === busy) return;
      managers.tab.setPluginBusy(tab, busy);
    },
    // Placement, addressed like `setBusy` so a plugin reaches only its own tab, and delegating to the
    // same `setDock` the client's dock-cycle control uses — there is still one docking path.
    dockTab: (instanceKey, dock) => {
      if (!isEnabled()) return;
      const [owned] = ownedPluginTabs(managers.tab.tabs, declaration.id, instanceKey);
      if (owned) managers.tab.setDock(owned.index, dock);
    },
    // Server-only transient state, addressed like `setBusy`. It never reaches `buildTabView`, so
    // writing it neither marks the view dirty nor sends anything to a client.
    snapshotTab: (instanceKey, text) => {
      if (!isEnabled()) return;
      const tab = managers.tab.pluginTabByInstanceKey(declaration.id, instanceKey);
      if (tab) managers.tab.setPageSnapshot(tab, text);
    },
    // The ordinary close path, never awaited so a `notify` handler's budget is not spent on release,
    // and never the close that quits the app.
    closeOwnTab: (instanceKey) => {
      if (!isEnabled()) return;
      const [owned] = ownedPluginTabs(managers.tab.tabs, declaration.id, instanceKey);
      if (!owned || closeQuitsApp(managers.tab.tabs, owned.index)) return;
      const { label } = owned.tab;
      const closing = managers.tab.closeTab(owned.index);
      if (closing) settleInBackground(closing, (error) => {
        notify(managers, 'tab', label, `${errorFirstLine(error)}.`);
      });
    },
    // Every instance key the shared ownership helper finds, so a plugin learns only what is open of its own.
    ownTabKeys: () => {
      if (!isEnabled()) return [];
      return ownedPluginTabs(managers.tab.tabs, declaration.id).map(({ tab }) => tab.plugin.instanceKey);
    },
  };
}
