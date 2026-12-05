# Save MCP editors back to their remote host and end writes on close

**Complexity: 5/10** — ~100 added lines across 7 files with 5 requirements and 10 scenarios (p=5.66).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md`, `expose-the-existing-open-and-edit-commands-over-mcp-2-editor-policy-wiring-and-types.md`, `expose-the-existing-open-and-edit-commands-over-mcp-3-atomic-first-save-and-conflict.md`.

## Scope expansions

Files this work unit touches beyond those named in the original steps, each with its reason:

- `src/file-navigator/filesystem-port.ts` — `FileSystemPort.writeFile` needs a typed optional editor-policy argument so `saveRemote` can hand the cached `authorizedRoot` and `sourceId` to the remote port; the local port keeps ignoring it.
- `src/file-navigator/remote/port-reads.ts` — this is the sibling write-forwarding helper the design asks for, and `remoteWriteFile` already lives here, so it is extended to place the editor identity on the `write-file` frame rather than duplicating a second helper that would push `port.ts` past its line ceiling.
- `product/specs/editor-tab.md` — one sentence naming the closed-harness save refusal so the behavior changed here is reflected in the functional spec; subplan 15 still owns final specs/help consolidation.

## Goal

Write a text editor backed by a cached remote file back to that file on its own host, keep the unsaved draft and the cached copy safe when the write fails or the harness goes away, and retire the save route when the owning port is released. A closed harness leaves the editor visible but refuses further writes with `The remote connection ended.`

## Requirements

1. Saving an editor backed by a remote file sends the content to that file on its original host through the port held in the cache record; the local cached copy changes only after the remote confirms the write.
2. A failed or refused remote save keeps the editor open and dirty and reports the reason through a notification on the editor; it never signals success or drops the draft.
3. A refused remote write never updates the cache before the remote host confirms it, and never reports success.
4. When the calling harness closes, its editor and draft stay visible, but every further write through the released port is refused with `The remote connection ended.`
5. The authorization root and source identity stored on the cache record are applied to every save, including a rename of the cached path, before a request is sent.

## Design decisions

- Extend the remote branch of `saveFile` at `src/editor/save.ts:42` rather than adding a second save path. Forward the optional editor-policy field added in `expose-the-existing-open-and-edit-commands-over-mcp-2-editor-policy-wiring-and-types.md` through `RemoteFileSystemPort.writeFile` (`src/file-navigator/remote/port.ts:148`).
- `src/file-navigator/remote/port.ts` has 198 counted code lines, so do not add a method there: extract the write forwarding into a small sibling helper under `src/file-navigator/remote/` and keep `writeFile` a one-line delegation. Do not compact existing code.
- Replace the private `closed` boolean at `src/file-navigator/remote/port.ts:41` with a stored close reason in the same change that updates its readers (`dispose` at line 57, `request` at line 217, `onClose` at line 74). `dispose` uses `CLOSED_REASON` and `onClose` uses `ENDED_REASON` from `src/file-navigator/remote/port-requests.ts:21`; the save path surfaces `ENDED_REASON` at line 22.
- Reuse `forgetRemoteFilesOf` at `src/file-navigator/remote/file-cache.ts:75` at the existing port-release sites (`src/file-navigator/open.ts`, `src/file-navigator/manager/profile.ts`, `src/plugins/remote-capabilities.ts`) rather than adding a second retirement call. The cached files stay on disk so the editor and draft survive.
- Keep the existing notification path in `saveRemote` at `src/editor/save.ts:110`; do not invent a second error surface.

## Preserved behavior

1. A failed remote editor save still leaves the dirty draft visible and never signals success or discards it. Keep `keeps the editor draft when remote write-back fails` in `src/file-navigator/remote/file-cache.test.ts` passing.
2. A refused remote write leaves the cached copy unchanged and never updates it before the remote host confirms. Keep `leaves the cached copy unchanged when the remote refuses the write` in `src/file-navigator/remote/file-cache.test.ts` passing.

## Assumptions

1. `src/editor/save.ts:42` calls `remote.filesystem.writeFile(remote.root, remote.relPath, Buffer.from(content))` with a fourth `expectedHash` only on an ordinary save, and calls `finish()` only after a successful result.
2. `src/file-navigator/remote/file-cache.ts:75` defines `forgetRemoteFilesOf(filesystem)` and deletes every record whose `record.filesystem` matches.
3. `src/file-navigator/remote/port.ts:41` holds `private closed = false;`, set in `dispose` at line 57 and `onClose` at line 74.
4. `src/file-navigator/remote/port-requests.ts:22` defines `export const ENDED_REASON = 'The remote connection ended.';`.
5. `src/file-navigator/remote/file-cache.ts:7` defines `RemoteFileRecord` with `root`, `relPath`, `label` and `filesystem`.

## Existing functionality

1. `src/editor/save.ts:110` `saveRemote` — the existing write-back and failure notification.
2. `src/file-navigator/remote/file-cache.ts:50` `remoteFileFor` — the lookup from a cached local file to its owning port record.
3. `src/file-navigator/remote/file-cache.ts:75` `forgetRemoteFilesOf` — the existing route retirement.
4. `src/file-navigator/remote/port-requests.ts:21` `CLOSED_REASON` and line 22 `ENDED_REASON` — the two existing close wordings.
5. `src/remote/filesystem/write-file-operation.ts:6` `writeFileOperation` — the descriptor whose optional editor field from the wiring subplan carries the policy.
6. `src/editor/save.ts:50` `ORPHANED_REMOTE_SAVE_REASON` — the existing refusal for a cache whose navigator has closed.

## Implementation steps

1. Extract the remote write-forwarding from `src/file-navigator/remote/port.ts` into a sibling helper that also passes the optional editor-policy field, keeping `writeFile` a one-line delegation. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Replace the `closed` boolean with a stored reason in `src/file-navigator/remote/port.ts`, updating `dispose`, `onClose` and `request` in the same change so `ENDED_REASON` reaches a refused save and `CLOSED_REASON` still reaches a disposed request. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Extend the remote branch of `saveFile` in `src/editor/save.ts` to apply the record's authorized root and source identity to the write and to forward them through the descriptor; keep the cache write inside the existing success callback. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Confirm the port-release sites in `src/file-navigator/open.ts`, `src/file-navigator/manager/profile.ts` and `src/plugins/remote-capabilities.ts` already retire records through `forgetRemoteFilesOf`, and give the new editor record the same `filesystem` identity so it is covered without a second call. Add tests that a released port's save reports `The remote connection ended.` while the editor and draft remain. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The editor tab at `web/src/editor/EditorTab.tsx` stays mounted with its dirty buffer when the remote side ends; the failure appears in the metadata row's error slot driven by `saveError` in `web/src/editor/useEditorFile.ts:57`. No new surface is added.

## Tests

- `src/file-navigator/remote/file-cache.test.ts` — keep `keeps the editor draft when remote write-back fails` and `leaves the cached copy unchanged when the remote refuses the write` passing, and add a case where a released port's save reports `The remote connection ended.`. Covers requirements 2–4.
- `src/editor/save.test.ts` — the remote branch writes to the record's root and relPath, applies the stored authorization, and calls `finish()` only on success. Covers requirements 1 and 5.
- `src/file-navigator/remote/port.test.ts` — `onClose` settles outstanding writes with `ENDED_REASON` and `dispose` with `CLOSED_REASON`. Covers requirement 4.
- `src/remote/filesystem/operations.test.ts` — the optional editor field is decoded when present and dropped when absent. Covers requirement 5.

## Out of scope

- Reopening the same remote file from a different harness; the later editor-reuse subplan owns it.
- Rename policy for MCP editors; the next subplan owns it.
- Scoped bearer issuance and revocation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project open a remote `notes.txt`, edit and save it, and confirm the originating host's file changes while the cache follows only after success. Make the remote write fail and confirm the dirty draft stays with a notification. Close the remote harness while the editor is dirty and press Save: the error reads `The remote connection ended.` and the buffer is still dirty.
