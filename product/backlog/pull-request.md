<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Share the in-process HTTP request and response parsing across MCP contract tests.

Existing Issue: The catalog tests add a second implementation of the stateless MCP request format and SSE result decoding already used by the handler schema tests. Severity: 3/10

Existing Risk: 4/10 - An SDK protocol or response-format update requires the same change in two places, and stale framing in one suite can produce failures that look like application regressions.

Proposal Risk: 1/10 - A malformed test response would surface through the shared helper's HTTP, SSE, or result assertion.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "reuse the in-process MCP HTTP test helper". Extract the common request and success-result parsing from `src/mcp/catalog-resource.test.ts` and `src/mcp/handler-schema.test.ts` into a test support module under `src/mcp/` that accepts a handler, request method, and optional params. Keep the catalog tests' explicit status, SSE data, and result assertions, and adapt the schema tests to construct their handler with the supplied executor. Verify both existing suites, including tool input validation and catalog reads.
