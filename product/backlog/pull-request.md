<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Name the New harness dialog's Memory checkbox as a second launch surface for the memory opt-out in the harness spec's memory paragraph, matching how the MCP and browser opt-outs are described.

Existing Issue: The harness spec states for both the E2E browser flag and the MCP opt-out that they are available from both launch surfaces, the `harness` command and the matching dialog checkbox, but its paragraph on `JANISSARY_MEMORY` and `--no-memory` still describes the opt-out as command-only even though this commit adds the dialog's Memory checkbox. Severity: 2/10

Existing Risk: 2/10 - A reader who consults the memory paragraph to learn where the opt-out lives concludes the dialog cannot set it and may file a duplicate request or wire a second control, and the omission is only noticed when someone compares the paragraphs side by side.

Proposal Risk: 1/10 - The change is one sentence of spec prose with no code effect, so the only way it goes wrong is wording that contradicts the dialog paragraph, which a read of both side by side would show.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "name the New harness dialog's Memory checkbox in the harness spec's memory paragraph". In product/specs/harness.md, the paragraph beginning "A harness launched on this machine with MCP config also gets `JANISSARY_MEMORY`" ends its `--no-memory` sentence by saying the flag drops the id and leaves MCP on. Add one sentence after it, worded like the MCP config paragraph's "The opt-out is available from both launch surfaces: the `harness` command and the **MCP server** checkbox in the New harness dialog", stating that the opt-out is available from both launch surfaces, the `harness` command and the **Memory** checkbox in the New harness dialog, which follows the **MCP server** checkbox as described in the dialog paragraph near the top of the same file. Change nothing in web/src/harness; the existing tests in web/src/harness/HarnessLaunchDialog.test.tsx and web/src/harness/harness-launch-command.test.ts already pin the checkbox behavior and must keep passing untouched.
