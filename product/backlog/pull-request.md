<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin the dispatch registry's coupling to the tool registry, because the executor now keeps a second name-keyed table whose tool name is a separate string literal that nothing ties to the registry.

Existing Issue: The local executor's new handler table is keyed by the literal `'question'` while the tool registry defines the same name independently, and no test requires every registered tool to have an executor handler, so adding a tool to the registry without a handler is only discovered at call time as an Unknown MCP tool error for a tool the server advertised. Severity: 4/10

Existing Risk: 5/10 - A future tool added to the registry is listed to harnesses and passes validation, then every call fails at execution with a misleading unknown-tool message, an error found only by a user's agent in a running session.

Proposal Risk: 2/10 - The tie is a test and a shared constant, so the remaining risk is that a contributor still has to remember to add both entries, but the missing one now fails the suite instead of failing in use.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "tie the MCP executor's handler table to the tool registry so a registered tool without a handler fails a test". Export a tool-name constant for the question tool from src/mcp/tools.ts, use it as the `name` of the question definition and as the key of the executor's handler table in src/mcp/executor.ts instead of the literal `'question'`. Then add a test in src/mcp/executor.test.ts that, for every entry in `TOOLS`, calls the local executor with that tool's name and arguments that pass its validator and asserts the result is not the unknown-tool error text produced by `unknownToolError`, using the fixture already in that file and a withdrawn or immediately aborted signal so the question is not left pending. Leave the existing unknown-tool test, the no-tab test, and the registry tests in src/mcp/tools.test.ts untouched, since they must still pass. Do not change the executor's behavior or the handler map's shape here, because merging the handler into the registry definition is a larger design change that belongs to the plan.
