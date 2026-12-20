// File-navigator-domain wire types and RPCs, composed into the shared contract by ../protocol.ts.
import type { FileNavigatorDetail } from '../tab/types.js';

export type FileOpenerChoice = { label: string; command: 'open' | 'edit' | 'edit text' | 'open external' };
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
export type BulkConflictPolicy = 'overwrite-all' | 'skip-conflicts';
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
export type FileNavigatorSelectionRecord = {
  label: string;
  cursor?: string;
  anchor?: string;
  selected: string[];
};

export type ServeDirectoryRequest = { label: string; root: string; relPath: string; address?: string };

export type FileNavigatorRpcCall =
  // Expand/collapse one directory row in a file navigator tab. `index` is the tab's position in the
  // server's full tab list (resolved to a label server-side); `path` is the row's tree-relative path.
  | { method: 'fileNavigatorToggle'; params: { index: number; path: string } }
  // Collapse every expanded directory in a file navigator tab back to just its root.
  | { method: 'fileNavigatorCollapseAll'; params: { index: number } }
  // Pull the tab root's repository up to date from `origin` (the header's pull button), then
  // refresh the tree's rows and git metadata. Fire-and-forget: the outcome surfaces through the
  // next state broadcast, or as a notifications-feed line when the pull fails.
  | { method: 'fileNavigatorPull'; params: { label: string } }
  // Commit and push to `origin` from a file navigator tab: the header's commit button and the row
  // context menu's `Commit to origin` entry alike. `paths` are tree-relative, and an empty list is
  // the header button's whole-tree form; `message` is the text the user approved in the navigator's
  // own field, so the server never prompts. One method rather than two, since the two entry points
  // differ only in the presence of that list. Fire-and-forget: the outcome surfaces through the next
  // state broadcast and as a notifications-feed line.
  | { method: 'fileNavigatorCommit'; params: { label: string; message: string; paths: string[] } }
  // Reports that the header commit button was clicked on a tree whose root has no changes at all:
  // the client, which holds the same changed-count the whole-tree default message is generated
  // from, opens no message field and sends no commit, and asks the server for the `Nothing to
  // commit` notifications line in the commit's own vocabulary. Fire-and-forget.
  | { method: 'fileNavigatorNothingToCommit'; params: { label: string } }
  // Switch which per-row detail a file navigator tab shows (its header's detail button).
  | { method: 'fileNavigatorSetDetail'; params: { index: number; details: FileNavigatorDetail } }
  // Re-root a file navigator tab to the parent directory.
  | { method: 'fileNavigatorReroot'; params: { index: number; path?: string } }
  // Move a file or directory in a file navigator tab into a different directory (drag-and-release).
  // `fromRelPath` is the dragged item's tree-relative path; `toRelPath` is the destination
  // directory's tree-relative path. A same-named entry already at the destination is replaced only
  // when `overwrite` is set (sent from the conflict dialog's confirm); otherwise the reply is
  // `{ conflictPaths }` and nothing moves.
  //
  // The six mutating methods from here to `renameFileNavigatorItem` name the navigator by `label`,
  // not by `index`: a tab closing ahead of it between the client's snapshot and the request would
  // otherwise shift the position onto a different navigator and mutate files under its root. The
  // other filesystem-changing methods — create file or folder, undo and redo — do the same.
  | { method: 'moveFileNavigatorItem'; params: { label: string; fromRelPath: string; toRelPath: string; overwrite?: boolean } }
  | {
      method: 'moveFileNavigatorItems';
      params: {
        label: string;
        sourcePaths: string[];
        destinationPath: string;
        policy?: BulkConflictPolicy;
      };
    }
  // Copy- or cut-paste the clipboard's absolute source paths into a file navigator tab.
  // `destinationPath` is tree-relative to the pasting tab's own root; `sources` are absolute, since
  // the app-wide clipboard's items may live outside that root.
  | {
      method: 'pasteFileNavigatorItems';
      params: {
        label: string;
        sources: string[];
        destinationPath: string;
        mode: 'copy' | 'cut';
        policy?: BulkConflictPolicy;
        sourceHost?: string;
      };
    }
  // Delete a file or directory (recursively) from a file navigator tab, after the client has already
  // confirmed with the user. `relPath` is the tree-relative path of the row being removed.
  | { method: 'deleteFileNavigatorItem'; params: { label: string; relPath: string } }
  | { method: 'deleteFileNavigatorItems'; params: { label: string; paths: string[] } }
  // Rename a file or directory in place. The host checks the actual destination and replies
  // `{ conflict: true }` unless the caller explicitly confirms replacement.
  // `relPath` is the tree-relative path of the row being renamed; `newName` is the bare new name
  // (no path separators).
  | { method: 'renameFileNavigatorItem'; params: { label: string; relPath: string; newName: string; overwrite?: boolean } }
  // List every gitignore-aware file under a file navigator tab's own root, for its Search-files
  // pop-up. Replies (deferred) with `{ paths }` — root-relative, matching the tree's own rows.
  | { method: 'fileNavigatorSearch'; params: { index: number } }
  // Expand every ancestor directory of `relPath` in a file navigator tab (adding to `expanded`,
  // watching, rebuilding); the client separately selects and scrolls to it once the resulting
  // rows arrive. The search pop-up's Enter action.
  | { method: 'revealFileNavigatorItem'; params: { index: number; relPath: string } }
  // `all` suppresses the single-command shortcut so the reply always carries the full choice list,
  // which is what the row context menu's "Open with" entry needs to force the chooser open.
  | { method: 'fileNavigatorOpeners'; params: { index: number; relPath: string; edit: boolean; all?: boolean } }
  | {
      method: 'fileNavigatorOpen';
      params: { index: number; relPath: string; command: FileOpenerChoice['command'] };
    }
  | { method: 'fileNavigatorServeDirectory'; params: ServeDirectoryRequest }
  | { method: 'fileNavigatorCreateFile'; params: { label: string; destination: string } }
  | { method: 'fileNavigatorCreateDirectory'; params: { label: string; destination: string } }
  // What a tab plugin contributes for a whole selection of rows, for the row context menu. Replies
  // with a `FileSelectionAction` when every selected path is a file of one plugin's own claimed
  // types and that plugin contributes an entry, and with `null` otherwise. Resolving never activates
  // the plugin — opening a menu is not a use of it.
  | { method: 'fileNavigatorSelectionAction'; params: { index: number; paths: string[] } }
  // Run the entry the RPC above just offered. The server re-resolves `paths` against the navigator's
  // own root and re-derives the owning plugin, so the client names neither a plugin nor an action
  // the server did not offer it. Fire-and-forget; the plugin's own tab is the result.
  | { method: 'runFileNavigatorSelectionAction'; params: { index: number; paths: string[]; action: string } }
  // Answer to a `collect-tree-state` event: every mounted file navigator's cursor/anchor/selection,
  // tagged with the request `id` so a late reply to an earlier request is discarded.
  // Fire-and-forget — the server sends no reply of its own.
  | { method: 'reportFileNavigatorSelection'; params: { id: number; navigators: FileNavigatorSelectionRecord[] } }
  // Undo/redo the most recent move in a file navigator tab's per-tab undo/redo stack. `overwrite`
  // retries a pending entry after the client has confirmed an overwrite of a conflicting
  // destination; the reply's `result` carries `{ conflict }` when one is found instead.
  | { method: 'undoFileNavigatorItem'; params: { label: string; overwrite?: boolean; skipConflicts?: boolean } }
  | { method: 'redoFileNavigatorItem'; params: { label: string; overwrite?: boolean; skipConflicts?: boolean } }
  // Open a file navigator rooted at the named tab's cwd, triggered by the 📁 button in a
  // harness/tab's metadata row. If a file navigator tab is already open, its root is retargeted
  // to that cwd in place; otherwise a fresh one opens docked in the left sidebar. Either way the
  // resulting file navigator tab is focused. `label` is the requesting tab's own label.
  | { method: 'openFileNavigatorFor'; params: { label: string } }
  // Reveal an edited file in its own file navigator, triggered by the folder button in an editor
  // tab: the server resolves the edited file's navigator, expands its ancestors, and selects it.
  // `label` is the editor tab's label, not a navigator label. `requestOrder` is the client's
  // monotonic order for this request, echoed on the focus hint so a press that happens before the
  // hint arrives can still win. Fire-and-forget: a blocked, vanished, or non-editor label is a
  // silent no-op whose only signal is the next state broadcast.
  | { method: 'revealInFileNavigator'; params: { label: string; requestOrder?: number } }
  // Reports that a reveal's focus hint has been consumed — applied or dropped — so the server can
  // stop broadcasting it to a client that remounts later. `label` is the navigator tab's label, not
  // the editor label `revealInFileNavigator` names. Fire-and-forget.
  | { method: 'fileNavigatorRevealApplied'; params: { label: string; revision: number } };
