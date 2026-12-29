import type { AcpRunSnapshotRow } from './types.js';
import { NATIVE_ACP_COMMANDS } from '../plugins/roles/shared.js';
import { effectiveCommandSetting } from '../native-commands/effective-setting.js';
import type { CommandSettingsSnapshot } from '../native-commands/settings-types.js';

export function coreSnapshotRows(settings: CommandSettingsSnapshot | undefined): AcpRunSnapshotRow[] {
  if (settings === undefined) return [];
  return NATIVE_ACP_COMMANDS.map((name) => {
    const setting = effectiveCommandSetting(settings, name);
    return { name, effectiveEnabled: setting.effectiveEnabled, effectiveAgentAccess: setting.effectiveAgentAccess };
  });
}
