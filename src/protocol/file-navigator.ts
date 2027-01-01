// File-navigator-domain wire types and RPCs, composed into the shared contract by ../protocol.ts.
import type { FILE_NAVIGATOR_SCHEMAS } from '../protocol-schemas/file-navigator.js';
import type { RpcCalls, RpcParams } from '../protocol-schemas/rpc-types.js';

type Params<Method extends keyof typeof FILE_NAVIGATOR_SCHEMAS> = RpcParams<typeof FILE_NAVIGATOR_SCHEMAS, Method>;

export type FileOpenerChoice = { label: string; command: Params<'fileNavigatorOpen'>['command'] };
// How activating one file navigator row resolves (see the `fileNavigatorOpeners` RPC): either a
// single command the client runs straight away, or the fallback options it renders as a chooser.
// A declaration may replace the normal edit gesture with `open external`; video uses it because a
// plain-text editor is useless for a binary container.
// A third case is the forced chooser the RPC's `all` flag asks for ("Open with" in the row's
// context menu): the single-command shortcut is suppressed even for a claimed extension, and the
// registered opener's own action is offered as a choice alongside the two fallbacks.
export type FileOpenerResolution = { command?: 'open' | 'edit' | 'open external'; choices: FileOpenerChoice[] };
// What a tab plugin contributes for a whole file navigator selection (see the
// `fileNavigatorSelectionAction` RPC): the label to draw in the row context menu, and the action
// name to send back when it is activated. `null` when the selection resolves to no such entry —
// empty, mixed, containing a directory, or owned by a plugin contributing nothing for a selection.
// Deliberately carries no plugin identity: the run RPC re-resolves the paths server-side, so the
// client can only ever ask for the entry it was just offered.
export type FileSelectionAction = { label: string; action: string };
export type BulkConflictPolicy = NonNullable<Params<'pasteFileNavigatorItems'>['policy']>;
export type PasteMode = Params<'pasteFileNavigatorItems'>['mode'];
export type BatchResult = {
  total: number;
  failedPaths: string[];
  failureReasons?: Record<string, string>;
};
export type BulkMoveResult = BatchResult | { conflictPaths: string[] };
export type MoveConflict = { fromRelPath: string; toRelPath: string };
export type UndoRedoResult = Partial<BatchResult> & {
  conflict?: MoveConflict;
  conflicts?: MoveConflict[];
};
export type RenameFileNavigatorResult = BatchResult | { conflict: true };

// The six file-navigator mutation RPCs that answer with a result. Keep the result paired with its
// method so both the dispatcher and client request adapter can check their side of the contract.
export type FileNavigatorMutationResults = {
  moveFileNavigatorItem: BulkMoveResult;
  moveFileNavigatorItems: BulkMoveResult;
  pasteFileNavigatorItems: BulkMoveResult;
  renameFileNavigatorItem: RenameFileNavigatorResult;
  undoFileNavigatorItem: UndoRedoResult;
  redoFileNavigatorItem: UndoRedoResult;
};

// One navigator's client-side selection, keyed by its stable tab label rather than its position.
// Paths are relative to that tree's root, matching the server's own `expanded` vocabulary.
export type FileNavigatorSelectionRecord = Params<'reportFileNavigatorSelection'>['navigators'][number];

export type ServeDirectoryRequest = Params<'fileNavigatorServeDirectory'>;

export type FileNavigatorRpcCall = RpcCalls<typeof FILE_NAVIGATOR_SCHEMAS>;
