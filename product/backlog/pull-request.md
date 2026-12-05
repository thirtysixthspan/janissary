<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Revoke a finished harness's scoped bearer so a stale credential cannot keep authenticating.

Existing Issue: The per-harness scoped bearer is registered in McpManager's map when the tab is created and no code path ever removes it, so a token minted for a harness that exits, is closed, or fails to spawn stays accepted for the rest of the process lifetime. Severity: 6/10

Existing Risk: 6/10 - A token copied out of a finished harness process keeps authenticating with that harness's sourceId on the still-running server, and failed or cancelled launches leave registered credentials that no harness ever received.

Proposal Risk: 2/10 - Revoking on tab close and on spawn failure removes the stale credentials; the only exposure left is a process crash between mint and revoke, which also ends the server that would accept them.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "revoke scoped MCP bearers when their harness tab closes or spawn fails". Keep passing the same scoped map to guard, but give McpManager a revokeScope(label) that deletes the entry from its scoped map, and invoke it from tab teardown in src/tab/cleanup.ts — adding an mcp closeTab hook to the declared release list in src/managers.ts is one way to make that happen — so closing a harness invalidates its bearer. Move the registerScope call in src/harness/tab-spawn.ts to the point where the PTY and environment handoff succeeds, or roll it back through failHarnessSpawn when provisioning fails, so a launch that never produces a harness leaves no registered token. Add coverage in src/mcp/guard.test.ts that a revoked bearer gets 401, in src/mcp/manager-http.test.ts that a registered token stops working after revoke, and in src/harness/tab-spawn.test.ts that a failed launch registers nothing; the existing scoped-bearer and shared-bearer tests must keep passing untouched.
