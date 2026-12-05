# Keep a renamed remote editor saveable when its rename is refused or pending

**Complexity: 5/10** — ~45 added lines across 3 production files, 7 requirements and 8 test scenarios (p=5.32).

## Goal

A remote navigator's cached file is re-keyed to the editor's new local name the moment the local rename happens, while the remote path it writes back to advances only when the source host confirms. Saves issued during the in-flight rename wait for it and then write to its settled name; saves after a refusal or conflict keep writing to the unchanged remote file. The renamed editor therefore never falls into the orphaned-cache state that currently rejects every later save.

## Requirements

1. When a cached remote editor is renamed on disk, its cache record is immediately reachable at the new local path even before the source host answers.
2. The record's remote relative path still names the original remote file until the source host confirms the rename.
3. On confirmation the record's remote relative path advances to the new remote name, preserving the cached root, authorization identity, label and filesystem route.
4. A save issued while the remote rename is in flight waits for it and then writes to the settled remote name, and never raises the orphaned-cache refusal.
5. A save after a refused, conflicting or thrown-away rename writes to the original remote file, still through the re-keyed record, and the existing refusal notification is unchanged.
6. A second rename while the first is still pending re-keys the record to the latest local path and renames the remote file from the first rename's settled path to the latest name.
7. A rename of an editor whose target is not yet on disk still sends no remote rename and sends no cache re-key.

## Design decisions

- Re-keying and remote-path updating are separate cache operations so the local rename is visible synchronously while the remote identity stays unchanged until confirmation.
- The rename function owns an in-memory map from the record's current local path to a promise of the remote path the in-flight rename will settle on; the promise resolves to the original path for every refusal branch.
- A second rename takes the pending promise of the first as its source, so the remote rename chain follows the source host's actual current name, and a stale confirmation cannot overwrite a later record path.
- `saveFile` waits on the pending promise before resolving the cache record, then repeats its normal write path; the wait ends before the promise map is cleared, so recursion terminates.
- The existing `retargetRemoteFileRecord` remains as the composed re-key-plus-advance helper for callers that only rename after confirmation.

## Preserved behavior

1. A confirmed remote rename still writes through the new remote name and the same cached authorization. `src/editor/rename-remote.test.ts` "retargets the cache only after the source host confirms the rename" must keep passing.
2. A cached copy whose navigator closed is still refused as orphaned. `src/editor/save.test.ts` orphaned remote save case must keep passing.
3. Renaming an editor that carries a source-host authorization root still reports `onRenamed` and keeps the root on the tab. `src/tab/rename-editor.test.ts` "sends onRenamed only for a target that exists on disk" must keep passing.
4. Authorization is forwarded on every remote write. `src/editor/save.test.ts` "writes to the record root and relPath with the cached authorization, finishing only on success" must keep passing.

## Assumptions

1. `src/editor/remote-rename.ts:10` `retargetRemoteFile` is called only after `renameEditorTab` has moved the local file and retargeted the tab, so the record can be re-keyed at call time.
2. `src/editor/save.ts:38` `remoteFileFor(filePath)` is the only save-time route to the remote host, so a save that finds a record at the new local path is writable without any new route.
3. `src/file-navigator/remote/file-cache.ts:58` `records` is keyed by `path.resolve(file)`, so every re-key and lookup resolves its path first.
4. `src/file-navigator/filesystem-port.ts:201` `writeFile` creates a missing target, so a refused rename can keep writing to the original remote path without recreating anything.

## Existing functionality

1. `src/file-navigator/remote/file-cache.ts:58` `retargetRemoteFileRecord` already moves a record and derives the new relative name from the new local basename; split it into two helpers.
2. `src/editor/remote-rename.ts:17` the existing async rename and notification branches already report conflict, refusal and thrown errors; keep them and add the re-key before them.
3. `src/editor/save.ts:47` `saveRemote` already writes through the resolved record and only advances local state on success; reuse it unchanged after waiting.
4. `src/maybe-promise.ts` `MaybePromise` already permits a save to be asynchronous, so waiting on a pending rename needs no caller change.

## Implementation steps

1. In `src/file-navigator/remote/file-cache.ts`, extract `rekeyRemoteFileRecord(oldFile, newFile)` that moves the unchanged record to the new local key, and `updateRemoteFileRelPath(file, relPath)` that replaces only the relative path on the record at a local key; express `retargetRemoteFileRecord` in terms of both. Keep the exported return types and path resolution. Repository check: `$janissary/scripts/run.mjs check-diff`.
2. In `src/editor/remote-rename.ts`, hold `pendingRenames` as a map from a resolved local path to a promise of the settled remote relative path and export a reader for it. At the start of `retargetRemoteFile`, re-key the record to the new local path, take any pending promise registered at the old path, and register a new chained promise at the new path; delete the map entry when that promise settles. Repository check: `$janissary/scripts/run.mjs check-diff`.
3. In the same file, make the chained promise wait for an earlier rename when present, issue the rename from the earlier promise's settled path (or the original relative path), and advance the record's relative path only on success while keeping the conflict, refusal and error notification text for every failure branch. Repository check: `$janissary/scripts/run.mjs check-diff`.
4. In `src/editor/save.ts`, wait on the pending rename promise for the save's local path before resolving the cache record, then rerun the ordinary save path so the write uses the settled remote name. Repository check: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/editor/rename-remote.test.ts` — add a case that starts a rename with a deferred remote answer, saves immediately without waiting, resolves the rename and expects the write at the new remote name with no orphaned refusal.
- `src/editor/rename-remote.test.ts` — add cases that save after a refused and after a conflicting rename and expect the write at the original remote name plus the existing notification and a record reachable at the new local path; adjust the existing refusal and conflict assertions for the new record location.
- `src/editor/rename-remote.test.ts` — add a case with two consecutive renames while the first answer is deferred, expecting re-key to the latest local path, remote renames from the original name to the middle name and then to the latest name, and a final save at the latest remote name.
- `src/editor/save.test.ts` and `src/tab/rename-editor.test.ts` — run their existing confirmed-rename, orphaned-save, authorization and `onRenamed` cases as preserved behavior.

## Out of scope

- Changing the authorization root check in `src/tab/rename-editor.ts`; that is a separate backlog entry.
- Changing the remote port, write-file frame, or any wire contract.
- Editing user or developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then drive a scratch app: open a file from a remote navigator, rename it in the metadata row, save immediately while the rename is outstanding and confirm the write reaches the new remote name; rename again to a name the remote host refuses, save, and confirm the editor writes to the unchanged remote file and shows the rename refusal notification instead of `its file navigator is closed`.
