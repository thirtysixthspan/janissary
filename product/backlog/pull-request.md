<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Refresh the description's file-target anchors that shifted when the missing-root repair added code and tests.

Existing Issue: The description cites the in-root symlink case, the canonical recheck block, and the empty-workspace and just-over-ceiling cases at line ranges that now name the missing-root test, the new early-return guard, and unrelated tests, so those claims cannot be checked against the code. Severity: 4/10

Existing Risk: 5/10 - A reviewer follows an anchor, lands on a different assertion, and either distrusts a correct claim or concludes the behavior is unpinned when it is pinned elsewhere.

Proposal Risk: 2/10 - The anchors then name the current lines; a later edit to the same files can shift them again, which only a fresh read at review time catches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "repoint the description's stale file-target anchors after the missing-root repair". Re-read the live body with gh pr view and the files at the PR head, then change only the cited anchors: point the in-root symlink claim at the canonical-target block in src/mcp/file-target.ts and at the in-root symlink case in src/mcp/file-target.test.ts; point the empty-workspace and project-root resolution claim at the harnessFileRoot and empty-workspace cases in src/mcp/file-target.test.ts; point the just-over-ceiling claim at the size-refusal case in src/mcp/file-target.test.ts. Leave every transcript sentence, the code, tests, specs, help page, pending plan and PR title untouched, and apply the body through the body-file path. Verify by reading each new anchor at HEAD and confirming the named test or code path proves its sentence, and that no other anchor changed.


* Deliver the plan's dedicated local rename root so renaming an unsaved nested MCP editor updates the pending path instead of throwing.

Existing Issue: The editor view defines an optional localRoot that no production code sets, and a rename of an MCP editor carrying an authorization root falls back to the directory of the editor path, which a containment check canonicalizes up front and throws on when that directory does not yet exist. Severity: 6/10

Existing Risk: 6/10 - An authorized edit of a missing nested target opens a clean editor, and renaming its unsaved name from the metadata row throws instead of changing the pending save path, breaking the new-file rename flow the plan and spec describe while leaving no file or folder behind.

Proposal Risk: 3/10 - A dedicated local root still has to be chosen and carried for every opener; a wrong root could either allow an escaping rename or refuse a valid one.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "carry a dedicated local rename root into MCP editor views". Set localRoot on the narrow open context in src/mcp/file-executor.ts for both local and remote file tools to an existing local directory that contains the editor path, the harness root or launch directory locally and the materialized cache directory remotely, so src/tab/rename-editor.ts uses it instead of deriving the root from the editor path. If a dedicated root cannot be supplied, guard the containment check in src/tab/rename-editor.ts against an absent local directory and skip it for an unsaved target while still refusing names with separators, dot segments and protected names. Add a regression in src/tab/rename-editor.test.ts that renames an unsaved authorized editor whose parent directory does not exist and asserts no throw, an updated pending path and no onRenamed call, plus a case that an escaping or protected name is still refused. Keep the source-host authorization root flowing to remote writes in src/editor/save.ts and leave ordinary command-bar renames unchanged.


* Preserve the shared-channel remote port when a harness label is reattached so an existing editor's write route cannot be orphaned.

Existing Issue: The close releaser drops the label's port entry but leaves the port attached when its channel is still shared, so a later tool port for the same label creates a second port under the same session id and overwrites the channel's navigator listener, orphaning the write route held by an already-open editor. Severity: 5/10

Existing Risk: 5/10 - A harness that closed while another tab held its channel can be reattached under the same label; an editor from the first harness then sends saves through a session whose replies go to the newer port, so the save never settles while the draft stays dirty.

Proposal Risk: 3/10 - Retaining the entry for an attached channel keeps a port alive for the channel's lifetime, which is the same lifetime the editor's write route already needs, and the entry is still removed when the channel ends.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "preserve the shared-channel remote port when a harness label is reattached". In src/mcp/remote-file-port.ts, make the close releaser keep the label's map entry while its channel is still attached instead of deleting it, so a later remoteFileToolPort call for the same label and channel reuses the existing port and its navigator listener, while the ended-channel path still deletes and disposes the port. Add a regression in src/mcp/remote-file-port.test.ts that closes a harness on a still-attached channel, calls remoteFileToolPort again for that label, and asserts the same port is returned, one navigator listener remains, and a save through the original record still receives its reply. Keep the ended-channel, no-port and channel-replacement cases passing and leave the close ordering in src/mcp/manager.ts unchanged.
