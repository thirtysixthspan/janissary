<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request







* Keep the shared MCP HTTP test fixture out of the production build.

Existing Issue: The fixture imports Vitest and matches the server TypeScript build's source glob, so its emitted JavaScript becomes part of the published package. Severity: 3/10

Existing Risk: 3/10 - A production-only install carries an unused module that fails to load without its dev dependency.

Proposal Risk: 1/10 - A missed fixture import would fail either of the two contract suites during collection.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "keep the shared MCP HTTP fixture out of the production build". Rename `src/mcp/http-test-fixture.ts` to `src/mcp/http.test.fixture.ts` so it matches the existing server exclusion in `tsconfig.json` while remaining outside Vitest's suite discovery pattern. Update the imports in `src/mcp/catalog-resource.test.ts` and `src/mcp/handler-schema.test.ts`. Verify both suites still exercise the same HTTP status, SSE data, and JSON-RPC result assertions, and verify that a fresh server build emits no copy of the fixture.
