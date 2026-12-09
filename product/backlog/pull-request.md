<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Expose the model catalog through the local and far-side MCP listeners.

Existing Issue: The shared handler registers the catalog only when supplied with a reader, and neither production listener supplies one. Severity: 7/10

Existing Risk: 6/10 - Clients cannot discover or read the model catalog from either host's MCP endpoint even though the handler tests exercise the resource with an injected reader.

Proposal Risk: 2/10 - An integration could select the wrong host catalog or alter the authentication boundary, and distinct authenticated host fixtures would catch both mistakes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "expose the model catalog through both production MCP listeners". In `src/mcp/manager.ts`, give `createHandler` a reader that takes a fresh snapshot from the live model manager. In `src/remote/serve-mcp.ts` and `src/remote/serve-delegation.ts`, supply a reader backed by the same far-side catalog used for delegated launch admission. Extend `src/mcp/manager-http.test.ts` and `src/remote/serve-mcp.test.ts` to verify that authenticated discovery and reads work through the production entry points with distinct host catalog fixtures and that unauthenticated requests are rejected. Keep the existing run resource tests passing, and describe the new resource and its host-specific behavior in `product/specs/mcp-server.md` and `help/mcp.md`.


* Describe how disabled records relate to delegated launch admission in the catalog's advertised metadata.

Existing Issue: The MCP discovery description calls the catalog records models the host accepts for delegated launch, although records marked disabled are included in the response and rejected by admission. Severity: 3/10

Existing Risk: 3/10 - A client relying on the advertised description can choose a model from a record that the host will refuse, requiring the launch to be retried.

Proposal Risk: 1/10 - Clients that ignore the flags can still select a disabled entry, while clients reading the metadata get the admission rule before making a request.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "clarify disabled entries in the model catalog resource description". Update the description in `src/mcp/catalog-resource.ts` to call this the host catalog, state that disabled entries are included and refused for delegated launches, and retain the reference to hidden records. Update the discovery assertion in `src/mcp/catalog-resource.test.ts` and keep the existing read assertions for disabled, hidden, and combined flags passing.


* Share the in-process HTTP request and response parsing across MCP contract tests.

Existing Issue: The catalog tests add a second implementation of the stateless MCP request format and SSE result decoding already used by the handler schema tests. Severity: 3/10

Existing Risk: 4/10 - An SDK protocol or response-format update requires the same change in two places, and stale framing in one suite can produce failures that look like application regressions.

Proposal Risk: 1/10 - A malformed test response would surface through the shared helper's HTTP, SSE, or result assertion.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "reuse the in-process MCP HTTP test helper". Extract the common request and success-result parsing from `src/mcp/catalog-resource.test.ts` and `src/mcp/handler-schema.test.ts` into a test support module under `src/mcp/` that accepts a handler, request method, and optional params. Keep the catalog tests' explicit status, SSE data, and result assertions, and adapt the schema tests to construct their handler with the supplied executor. Verify both existing suites, including tool input validation and catalog reads.
