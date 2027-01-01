import { z } from 'zod';

const byLabel = z.object({ label: z.string() });
const byRelPath = z.object({ label: z.string(), relPath: z.string() });
const byPaths = z.object({ label: z.string(), paths: z.array(z.string()) });
const byDestination = z.object({ label: z.string(), destination: z.string() });
const undoRedo = z.object({
  label: z.string(),
  overwrite: z.boolean().optional(),
  skipConflicts: z.boolean().optional(),
});
const conflictPolicy = z.enum(['overwrite-all', 'skip-conflicts']);
export const FILE_NAVIGATOR_OPEN_COMMAND = z.enum(['open', 'edit', 'edit text', 'open external']);

// One navigator's reported selection: the tab label it belongs to, its selected tree-relative
// paths, and the optional cursor/anchor rows.
const selectionRecord = z.object({
  label: z.string(),
  selected: z.array(z.string()),
  cursor: z.string().optional(),
  anchor: z.string().optional(),
});

export const FILE_NAVIGATOR_SCHEMAS = {
  // Navigator requests use the tab label so closing an earlier tab cannot redirect an action.
  // Expand or collapse the directory at the tree-relative path.
  fileNavigatorToggle: z.object({ label: z.string(), path: z.string() }),
  // Collapse every expanded directory in a file navigator tab back to just its root.
  fileNavigatorCollapseAll: byLabel,
  // Pull the tab root's repository up to date from `origin` (the header's pull button), then
  // refresh the tree's rows and git metadata. Fire-and-forget: the outcome surfaces through the
  // next state broadcast, or as a notifications-feed line when the pull fails.
  fileNavigatorPull: byLabel,
  // Commit and push to `origin` from a file navigator tab: the header's commit button and the row
  // context menu's `Commit to origin` entry alike. `paths` are tree-relative, and an empty list is
  // the header button's whole-tree form; `message` is the text the user approved in the navigator's
  // own field, so the server never prompts. One method rather than two, since the two entry points
  // differ only in the presence of that list. Fire-and-forget: the outcome surfaces through the next
  // state broadcast and as a notifications-feed line.
  fileNavigatorCommit: z.object({ label: z.string(), message: z.string(), paths: z.array(z.string()) }),
  // Reports that the header commit button was clicked on a tree whose root has no changes at all:
  // the client, which holds the same changed-count the whole-tree default message is generated
  // from, opens no message field and sends no commit, and asks the server for the `Nothing to
  // commit` notifications line in the commit's own vocabulary. Fire-and-forget.
  fileNavigatorNothingToCommit: byLabel,
  // Switch which per-row detail a file navigator tab shows (its header's detail button).
  fileNavigatorSetDetail: z.object({ label: z.string(), details: z.enum(['name', 'size', 'modified', 'permissions']) }),
  // Re-root a file navigator tab to the parent directory.
  fileNavigatorReroot: z.object({ label: z.string(), path: z.string().optional() }),
  // Move a file or directory in a file navigator tab into a different directory (drag-and-release).
  // `fromRelPath` is the dragged item's tree-relative path; `toRelPath` is the destination
  // directory's tree-relative path. A same-named entry already at the destination is replaced only
  // when `overwrite` is set (sent from the conflict dialog's confirm); otherwise the reply is
  // `{ conflictPaths }` and nothing moves.
  moveFileNavigatorItem: z.object({
    label: z.string(),
    fromRelPath: z.string(),
    toRelPath: z.string(),
    overwrite: z.boolean().optional(),
  }),
  moveFileNavigatorItems: z.object({
    label: z.string(),
    sourcePaths: z.array(z.string()),
    destinationPath: z.string(),
    policy: conflictPolicy.optional(),
  }),
  // Copy- or cut-paste the clipboard's absolute source paths into a file navigator tab.
  // `destinationPath` is tree-relative to the pasting tab's own root; `sources` are absolute, since
  // the app-wide clipboard's items may live outside that root.
  pasteFileNavigatorItems: z.object({
    label: z.string(),
    sources: z.array(z.string()),
    destinationPath: z.string(),
    mode: z.enum(['copy', 'cut']),
    policy: conflictPolicy.optional(),
    sourceHost: z.string().optional(),
  }),
  // Delete a file or directory (recursively) from a file navigator tab, after the client has already
  // confirmed with the user. `relPath` is the tree-relative path of the row being removed.
  deleteFileNavigatorItem: byRelPath,
  deleteFileNavigatorItems: byPaths,
  // Rename a file or directory in place. The host checks the actual destination and replies
  // `{ conflict: true }` unless the caller explicitly confirms replacement.
  // `relPath` is the tree-relative path of the row being renamed; `newName` is the bare new name
  // (no path separators).
  renameFileNavigatorItem: z.object({
    label: z.string(),
    relPath: z.string(),
    newName: z.string(),
    overwrite: z.boolean().optional(),
  }),
  // List every gitignore-aware file under a file navigator tab's own root, for its Search-files
  // pop-up. Replies (deferred) with `{ paths }` — root-relative, matching the tree's own rows.
  fileNavigatorSearch: byLabel,
  // Expand every ancestor directory of `relPath` in a file navigator tab (adding to `expanded`,
  // watching, rebuilding); the client separately selects and scrolls to it once the resulting
  // rows arrive. The search pop-up's Enter action.
  revealFileNavigatorItem: byRelPath,
  // `all` suppresses the single-command shortcut so the reply always carries the full choice list,
  // which is what the row context menu's "Open with" entry needs to force the chooser open.
  fileNavigatorOpeners: z.object({
    label: z.string(),
    relPath: z.string(),
    edit: z.boolean(),
    all: z.boolean().optional(),
  }),
  fileNavigatorOpen: z.object({
    label: z.string(),
    relPath: z.string(),
    command: FILE_NAVIGATOR_OPEN_COMMAND,
  }),
  fileNavigatorServeDirectory: z.object({
    label: z.string(),
    root: z.string(),
    relPath: z.string(),
    address: z.string().optional(),
  }),
  fileNavigatorCreateFile: byDestination,
  fileNavigatorCreateDirectory: byDestination,
  // What a tab plugin contributes for a whole selection of rows, for the row context menu. Replies
  // with a `FileSelectionAction` when every selected path is a file of one plugin's own claimed
  // types and that plugin contributes an entry, and with `null` otherwise. Resolving never activates
  // the plugin — opening a menu is not a use of it.
  fileNavigatorSelectionAction: byPaths,
  // Run the entry the RPC above just offered. The server re-resolves `paths` against the navigator's
  // own root and re-derives the owning plugin, so the client names neither a plugin nor an action
  // the server did not offer it. Fire-and-forget; the plugin's own tab is the result.
  runFileNavigatorSelectionAction: z.object({ label: z.string(), paths: z.array(z.string()), action: z.string() }),
  // Answer to a `collect-tree-state` event: every mounted file navigator's cursor/anchor/selection,
  // tagged with the request `id` so a late reply to an earlier request is discarded.
  // Fire-and-forget — the server sends no reply of its own.
  reportFileNavigatorSelection: z.object({ id: z.int(), navigators: z.array(selectionRecord) }),
  // Undo/redo the most recent move in a file navigator tab's per-tab undo/redo stack. `overwrite`
  // retries a pending entry after the client has confirmed an overwrite of a conflicting
  // destination; the reply's `result` carries `{ conflict }` when one is found instead.
  undoFileNavigatorItem: undoRedo,
  redoFileNavigatorItem: undoRedo,
  // Open a file navigator rooted at the named tab's cwd, triggered by the 📁 button in a
  // harness/tab's metadata row. If a file navigator tab is already open, its root is retargeted
  // to that cwd in place; otherwise a fresh one opens docked in the left sidebar. Either way the
  // resulting file navigator tab is focused. `label` is the requesting tab's own label.
  openFileNavigatorFor: byLabel,
  // Reveal an edited file in its own file navigator, triggered by the folder button in an editor
  // tab: the server resolves the edited file's navigator, expands its ancestors, and selects it.
  // `label` is the editor tab's label, not a navigator label. `requestOrder` is the client's
  // monotonic order for this request, echoed on the focus hint so a press that happens before the
  // hint arrives can still win. Fire-and-forget: a blocked, vanished, or non-editor label is a
  // silent no-op whose only signal is the next state broadcast.
  revealInFileNavigator: z.object({ label: z.string(), requestOrder: z.int().optional() }),
  // Reports that a reveal's focus hint has been consumed — applied or dropped — so the server can
  // stop broadcasting it to a client that remounts later. `label` is the navigator tab's label, not
  // the editor label `revealInFileNavigator` names. Fire-and-forget.
  fileNavigatorRevealApplied: z.object({ label: z.string(), revision: z.int() }),
};
