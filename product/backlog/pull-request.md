<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin the new open and edit startup instructions with a test so the added guidance is not untested debt.

Existing Issue: The two new open and edit sentences are the only production change in this commit, yet the instructions test in src/mcp/handler-schema.test.ts checks instruction delivery, memory guidance and the trailing web sentence but never asserts the file-tool guidance, so deleting or corrupting either sentence would still pass. Severity: 3/10

Existing Risk: 3/10 - A later edit can silently drop or mistype the literal-path and 1-based-line guidance, leaving harnesses unaware of the file tools even though the tools remain advertised.

Proposal Risk: 1/10 - Assertions in the existing instructions test pin both sentences and their order before the shared web sentence, so residual risk is limited to wording drift the test would surface.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "pin the new open and edit startup instructions with a test". In src/mcp/handler-schema.test.ts, extend the "MCP server instructions" describe block with assertions that MCP_INSTRUCTIONS contains the open guidance naming `open`, a literal `path`, and wildcard characters kept as part of the name, and the edit guidance naming `edit`, a literal `path`, the optional 1-based `line`, and save-back to the harness, and that both appear before WEB_STARTUP_SENTENCE. Keep the existing initialize-result equality assertion, the memory-guidance assertions and the trailing-web-sentence assertion untouched. Verify by reading the test alongside src/mcp/instructions.ts and confirming the asserted text matches the sentences actually sent at initialize; the existing tests in src/mcp/handler-schema.test.ts cover instruction delivery and web-sentence ordering and must keep passing.
