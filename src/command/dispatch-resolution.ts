import type { Managers } from '../managers.js';
import { refuseDisabledCommand } from '../native-commands/dispatch-policy.js';
import type { Resolution } from '../resolve.js';
import { resolveInTab } from './resolve-in-tab.js';

// A Hosts row dispatches `ssh <name>` through the captured path but owns no transcript, so its
// policy responses have to come back through the dispatch result rather than a log entry. Narrow
// the exemption to this one command from this one plugin; every other caller keeps transcript capture.
export function fromHostsTab(managers: Managers, name: string, label: string): boolean {
  return name === 'ssh' && managers.tab.byLabel(label)?.plugin?.id === 'hosts';
}

export function resolveDispatch(
  input: string,
  label: string,
  managers: Managers,
): { resolution: Resolution; refusal: string | undefined } {
  const resolution = resolveInTab(input, label, managers);
  const refusal = resolution.kind === 'empty'
    ? undefined
    : refuseDisabledCommand(managers, input, resolution.cmd, label);
  return { resolution, refusal };
}
