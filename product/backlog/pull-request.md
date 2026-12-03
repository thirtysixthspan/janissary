<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Handle DNS lookup failures in the MCP web fetch pre-flight as a typed failure instead of an unhandled executor rejection.

Existing Issue: The fetch pre-flight calls isPublicFetchDestination outside the executor's try/catch, so a DNS failure for an unresolvable hostname rejects the executor instead of returning a typed error result. Severity: 5/10

Existing Risk: 4/10 - A harness calling web fetch with a mistyped or unresolvable URL gets an exception at the MCP transport rather than the friendly failure text the CLI web fetch path produces, which can fail the harness task.

Proposal Risk: 2/10 - Catching the resolver error and formatting it as a normal failure touches only the pre-flight branch, keeps the exact public-destination refusal, and leaves the tested success and abort paths intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2306 "handle DNS failures in the MCP web fetch pre-flight as a typed result". In src/mcp/web-executor.ts, keep the early signal.aborted check and the exact PUBLIC_FETCH_REFUSAL return for a negative destination answer, but wrap the await isPublicFetchDestination(request.url) call so a thrown resolver error is converted into a typed failure result using the same first-line error formatting the CLI path gets through runFetchAttempt in src/web/fetch/public-registry.ts, rather than escaping createWebExecutor. Leave the runner try/catch and its abort-to-WEB_CANCELLED mapping unchanged. Add a test in src/mcp/web-executor.test.ts that mocks isPublicFetchDestination from src/web/fetch/public-destination.ts to reject and asserts the executor resolves to an isError result carrying the failure text without calling the fetch runner; keep the existing private-IP refusal test passing unchanged.
