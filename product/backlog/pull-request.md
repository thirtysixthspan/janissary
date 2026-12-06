<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Qualify the pull request description's missing-target claim so it does not promise a clean editor for a remote harness.

Existing Issue: The description states that an authorized missing target opens as a clean new-file editor created on first save without limiting the claim to a local harness, while a remote harness's edit of a missing source-host file is refused by the port's read before any editor opens. Severity: 5/10

Existing Risk: 5/10 - A reviewer or harness author relies on the described behavior, then a remote edit of a new file fails with a source-host error and no editor to type into.

Proposal Risk: 2/10 - The correction changes only the description; the deliberate remote limitation stays in place and becomes visible instead of silently contradicting the text.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "qualify the description's missing-target claim as local-only". In the pull request body's What section, amend the sentence about an authorized missing target so it says a local harness's missing target opens as a clean editor and is created on that first save, and add one short sentence noting that a remote harness reports a missing source-host file instead of opening a new-file editor. Keep every other paragraph, transcript, anchor and How to verify step byte-for-byte unchanged, including the local steps that already demonstrate this behavior. The proof for the local case remains the nested-edit and missing-open cases in src/mcp/executor.test.ts and the authorized-first-save cases in src/editor/save.test.ts; no code, test or spec change belongs in this work.


* Refresh the pull request description's stale line anchors so each claimed behavior points at the code or test that proves it.

Existing Issue: Several Behavior-example and How-to-verify anchors in the description name lines that no longer hold the cited behavior, including the Unauthorized and confirmation anchors in src/mcp/file-executor.ts and the symlink anchors in src/mcp/file-target.ts and src/mcp/file-target.test.ts. Severity: 4/10

Existing Risk: 4/10 - A reader following those line references lands on unrelated code, so the transcripts and verification steps cannot be checked against the implementation even though the claims themselves are true.

Proposal Risk: 2/10 - Only prose references move; behavior, tests and specs stay as they are, so the correction cannot regress the feature.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "refresh the pull request description's stale line anchors". Re-read every path:line anchor in the description against the checked-out PR head and repoint the ones that no longer resolve: the file-tool Unauthorized anchor to the FILE_UNAUTHORIZED guard in src/mcp/file-executor.ts and the confirmation anchor to that module's success returns; the in-root symlink anchors to the canonicalTarget and checkRealTarget block in src/mcp/file-target.ts and to the symlink test in src/mcp/file-target.test.ts. Leave every transcript's wording, every anchor that still resolves, and all code, tests, specs and plans untouched. Verify by opening each repaired anchor at HEAD and confirming it names the assertion or code path the sentence cites.


* Complete subplan 15's owned startup instruction update so harnesses learn the two file tools.

Existing Issue: The shipped MCP startup text in src/mcp/instructions.ts still names only question, memory and web, while the edited help/mcp.md now tells the reader that the server sends instructions explaining the new open and edit tools as well. Severity: 5/10

Existing Risk: 5/10 - A harness that defers tool descriptions never learns that open and edit exist, so the advertised tools go unused while the help page promises guidance the harness never receives.

Proposal Risk: 2/10 - The work is additive startup prose with no runtime behavior, and the existing registry tests already pin the advertised tool list.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "complete subplan 15's owned MCP_INSTRUCTIONS update". This finding belongs exclusively to the pending ready subplan product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md, which owns MCP_INSTRUCTIONS in its requirement 4; the orchestrator may decline it if that subplan is to land separately. Add one short sentence to MCP_INSTRUCTIONS in src/mcp/instructions.ts naming open and edit with their literal path and optional line, matching the descriptions in src/mcp/file-tools.ts, and keep the existing sentences byte-for-byte. Add a small assertion in the existing instructions test file if one exists, otherwise verify by reading the rendered instruction text, and re-read help/mcp.md so its claim about the sent instructions is true. Do not change tool behavior, other specs, or user/developer documentation.


* Handle a harness whose authorization root no longer exists instead of throwing out of the file executor.

Existing Issue: resolveFileTarget in src/mcp/file-target.ts calls canonicalPath(root) without a guard, so a harness whose workspace root has been removed makes an open or edit tool call throw instead of returning the short MCP error result the plan requires. Severity: 4/10

Existing Risk: 4/10 - A harness with a stale workspace gets an opaque SDK failure for every file call, with no readable reason and no tab, while the stated contract promises a short refusal.

Proposal Risk: 2/10 - The change is a local error-path guard with a colocated test; existing resolution and symlink cases continue to pin the accepted paths.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "handle a missing harness authorization root in resolveFileTarget". In src/mcp/file-target.ts, guard the canonicalPath(root) call so a missing root yields a short refusal result rather than throwing, while leaving the nearest-existing-parent fallback for a missing target inside a live root unchanged. Add a case to src/mcp/file-target.test.ts that points a harness at a removed directory and asserts resolveFileTarget returns an error result and reads no body, and keep the existing in-root symlink, empty-workspace and 16 MiB cases passing. No caller or spec change is needed.
