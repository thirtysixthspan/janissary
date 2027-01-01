import { z } from 'zod';
import { FILE_NAVIGATOR_OPEN_COMMAND } from './file-navigator.js';

const batchResult = z.object({
  total: z.number(),
  failedPaths: z.array(z.string()),
  failureReasons: z.record(z.string(), z.string()).optional(),
});
const moveConflict = z.object({ fromRelPath: z.string(), toRelPath: z.string() });
const bulkMoveResult = z.union([
  batchResult,
  z.object({ conflictPaths: z.array(z.string()) }),
]);
const undoRedoResult = batchResult.partial().and(z.object({
  conflict: moveConflict.optional(),
  conflicts: z.array(moveConflict).optional(),
}));
const openerChoice = z.object({ label: z.string(), command: FILE_NAVIGATOR_OPEN_COMMAND });
const selectionAction = z.object({ label: z.string(), action: z.string() });

export const FILE_NAVIGATOR_RESULT_SCHEMAS = {
  deleteFileNavigatorItems: batchResult,
  fileNavigatorCreateDirectory: z.string().nullable(),
  fileNavigatorOpeners: z.object({
    command: z.enum(['open', 'edit', 'open external']).optional(),
    choices: z.array(openerChoice),
  }),
  fileNavigatorSearch: z.object({ paths: z.array(z.string()) }),
  fileNavigatorSelectionAction: selectionAction.nullable(),
  moveFileNavigatorItem: bulkMoveResult,
  moveFileNavigatorItems: bulkMoveResult,
  pasteFileNavigatorItems: bulkMoveResult,
  renameFileNavigatorItem: z.union([
    batchResult,
    z.object({ conflict: z.literal(true) }),
  ]),
  redoFileNavigatorItem: undoRedoResult,
  undoFileNavigatorItem: undoRedoResult,
};
