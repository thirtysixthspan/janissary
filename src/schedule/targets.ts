import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import { ownsTerminal } from '../tab/plugin-terminals.js';
import { supportsCommandQueue } from '../command-queue/support.js';

const COMMAND_VIEWS: ReadonlySet<Tab['view']> = new Set<Tab['view']>([undefined, 'harness']);

export function canRunSchedules(tab: Tab, managers: Managers): boolean {
  if (COMMAND_VIEWS.has(tab.view)) return true;
  return ownsTerminal(tab, managers.pty) && supportsCommandQueue(tab, managers.plugins.declarations);
}
