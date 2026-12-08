import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import { messageBus } from '../bus.js';
import { memoryOpenTarget } from '../memory/open.js';
import { refuseDisabledCommand } from '../native-commands/dispatch-policy.js';
import { notify } from '../notifications/index.js';

// A remote store lives on the harness host, so it is opened through the SQL plugin's guarded sibling
// route rather than resolved to a path on this machine. The session and process name the owner; the
// plugin never receives a path or a local copy.
function openRemote(managers: Managers, tab: Tab): void {
  const session = managers.remote.entryOf(tab.label)?.channel.sessionId;
  const process = tab.harness?.ptyId;
  if (session === undefined || process === undefined || tab.memoryStoreId === undefined) return;
  void managers.plugins.openSibling('sql', {
    label: tab.label, command: 'sql',
    memory: { session, process, store: tab.memoryStoreId },
  });
}

export function openMemoryFor(managers: Managers, label: string): void {
  const tab = managers.tab.byLabel(label);
  if (tab?.memoryStoreId === undefined) return;
  const refusal = refuseDisabledCommand(managers, 'sql', 'sql file', label);
  if (refusal !== undefined) return;
  if (tab.remote !== undefined) {
    void openRemote(managers, tab);
    return;
  }
  const target = memoryOpenTarget(tab.memoryStoreId);
  if ('error' in target) {
    const store = tab.memoryStoreId;
    for (const candidate of managers.tab.tabs) {
      if (candidate.memoryStoreId === store) candidate.memoryReady = false;
    }
    messageBus.emit('state', { type: 'dirty' });
    notify(managers, 'manual', label, target.error);
    return;
  }
  void managers.command.executeCommand('sql', `sql file ${target.path}`, label, managers.tab.findIndex(label));
}
