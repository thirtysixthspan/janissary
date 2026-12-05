<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the remote editor cache record when a rename is refused or still in flight, so the renamed editor stays saveable.

Existing Issue: The rename moves the local file and editor path synchronously but retargets the remote cache record only after the source host confirms, so a save during that window or after any refusal finds no record and is rejected as if its navigator had closed. Severity: 6/10

Existing Risk: 6/10 - A user who renames and saves promptly gets a misleading closed-navigator error with no write, and after a refused or conflicting rename every later save of that editor stays blocked until the user reopens it from the navigator.

Proposal Risk: 2/10 - The change stays inside the cache helper, the rename flow and the save path, all with colocated tests; the remaining hazard is a second rename while the first is still pending, which the added consecutive-rename test pins.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "keep a renamed remote editor saveable when its rename is refused or pending". In src/editor/remote-rename.ts, re-key the local cache record to the new path as soon as the local rename happens, and only advance the record's remote relPath inside the success branch; keep the refusal notification for the conflict, failure and thrown-error branches. In src/file-navigator/remote/file-cache.ts, split the current retargetRemoteFileRecord into a local re-key and a remote-relPath update so a refusal leaves the record reachable at the new local path while its relPath still names the unchanged remote file. Coordinate saves issued while a remote rename is pending through the editor save path in src/editor/save.ts so they target the pending remote name instead of being refused as orphaned, and make a second rename while the first is pending retarget the record to the latest path. Add tests in src/editor/rename-remote.test.ts for a save immediately after rename without waiting, a save after a refused and a conflicting rename, and two consecutive renames, and state the save behavior after a refused rename in product/specs/editor-tab.md. The existing confirmed-rename, orphaned-save and authorization tests in src/editor/rename-remote.test.ts, src/editor/save.test.ts and src/tab/rename-editor.test.ts cover the behavior that must keep passing.


* Keep the new rename containment check on a local root so it cannot break renames of editors carrying a source-host authorization root.

Existing Issue: The containment check passes the editor's optional authorization root to createRequestedTargetCheck against a local destination path, but that field is forwarded to the remote host as a source-host root, so a populated value is either absent from the local filesystem and throws during check setup, or fails containment and refuses every rename. Severity: 5/10

Existing Risk: 5/10 - Once a producer attaches the field to remote editors, every rename of those editors throws or is refused as outside the workspace, which also suppresses the remote rename and leaves the cache-retarget path unreachable.

Proposal Risk: 2/10 - Separating the local containment root from the source-host root keeps the remote write policy intact and the check meaningful; the residual hazard is a future producer attaching a local root to the wrong field, which a focused test can catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "use a local containment root for editor rename authorization". In src/tab/rename-editor.ts, stop feeding editor.authorizedRoot into createRequestedTargetCheck; derive the local containment root from the editor's own path or a dedicated local-root field on EditorView in src/tab/types.ts, and continue to use the existing protected-path check so renames to .janissary and .git stay refused. Keep the source-host authorizedRoot carried through src/editor/save.ts and the remote write-file frame untouched, since it authorizes writes on the source host. Add a case to src/tab/rename-editor.test.ts that sets a source-host-style authorization root which does not exist locally and asserts the in-root rename still succeeds, still carries the root forward and still reports onRenamed, plus a case for a target that escapes the local root. No production code assigns the field yet, so make this change before a producer is added. The existing authorization and refusal tests in src/tab/rename-editor.test.ts cover the behavior that must keep passing.
