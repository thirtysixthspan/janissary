import type { Managers } from '../managers.js';
import { messageBus } from '../bus.js';
import { memoryOpenTarget } from '../memory/open.js';
import { refuseDisabledCommand } from '../native-commands/dispatch-policy.js';
import { notify } from '../notifications/index.js';

export function openMemoryFor(managers: Managers, label: string): void {
  const tab = managers.tab.byLabel(label);
  if (tab?.memoryStoreId === undefined) return;
  const refusal = refuseDisabledCommand(managers, 'sql', 'sql file', label);
  if (refusal !== undefined) return;
  const target = memoryOpenTarget(tab.memoryStoreId);
  if ('error' in target) {
    tab.memoryReady = false;
    messageBus.emit('state', { type: 'dirty' });
    notify(managers, 'manual', label, target.error);
    return;
  }
  void managers.command.executeCommand('sql', `sql file ${target.path}`, label, managers.tab.findIndex(label));
}
