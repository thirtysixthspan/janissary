<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Document the deferred caller discard, closing the technical-debt gap left by the repair's unexplained microtask and by the comment that still describes a synchronous call.

Existing Issue: The `discardDelegationCaller` comment in `src/mcp/executor.ts` still says the MCP manager calls it from its per-tab release while the closing tab is in the table, and the `queueMicrotask` in `src/mcp/manager.ts` that now schedules it explains nothing about the ordering it protects. Severity: 2/10

Existing Risk: 3/10 - A maintainer trusting the stale comment could fold the synchronous bearer revocation into the deferred callback or add work that assumes the old ordering; the bearer tests await the network and would not notice the revocation slipping by a microtask, and the comment gives no reason why the discard must wait for the close walk.

Proposal Risk: 1/10 - Comments can still drift, but both the scheduling site and the function it schedules will state the ordering, so a change that violates it has to contradict the code it touches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "document the deferred caller discard". In `src/mcp/manager.ts`, add a short comment above the `queueMicrotask` in `McpManager.closeTab` explaining that the discard is deferred until after the tab-close walk writes `port.tabs`, because cancelling a run closes its child tab and re-enters that walk, while the scoped-bearer delete and remote file-tool port release stay synchronous. In `src/mcp/executor.ts`, rewrite the `discardDelegationCaller` comment: the MCP manager captures the closing tab's incarnation during its per-tab release and passes it in, and the discard itself runs in a microtask after the tab is removed. Change no behavior; `src/mcp/manager-close.integration.test.ts` and the bearer, rename, and reused-label cases in `src/mcp/manager-http.test.ts` must keep passing untouched.
