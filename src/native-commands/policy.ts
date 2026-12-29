import { resolveApplicationCommand } from '../application-commands.js';
import type { ApplicationCommandRow } from '../shared/application-commands.js';
import type { CommandSettingsSnapshot } from './settings-types.js';
import { effectiveCommandSetting } from './effective-setting.js';

export function disabledApplicationCommand(
  input: string,
  snapshot: CommandSettingsSnapshot | undefined,
  fallbackName?: string,
): ApplicationCommandRow | undefined {
  const row = resolveApplicationCommand(input.replace(/^\//u, ''))
    ?? (fallbackName === undefined ? undefined : resolveApplicationCommand(fallbackName));
  if (!row) return undefined;
  return effectiveCommandSetting(snapshot, row.name).effectiveEnabled ? undefined : row;
}
