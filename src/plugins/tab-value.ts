import type { TabPluginActivation } from './api/index.js';
import { isJsonCompatible } from './json-compatible.js';

function isSettingsObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && isJsonCompatible(value);
}

// Creation and updates validate the payload alike. An update may omit the title to keep the current one.
export function validateTabValue(
  activation: TabPluginActivation,
  value: { title?: string; payload: unknown },
): void {
  if (value.title !== undefined && !value.title.trim()) throw new Error('produced an empty tab title');
  if (!activation.isPayload(value.payload) || !isJsonCompatible(value.payload)) {
    throw new Error('produced an invalid tab payload');
  }
}

// The settings a plugin may save are the same JSON the wire carries, so a stray `undefined` or a
// function never reaches the config file.
export function isPluginSettings(value: unknown): value is Record<string, unknown> {
  return isSettingsObject(value);
}
