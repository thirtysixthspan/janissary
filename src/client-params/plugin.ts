import type { z } from 'zod';
import { PLUGIN_SCHEMAS } from '../protocol-schemas/plugin.js';
import { schemaDecoders } from './guards.js';

// These two were the only params guards this codebase had before the table around them existed, and
// `src/message/plugin.ts` re-checks both inside its own dispatch arms. They stay exported
// predicates for that reason, and that module imports them from here so both checks share one
// definition.

export function isPluginIntentParams(
  value: unknown,
): value is z.infer<typeof PLUGIN_SCHEMAS.pluginIntent> {
  return PLUGIN_SCHEMAS.pluginIntent.validate(value);
}

export function isPluginFailedParams(
  value: unknown,
): value is z.infer<typeof PLUGIN_SCHEMAS.pluginFailed> {
  return PLUGIN_SCHEMAS.pluginFailed.validate(value);
}

export const PLUGIN_PARAMS = schemaDecoders(PLUGIN_SCHEMAS);
