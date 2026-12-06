<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bring the harness startup instructions in line with the help page's claim that they explain the new file tools.

Existing Issue: `help/mcp.md` now says the server sends harness instructions that explain all five tools, while `src/mcp/instructions.ts` still names only question, memory and web, so a harness that defers tool descriptions never learns about open and edit. Severity: 4/10

Existing Risk: 5/10 - A harness relying on the startup instructions cannot discover the file tools, and the help page's promise cannot be checked against what the server actually sends.

Proposal Risk: 2/10 - The instructions gain two short tool sentences matching the existing advertised descriptions, with no behavior change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "add open and edit to the MCP startup instructions". Add the two tool names and their literal-path and line contract to `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts`, beside the existing question, memory and web guidance, using wording that matches `OPEN_DESCRIPTION` and `EDIT_DESCRIPTION` in `src/mcp/file-tools.ts` so the advertised descriptions and the startup text cannot drift. Keep the memory guidance and `WEB_STARTUP_SENTENCE` unchanged. Verify by reading the resulting string against `help/mcp.md` and those two description constants; the existing `src/commands/mcp.test.ts` tool-list assertion and `src/mcp/handler.test.ts` registration tests must keep passing. This work is owned by the pending `product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md`, so fold it into that subplan's execution rather than shipping it as a standalone fix.


* Correct the pending specs-and-help subplan so it no longer promises protocol version 51.

Existing Issue: The added pending plan `product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md` still states version 51 in its Requirement 3 and Assumption 5, while `src/remote/protocol.ts` and `product/specs/remote-server.md` are at 52. Severity: 4/10

Existing Risk: 5/10 - Executing that plan as written would put a stale version back into the remote-server spec and leave the scoped-credential bump undocumented.

Proposal Risk: 2/10 - Only pending plan prose changes; the constant, spec and code remain at 52.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "correct subplan 15's protocol version to 52". In `product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md`, rewrite Requirement 3 and Assumption 5 to name version 52 and the version-51 peer refusal in the same order as the changelog in `src/remote/protocol.ts` and the note in `product/specs/remote-server.md`; leave every other pending-plan requirement for that subplan's own execution. Verify by reading the two rewritten sentences against those two sources of truth; change no source, spec, help page or test. This is owned by the pending subplan itself, so fold it into that subplan's execution.


* Update the MCP spec's question-tool explanation so it no longer says the token is unbound to a tab.

Existing Issue: `product/specs/mcp-server.md`'s question-tool section says any authenticated caller can name any tab "because the token is not bound to a tab", while scoped bearers now carry a verified launch identity belonging to their harness. Severity: 2/10

Existing Risk: 3/10 - A reader takes that reason as the security model and assumes scoped file-tool tokens are likewise unbound to a harness.

Proposal Risk: 1/10 - Only the explanatory clause changes; the question tool's validation and dispatch stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "correct the question-tool spec's token-binding explanation". Rewrite the clause in the question-tool section of `product/specs/mcp-server.md` so it keeps the behavior — any authenticated caller may name any tab — while distinguishing the server-wide token from scoped bearers that carry launch identity; do not touch `src/mcp/guard.ts`, `src/mcp/question-tool.ts` or any test. Verify by reading the paragraph against those two modules and confirming the existing question and guard tests still pass. This spec prose is owned by the pending `product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md`, so fold it into that subplan's execution.
