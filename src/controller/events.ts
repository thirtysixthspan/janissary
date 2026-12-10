import { messageBus } from '../bus.js';
import type { TabView } from '../protocol.js';
import type { Sinks } from './types.js';
import type { Managers } from '../managers.js';
import { patchClientLayout } from '../client/layout.js';

// Wires the message-bus subscriptions the Controller needs for the lifetime of the process:
// re-emitting state to clients, notifying on new transcript entries,
// process exit, and PTY data/exit relaying. Split out of the Controller constructor purely to keep
// controller.ts under the file-size guideline; this has no state of its own.
export function wireControllerEvents(
  managers: Managers, sinks: Sinks, tabView?: (label: string) => TabView | undefined,
): void {
  // A transcript write names its tab, and only that tab's view goes out; a plain dirty, or a tab that
  // can no longer be projected, falls back to the full snapshot.
  messageBus.on('state', 'dirty', ({ tab }) => {
    const view = tab === undefined ? undefined : tabView?.(tab);
    if (view && sinks.sendTabView) sinks.sendTabView({ tab: view });
    else sinks.emitState();
  });
  messageBus.on('app', 'exit', () => sinks.exit?.());
  messageBus.on('layout', 'update', ({ type: _type, ...update }) => {
    patchClientLayout(update);
    sinks.sendLayout?.(update);
  });
  messageBus.on('agent', 'run-updated', ({ type: _type, ...update }) => sinks.sendAgentRun?.(update));
  messageBus.on('memory', 'store-ready', ({ memory }) => {
    let changed = false;
    for (const tab of managers.tab.tabs) {
      if (tab.memoryStoreId !== memory) continue;
      tab.memoryReady = true;
      changed = true;
    }
    if (changed) messageBus.emit('state', { type: 'dirty' });
  });
  messageBus.on('fileNavigator', 'collect', (event) => sinks.sendCollectTreeState?.({ id: event.id }));
  messageBus.on('notifications', ['toast', 'clear', 'reveal', 'native-notification'], (event) => {
    if (event.type === 'clear') { sinks.sendToastClear?.(); return; }
    if (event.type === 'reveal') { sinks.sendNotificationsReveal?.(event.dock); return; }
    if (event.type === 'native-notification') {
      sinks.sendNativeNotification?.({
        tab: event.tab,
        from: event.from,
        message: event.message,
        category: event.category,
        desktop: event.desktop,
        volume: event.volume,
      });
      return;
    }
    sinks.sendToast?.({ from: event.from, message: event.message, color: event.color });
  });
  messageBus.on('pty', ['data', 'exit'], (event) => {
    if (event.type === 'data') { sinks.sendPty(event.id, event.data); return; }
    if (event.type !== 'exit') return;
    const harnessTab = managers.tab.harnessTabByPtyId(event.id);
    if (harnessTab) {
      if (harnessTab.runtime?.closing) return;
      sinks.sendPtyExit(event.id, event.exitCode);
      if (harnessTab.remote && harnessTab.harness?.sessionTerminated) return;
      managers.tab.closeTab(managers.tab.tabs.indexOf(harnessTab));
      return;
    }
    sinks.sendPtyExit(event.id, event.exitCode);
    void managers.systemShell.handlePtyExit(event.id);
  });
}
