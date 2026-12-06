# Constrain MCP editor renames to the authorized directory

**Complexity: 4/10** — ~60 added lines across 5 files with 3 requirements and 8 scenarios (p=5.04).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md`, `expose-the-existing-open-and-edit-commands-over-mcp-2-editor-policy-wiring-and-types.md`, `expose-the-existing-open-and-edit-commands-over-mcp-3-atomic-first-save-and-conflict.md`, `expose-the-existing-open-and-edit-commands-over-mcp-4-remote-writeback-and-lifecycle.md`.

## Goal

Keep a rename of an MCP-opened editor inside the authorized root and on the same directory as its target. An unsaved target only changes its pending path, a real target is renamed on its own host, the cached record follows only after that host confirms, and a protected or escaping name is refused before anything moves.

## Requirements

1. A rename of an MCP-opened editor stays in the target's directory; a name containing a separator, `.` or `..`, or one that would leave the authorized root, is refused before any filesystem or remote change.
2. A rename of a target that does not yet exist on disk only updates the pending save path; it sends no remote rename and creates no folder or file.
3. For a target on a remote host, the cache path and record are retargeted only after the source host confirms the rename; a refusal or failure leaves both the cache and the remote file as they were.

## Design decisions

- Put the check in `renameEditorTab` at `src/tab/rename-editor.ts:46`, which already computes `newPath` as `path.join(path.dirname(editor.path), trimmed)` at line 59 and already refuses `INVALID_NAME_REASON` and `NAME_TAKEN_REASON`. Add the authorization check beside `refusalReason` at line 29 using `createRequestedTargetCheck` from `src/file-read/policy.ts:96` and `checkProtectedPath` at line 111, so the same containment, secret and protected rules used on open apply on rename.
- Do not add a remote rename for an unsaved target. `renameEditorTab` only calls `existsSync(editor.path)` before `renameSync` (line 62), so gate the `onRenamed` callback the same way: no disk target means no request.
- Keep `retargetRemoteFile` in `src/editor/remote-rename.ts:10` as the single place that moves a cache record; call `retargetRemoteFileRecord` (`src/file-navigator/remote/file-cache.ts:56`) only after a successful result. Reuse its existing refusal notification for a conflict or error. On a failed remote rename keep the current behavior: the editor keeps its new name, the cache record still points at the original remote path, and the next save still reaches that file. Do not add a silent revert of the tab path.
- Leave the command-bar rename flow untouched: it passes through the same `renameEditorTab`, and ordinary editors have no authorization record, so the new check is a no-op for them.

## Preserved behavior

1. None found. Both existing rename test suites keep passing unchanged; the new policy applies only to editors carrying an authorization record.

## Assumptions

1. `src/tab/rename-editor.ts:59` builds `const newPath = path.join(path.dirname(editor.path), trimmed);`, so the requested name cannot leave its directory by construction.
2. `src/tab/rename-editor.ts:62` calls `renameSync` only when `existsSync(editor.path)` is true.
3. `src/file-read/policy.ts:96` exports `createRequestedTargetCheck(root)` and line 111 exports `checkProtectedPath(relative)`.
4. `src/editor/remote-rename.ts:10` defines `retargetRemoteFile(managers, oldPath, newPath)` and calls `retargetRemoteFileRecord` before sending the remote rename.
5. `src/file-navigator/remote/file-cache.ts:56` defines `retargetRemoteFileRecord(oldFile, newFile)` as a pure record move.

## Existing functionality

1. `src/tab/rename-editor.ts:29` `refusalReason` — the existing refusal decision point.
2. `src/file-read/policy.ts:96` `createRequestedTargetCheck` and line 111 `checkProtectedPath` — the shared containment and protected-path rules.
3. `src/editor/remote-rename.ts:10` `retargetRemoteFile` — the existing remote rename and notification.
4. `src/file-navigator/remote/file-cache.ts:56` `retargetRemoteFileRecord` — the existing cache retarget.
5. `src/file-navigator/file-operation-result.ts` `INVALID_NAME_REASON` and `NAME_TAKEN_REASON` — the existing refusal literals.

## Implementation steps

1. Extend `refusalReason` in `src/tab/rename-editor.ts` to accept the optional authorization root and refuse a target that fails `createRequestedTargetCheck` or `checkProtectedPath`, before the existing `existsSync` and `renameSync` calls. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Gate the `onRenamed` callback in `renameEditorTab` on the target existing on disk, so an unsaved MCP target only changes its pending path and sends no remote rename. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Move the `retargetRemoteFileRecord` call in `src/editor/remote-rename.ts` after a successful `filesystem.rename` result, keeping the existing conflict and failure notifications. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add cases to `src/tab/rename-editor.test.ts` and `src/editor/rename-remote.test.ts` for same-directory success, separator and `..` refusal, protected path refusal, unsaved retarget with no request, and a failed remote rename leaving the cache in place. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The metadata row's rename input at `web/src/editor/EditorMetaRow.tsx` is unchanged; an authorization refusal appears in the existing error text returned by `renameEditorTab`, with focus returned to the buffer through `onRenameCancel`.

## Tests

- `src/tab/rename-editor.test.ts` — same-directory rename, separator and `..` refusal, escaping or protected target refusal, and the ordinary editor path with no authorization record. Covers requirements 1–2.
- `src/editor/rename-remote.test.ts` — unsaved target sends no request, successful rename retargets the cache, failed or conflicting rename leaves cache and remote untouched. Covers requirements 2–3.
- `src/file-navigator/remote/file-cache.test.ts` — keep the existing record assertions while the retarget happens later. Covers requirement 3.

## Out of scope

- Renaming across directories; the target stays in its own directory.
- Remote write-back and bearer lifecycle, owned by earlier subplans.
- A new rename dialog or new refusal wording.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project open a remote `notes.txt` and rename it to `draft.txt`: the remote file and cache follow. Open a missing `new.txt`, rename it to `draft.txt`, then save: only the final path is created, with no remote rename. Try a name with `..` or `.janissary` and confirm the refusal names the existing reason and nothing moves.
