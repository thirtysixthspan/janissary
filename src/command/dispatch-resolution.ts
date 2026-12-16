import type { Managers } from '../managers.js';
import { refuseDisabledCommand } from '../native-commands/dispatch-policy.js';
import type { Resolution } from '../resolve.js';
import { resolveInTab } from './resolve-in-tab.js';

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
