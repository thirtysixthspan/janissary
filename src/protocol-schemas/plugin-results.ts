import { z } from 'zod';

const defaultMenuEntry = z.object({ label: z.string(), shortcut: z.literal(true).optional() });

export const PLUGIN_RESULT_SCHEMAS = {
  defaultMenuSelectionAction: z.array(defaultMenuEntry),
  pluginIntent: z.unknown(),
};
