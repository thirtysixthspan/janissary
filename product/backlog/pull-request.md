<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the query field's new export use in the advertised memory schema.

Existing Issue: The memory tool's advertised query property still describes the field as search-only although the newly advertised export action accepts the same query syntax. Severity: 3/10

Existing Risk: 3/10 - An MCP client that surfaces parameter descriptions without the full tool description can lead an agent to omit query on export and pour the whole store into its context.

Proposal Risk: 1/10 - The advertised field then matches both callers, and the residual risk is a client that hides parameter descriptions entirely, which no wording can fix.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "clarify the memory query field description to cover export". In src/memory/tool.ts, change the description of the `query` property in `memoryInputSchema` from "For search, the words to look for. Use quoted phrases, prefix*, AND, OR, and NOT." to name export as well, for example "For search and export, the words to look for; export without a query returns the whole store. Use quoted phrases, prefix*, AND, OR, and NOT." Leave the action enum, MEMORY_DESCRIPTION, and the validator unchanged. In src/mcp/tools.test.ts, extend the existing `memory tool contract` describe block with an assertion that the advertised `query` property description mentions export, next to the existing `export example` and `omit query to export the whole store` assertions. The handler-schema test's non-string export query refusal, its forwarding cases with and without a query, and the far-side filtered and whole-store export tests in src/remote/serve-mcp.test.ts already cover the behavior and must keep passing untouched.
