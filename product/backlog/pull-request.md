<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Share the modern-era MCP request envelope through the in-process HTTP test fixture instead of re-declaring the protocol version, metadata keys, and method header in each catalog test file, reducing the technical debt this change adds.

Existing Issue: The catalog subscription tests each define their own copy of the modern protocol version string, the three `io.modelcontextprotocol/*` metadata entries, and the `mcp-method` header handling, even though the branch already has a shared in-process HTTP fixture for exactly this kind of request plumbing. Severity: 2/10

Existing Risk: 3/10 - When the SDK's modern protocol version or its envelope rules change, one copy is updated and the other silently keeps exercising a stale envelope, so a subscription test can fail with an unhelpful -32602 or -32020 rejection or keep passing against a shape real clients no longer send.

Proposal Risk: 1/10 - The envelope is defined once and both suites import it, so the only remaining risk is a fixture change that breaks both suites at once, which the test run surfaces immediately.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "share the modern MCP request envelope used by the catalog subscription tests through the shared HTTP test fixture". In `src/mcp/http.test.fixture.ts`, export the modern protocol version constant, a function that builds the `_meta` envelope from a client name (protocol version, client info, and empty client capabilities under the `io.modelcontextprotocol/*` keys), and a modern request helper equivalent to `modernRpc` in `src/mcp/catalog-resource.test.ts`, which sets the `mcp-protocol-version` and `mcp-method` headers and folds `_meta` into `params`. Then remove the local `MODERN_VERSION` and `MODERN_META` constants and the `modernRpc` helper from `src/mcp/catalog-resource.test.ts`, and the local `MODERN_VERSION` and `MODERN_META` constants from `src/mcp/manager-http.test.ts`, importing the shared versions instead; the listener test in `src/mcp/manager-http.test.ts` keeps its own `fetch` call because it streams over a real socket with a bearer, but takes its version header and `_meta` from the fixture. Keep the fixture free of production imports so it stays out of the production build as the earlier fixture fix requires. Verify with the diff-scoped server tests: the "advertises resource subscriptions only to modern-era instances" case in `src/mcp/catalog-resource.test.ts` and the "streams catalog resource updates from the running local listener" case in `src/mcp/manager-http.test.ts` must pass unchanged in their assertions, and `git grep -e 2026-07-28 -- src` should then name only the fixture.
