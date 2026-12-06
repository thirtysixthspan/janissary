# Carry a dedicated local rename root into MCP editor views

**Complexity: 3/10** — ~8 production lines across 2 files, 5 requirements and 8 scenarios (p=4.60).

## Goal

An MCP-opened editor carries the source-host authorization root so its saves reach the right host. That root does not exist on this machine, and the editor's own path may sit under a folder that has not been created yet, so deriving a rename containment root from either of them makes the containment check canonicalize a missing directory and throw. Give every MCP editor view a dedicated local root that already exists and contains its file, and keep the check safe when no such root can be derived. A rename of an unsaved nested target then only changes the pending path, while escaping, protected and taken names stay refused. Ordinary command-bar editors and the source-host root used on save are unchanged.

## Requirements

1. A local MCP `edit` or `open` editor view carries a `localRoot` equal to the resolved harness root (its workspace clone, or the launch directory), which already exists and contains the target.
2. A remote MCP editor view carries a `localRoot` equal to the directory that holds its materialized cached copy, which exists once the file is opened.
3. Renaming an unsaved authorized editor whose parent directory does not exist locally does not throw: the tab's pending path and name update, and no remote rename callback runs.
4. Even without an existing local root, a name containing a path separator, `.` or `..`, or a protected name (`.janissary`, `.git`) is still refused, and a target already taken in the folder is still refused.
5. `authorizedRoot` and `sourceId` keep flowing from the editor view into remote writes; an ordinary editor with no authorization record keeps its existing rename behavior.

## Design decisions

- Add a dedicated `localRoot` to the narrow open context in `src/mcp/file-executor.ts` rather than deriving it in the tab layer, because only the executor knows which root actually contains the target on this machine.
- For a local tool use the same `root` returned by `harnessFileRoot` that resolved the target, so the root is guaranteed to exist and to contain the resolved path.
- For a remote tool set the local root in the `open` callback, where `materializeRemoteFile` has produced the real cached path, so the root is the actual containing directory and no second cache-path calculation is needed.
- Keep `localRoot` separate from `authorizedRoot`: the former is the local containment boundary for rename, the latter stays the source-host root forwarded with writes.
- In `refusalReason` skip the canonical containment check when the derived local root is absent on disk, but still apply the protected-name check to the literal name; the same-directory construction and the existing invalid-name check already rule out escapes. This is the fallback for an authorized editor whose local root cannot be supplied.
- Gate the whole local check on an authorization record so a command-bar editor with no `localRoot` keeps skipping it, matching the existing behavior.

## Preserved behavior

1. A saved MCP editor on an authorized root still renames on disk and reports the remote rename through `onRenamed`; the test `renames within the authorized directory and carries the root forward` must keep passing.
2. A rename of an ordinary editor with no authorization record still succeeds without any containment check; the test `renames an ordinary editor with no authorization record` must keep passing.
3. A name with a separator, `..`, a protected name, or an existing sibling is still refused with the same wording; the tests `refuses a name containing a path separator and keeps the file in its folder` and `refuses protected names without creating anything` must keep passing.
4. The source-host root and identity still reach remote writes; the remote write tests in `src/editor/save.test.ts` must keep passing unchanged.

## Assumptions

1. `src/mcp/file-target.ts:18` `harnessFileRoot` returns `launch.workspaceDir || projectDir`, and `src/mcp/file-target.ts:75` `resolveFileTarget` refuses a root it cannot canonicalize, so the local root exists when an editor opens.
2. `src/file-navigator/manager/files.ts:74` `materializeRemoteFile` creates the cached file and its parent directory before `options.open(file)` is called, so `path.dirname(file)` exists when the editor view is built.
3. `src/tab/rename-editor.ts:65` builds the new path with `path.join(path.dirname(editor.path), trimmed)`, so after `invalidName` rejects separators, `.` and `..`, the target cannot leave its own directory.
4. `src/file-read/policy.ts:96` `createRequestedTargetCheck(root)` calls `canonicalPath(root)` at creation and throws for an absent root, which is why the guard must test existence first.

## Existing functionality

1. `src/tab/types.ts:179` `EditorView.localRoot` — the dedicated field already declared for this purpose and unused by production code.
2. `src/mcp/file-executor.ts:18` `fileContext` — the narrow open context whose `openEditorTab` closure spreads the authorization record onto the editor view.
3. `src/tab/rename-editor.ts:30` `refusalReason` — the single rename refusal decision point, already receiving an optional local root.
4. `src/file-read/policy.ts:96` `createRequestedTargetCheck` and `:111` `checkProtectedPath` — the shared containment and protected-name rules.
5. `src/file-navigator/remote/file-cache.ts:47` `materializeRemoteFile` — supplies the real local path of a remote editor's cached copy.

## Implementation steps

1. Extend the authorization record passed through `fileContext` in `src/mcp/file-executor.ts` with an optional `localRoot` that its `openEditorTab` closure spreads onto the editor view. For a local tool pass the resolved `root` as that local root so the view carries the harness root. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. In `openRemoteFile`, set the same optional local root to `path.dirname(file)` inside the `open` callback, just before `openResolved` runs, so a remote editor view carries the directory of its materialized cache copy while `authorizedRoot` and `sourceId` keep their existing values. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Guard the containment branch of `refusalReason` in `src/tab/rename-editor.ts`: when a local root is present but absent on disk, skip `createRequestedTargetCheck` and still return `checkProtectedPath` on the literal name; otherwise keep the current check. Leave the authorization-record gate and the `onRenamed` gate untouched. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add the regression cases in `src/tab/rename-editor.test.ts` and the local-root assertions in `src/mcp/executor.test.ts`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
5. Update the rename paragraph of `product/specs/editor-tab.md` to describe the dedicated local boundary and the unsaved nested case. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The metadata row's rename field and the tab-strip rename keep their existing interaction and wording. The only visible change is that typing a new name on an unsaved nested MCP editor now updates the pending file name instead of failing with an error.

## Tests

- `src/tab/rename-editor.test.ts` — an unsaved authorized editor whose parent directory does not exist renames without throwing, updates its pending path and name, and sends no `onRenamed`; with the same missing directory, a protected name and a separator name are still refused; a saved authorized editor and an ordinary editor keep their existing outcomes. Covers requirements 3–5.
- `src/mcp/executor.test.ts` — a local MCP open and a missing nested edit target carry `localRoot` equal to the project directory alongside the unchanged `authorizedRoot` and `sourceId`. Covers requirement 1.
- `src/mcp/remote-file-port.test.ts` and `src/remote/mcp-relay.test.ts` — keep existing remote editor assertions passing while the editor view gains a local root. Covers requirement 2.

## Out of scope

- Changing how `authorizedRoot` reaches save or the write-file frame.
- Renaming across directories or changing the rename wording.
- User and developer documentation pages.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then in a scratch project open `edit nested/new.txt` through an MCP harness and rename its tab to `draft.txt`: the metadata row and pending path change to `draft.txt`, no error appears and no file or folder is created. Rename it to `.git` and to `sub/draft.txt` and confirm the existing refusals. Save the draft and confirm the file is created at the renamed path on the authorized root.
