<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bring the in-application MCP help page up to date with the new startup instruction that points agents to the model catalog resource, a help page this commit left stale.

Existing Issue: The startup instructions now tell every harness to read `models://catalog` or `models://catalog/<harness>` before choosing a launch model, but the `mcp` help page's summary of those instructions and its list of server resources still name only the tools and the `harness://runs/<runId>` resource, so a user who sees an agent reading the catalog finds no mention of it in help. Severity: 3/10

Existing Risk: 3/10 - A user watching a delegating agent read an unfamiliar `models://` URI, or wondering why a launch model was refused as disabled, consults `help mcp` and finds nothing, and the help keeps drifting from the instructions with each later sentence added.

Proposal Risk: 1/10 - Only help text changes, so the remaining hazard is a wording that misstates the access rule or the disabled-record rule, which a reader comparing it with the MCP server spec would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "update help/mcp.md to describe the startup instruction that points agents to the model catalog resource". In `help/mcp.md`, in the paragraph that already describes the read-only `harness://runs/<runId>` resource and the startup instructions, add a sentence naming the read-only `models://catalog` resource and its per-harness form `models://catalog/<harness>`, which serve the host's effective model catalog as JSON, and extend the startup-instructions sentence so it also says the instructions tell the agent to read that catalog to choose a `model` for a `harness` `launch` and that a record marked `disabled` is refused. Take the wording from `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts` and from the catalog paragraphs of `product/specs/mcp-server.md`, and do not describe behavior those sources do not state, such as change notifications on the far host. Change no code: `src/mcp/handler-schema.test.ts` (`names the catalog resource before the web sentence`) already pins the instruction text and must keep passing untouched. Verify by reading the edited help page beside `MCP_INSTRUCTIONS` and the spec and confirming every claim matches, then run `$janissary/scripts/run.mjs check-diff`.






