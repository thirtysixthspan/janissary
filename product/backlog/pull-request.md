<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Carry the resolved authorization into editor tabs opened by the MCP file tools so authorized new files can take the create-on-first-save path

Existing Issue: The file executor opens a successfully resolved target through the plain editor opener without attaching the authorized root or launch identity it already computed, so a missing target opens with newFile set but no authorization record and its first save cannot use the authorized create path. Severity: 6/10

Existing Risk: 6/10 - A harness opening a missing file in a not-yet-created directory gets an ENOENT on first save, and every authorized new target skips exclusive creation and the save-time containment re-check, so a competing file produces a suffixed copy instead of the overwrite prompt.

Proposal Risk: 2/10 - The executor passes two already-known values into the editor view and a colocated test pins the authorized-save branch, leaving every other opener and save path unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "carry the resolved authorization into MCP-opened editor tabs". In src/mcp/file-executor.ts, after resolveFileTarget returns a successful target, attach the already-computed root and identity.sourceId to the editor view the context opens — either by extending OpenContext in src/openers/types.ts with an authorization provider that src/openers/editor.ts includes in the view it builds, or by wrapping the context's openEditorTab in the executor so only file-tool calls gain authorizedRoot and sourceId. Use the same harnessFileRoot value already computed; do not recompute containment. Add tests in src/mcp/executor.test.ts that open a missing target in a nested non-existent directory and assert the view carries the root and sourceId, and add a test in src/editor/save.test.ts driving a first save for such a view to pin both parent-directory creation and the create-collision SAVE_CONFLICT_ERROR path. src/editor/save.ts's handling of untitled command-bar editors must stay untouched and its existing tests must keep passing.


* Update the mcp command help so its running-state example and tool description include open and edit

Existing Issue: The in-application help for the mcp command still shows three tools in its running-state block and names only question, memory, and web, while the command renders all five names from the shared registry. Severity: 4/10

Existing Risk: 3/10 - A harness reading the help expects three tools, overlooks the two file tools, and misreads its own tools/list output, so the advertised open and edit capability goes unused.

Proposal Risk: 1/10 - The edit is confined to one help page whose running output is already pinned by a command test and a spec, so the only remaining risk is the page drifting again when a future tool joins the registry.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "update the mcp command help to list open and edit". In help/mcp.md change the running-state example's tools line to question, memory, web, open, edit and extend the following tool-description sentence with open and edit taking a literal path and opening an authorized file in an editor tab, with edit accepting an optional 1-based line, matching product/specs/mcp-server.md. Keep the four-line block shape and the token-safety wording as they are; src/commands/mcp.test.ts already pins the exact command output, so no test change is needed.
