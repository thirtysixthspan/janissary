<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Revoke a remote harness's scoped bearer when its MCP spawn is cancelled before the PTY starts (security).

Existing Issue: src/remote/serve-processes.ts registers the far-side scoped bearer in spawnWithMcp through endpoint.launch before the bind settles, but the cancellation branch where held is undefined, reached when kill cancels a pending spawn, throws without calling endpoint.revoke, leaving a live credential for a harness that never started. Severity: 6/10

Existing Risk: 6/10 - An orphaned scoped bearer still authenticates question, memory and web calls on the far-side endpoint until the whole session is killed, contradicting the promise that a bearer exists only while its harness runs and leaving a credential no live harness owns.

Proposal Risk: 2/10 - Revoking on the cancelled and replaced-endpoint paths only removes a credential that no live harness can use; the success path and the existing finish, killAll and dispose revocations stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 232 "revoke a remote harness scoped bearer when its spawn is cancelled before the PTY starts". In src/remote/serve-processes.ts, on the spawnWithMcp path where pending.end returns undefined or this.mcp is no longer the endpoint, call endpoint.revoke(frame.id) before throwing, so a kill during the async bind and an endpoint replacement both retire the credential endpoint.launch just registered. Leave the existing revocations in finish, killAll and dispose unchanged, and leave the restore-on-adopt path in src/remote/serve-adopt.ts untouched. Add a colocated case in src/remote/serve-processes.test.ts that begins an MCP spawn while the endpoint bind is still pending, calls kill for that id, resolves the bind, and asserts revoke was called for that id and not for a sibling; keep the existing sibling-lifecycle cases passing. The plan promise that a scoped bearer exists only while its harness runs is the behavior this pins.


