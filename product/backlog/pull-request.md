<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep the new rename containment check on a local root so it cannot break renames of editors carrying a source-host authorization root.

Existing Issue: The containment check passes the editor's optional authorization root to createRequestedTargetCheck against a local destination path, but that field is forwarded to the remote host as a source-host root, so a populated value is either absent from the local filesystem and throws during check setup, or fails containment and refuses every rename. Severity: 5/10

Existing Risk: 5/10 - Once a producer attaches the field to remote editors, every rename of those editors throws or is refused as outside the workspace, which also suppresses the remote rename and leaves the cache-retarget path unreachable.

Proposal Risk: 2/10 - Separating the local containment root from the source-host root keeps the remote write policy intact and the check meaningful; the residual hazard is a future producer attaching a local root to the wrong field, which a focused test can catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "use a local containment root for editor rename authorization". In src/tab/rename-editor.ts, stop feeding editor.authorizedRoot into createRequestedTargetCheck; derive the local containment root from the editor's own path or a dedicated local-root field on EditorView in src/tab/types.ts, and continue to use the existing protected-path check so renames to .janissary and .git stay refused. Keep the source-host authorizedRoot carried through src/editor/save.ts and the remote write-file frame untouched, since it authorizes writes on the source host. Add a case to src/tab/rename-editor.test.ts that sets a source-host-style authorization root which does not exist locally and asserts the in-root rename still succeeds, still carries the root forward and still reports onRenamed, plus a case for a target that escapes the local root. No production code assigns the field yet, so make this change before a producer is added. The existing authorization and refusal tests in src/tab/rename-editor.test.ts cover the behavior that must keep passing.
