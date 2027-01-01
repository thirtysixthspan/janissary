import type { z } from 'zod';
import { EDITOR_SCHEMAS } from '../protocol-schemas/editor.js';
import { schemaDecoders } from './guards.js';

// Kept as an exported predicate rather than an inline decoder because `src/message/plugin.ts`
// re-checks it inside its own dispatch arm, importing it from here so both checks share one
// definition.
export function isEditorPluginFailedParams(
  value: unknown,
): value is z.infer<typeof EDITOR_SCHEMAS.editorPluginFailed> {
  return EDITOR_SCHEMAS.editorPluginFailed.validate(value);
}

export const EDITOR_PARAMS = schemaDecoders(EDITOR_SCHEMAS);
