import { z } from 'zod';

const suggestHunk = z.object({ anchor: z.string(), replacement: z.string() });

export const EDITOR_RESULT_SCHEMAS = {
  editorPersonas: z.object({ names: z.array(z.string()) }),
  editorSuggest: z.object({ hunks: z.array(suggestHunk) }),
};
