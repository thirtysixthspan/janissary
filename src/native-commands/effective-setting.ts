import type { CommandSettingsSnapshot } from './settings-types.js';

export type EffectiveCommandSetting = Readonly<{
  effectiveEnabled: boolean;
  effectiveAgentAccess: boolean;
}>;

export function effectiveCommandSetting(
  snapshot: CommandSettingsSnapshot | undefined,
  name: string,
): EffectiveCommandSetting {
  const row = snapshot?.commands.find((entry) => entry.name === name);
  return {
    effectiveEnabled: row?.effectiveEnabled ?? true,
    effectiveAgentAccess: row?.effectiveAgentAccess ?? true,
  };
}
