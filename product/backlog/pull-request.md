<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Derive the run resource's URI template from the one run-link builder so the registered resource cannot drift from the links the tool mints.

Existing Issue: The new RUN_RESOURCE_TEMPLATE in src/mcp/handler.ts spells harness://runs/{runId} by hand while runLink in src/harness/delegation/run-status.ts spells the same namespace for every projected result, so one URI has two production sources of truth. Severity: 2/10

Existing Risk: 3/10 - A later change to the link format updates the projection and leaves the template behind, so terminal results advertise a resource the handler no longer matches and reads fail as not found while the tests keep agreeing with the copies that changed together.

Proposal Risk: 1/10 - The format gets one owner, though the MCP handler now depends directly on the harness delegation module for a constant.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "derive the run resource template from runLink". In src/harness/delegation/run-status.ts, export RUN_RESOURCE_TEMPLATE defined as runLink('{runId}') beside runLink, keeping runLink the only place the scheme and path are written. In src/mcp/handler.ts, import that constant and delete the local RUN_RESOURCE_TEMPLATE. In src/mcp/manager-http.test.ts, build the read URIs from runLink(runId) instead of the hardcoded harness://runs/ template literals so a stale test copy cannot hide the drift. No behavior change: the snapshot and refusal texts must stay identical, and the existing resource cases must keep passing.


* Stop declaring the run resource's plain-text refusal as application/json.

Existing Issue: The run resource is registered with mimeType application/json and every content entry repeats it, but a read of an unknown, foreign, or discarded run returns the tool's plain-text run_not_found message, which is not JSON. Severity: 2/10

Existing Risk: 2/10 - A client that trusts the declared media type parses the text and throws on exactly the error path, turning an expected refusal into a client-side failure.

Proposal Risk: 1/10 - The refusal stays a successful read whose text a client must inspect, but the media type no longer misleads it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "declare the run resource's refusal text as text/plain". In src/mcp/handler.ts, registerRunResource's read callback already receives a ToolResult from readRun; read it once, keep its text, and choose the content mimeType from result.isError, text/plain for the refusal and application/json for the snapshot. Leave the refusal text exactly REFUSAL_MESSAGES.run_not_found and keep the resource-level mimeType for the snapshot. The manager-http cases for the settled snapshot and the refusal scenarios must keep passing; add an assertion that a refused read's content is text/plain.


* Pin the run resource's refusal when no caller identity resolves.

Existing Issue: runResourceResult refuses before any lookup when callerFor returns undefined, which is the path for the server-wide token and for a scoped bearer whose tab is gone, but every new resource case authenticates with a live tab incarnation, so that fail-closed branch has no test. Severity: 2/10

Existing Risk: 3/10 - A regression that drops the caller check would call the ownership test with an undefined identity and turn the refusal into an internal error, and no test would notice.

Proposal Risk: 1/10 - The branch becomes pinned, though the integration case cannot tell it apart from a lookup miss by its text alone.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin the run resource's no-identity refusal". In src/mcp/manager-http.test.ts, add a resource case that reads harness://runs/<runId> with the server-wide launch token and one with a scoped bearer registered for a label that has no live tab; both must return REFUSAL_MESSAGES.run_not_found, the same text as the missing-run case. Alternatively cover runResourceResult directly with an undefined caller in the harness delegation suite. Keep the existing resource cases untouched.
