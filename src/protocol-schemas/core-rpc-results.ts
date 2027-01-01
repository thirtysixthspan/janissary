import { z } from 'zod';

export const CORE_RESULT_SCHEMAS = {
  complete: z.object({ newInput: z.string(), newCursor: z.number(), matches: z.array(z.string()) }),
  pluginTerminalAttach: z.boolean(),
  projectFiles: z.object({ root: z.string(), paths: z.array(z.string()) }),
};
