<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Repoint the pull request description's line anchors that drifted after the recent repairs (description fidelity).

Existing Issue: Several cited anchors now resolve to unrelated lines: src/mcp/file-executor.ts:70 and :105 are a callback close and a refusal branch rather than the Opened-in-Janissary success returns, :78 is a closing brace rather than the Unauthorized guard, and src/remote/mcp-relay.test.ts:435, :452 and :479 point at question replay and batch-option assertions instead of the new file-tool relay tests. Severity: 5/10

Existing Risk: 5/10 - A reviewer following the cited anchors cannot confirm the confirmation, refusal, or relay claims, so a wrong claim can pass review while its real proof sits at different lines.

Proposal Risk: 2/10 - The repair changes only description text; the code and tests it points at stay untouched, so no behavior can regress.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 232 "repoint the stale line anchors in the pull request description". Read the live body with gh pr view and repoint only the drifted anchors against the checked-out PR head: the confirmation anchors src/mcp/file-executor.ts:70 and :105 become :73 (remote success return) and :108 (local success return); the Unauthorized anchor src/mcp/file-executor.ts:78 becomes :81 in both the behavior-example transcript and How-to-verify step 11; the relay anchors src/remote/mcp-relay.test.ts:435, :452 and :479 become :7652 (relays an open call with the harness resolved from the verified launch identity), :7669 (relays an edit with its line and reattaches an in-flight call) and :7696 (replays a settled file open from its stored result). Keep every other transcript, sentence, anchor and How-to-verify step byte-for-byte as the author wrote them, and change no source, test, spec or help file. Apply the body through gh pr edit --body-file only after the bookkeeping commit is pushed to the PR head, then re-read it to confirm the PR stays open with headRefOid equal to local HEAD. The four file-target anchors repointed by the earlier repair already resolve and must be left alone.


* Revoke a remote harness's scoped bearer when its MCP spawn is cancelled before the PTY starts (security).

Existing Issue: src/remote/serve-processes.ts registers the far-side scoped bearer in spawnWithMcp through endpoint.launch before the bind settles, but the cancellation branch where held is undefined, reached when kill cancels a pending spawn, throws without calling endpoint.revoke, leaving a live credential for a harness that never started. Severity: 6/10

Existing Risk: 6/10 - An orphaned scoped bearer still authenticates question, memory and web calls on the far-side endpoint until the whole session is killed, contradicting the promise that a bearer exists only while its harness runs and leaving a credential no live harness owns.

Proposal Risk: 2/10 - Revoking on the cancelled and replaced-endpoint paths only removes a credential that no live harness can use; the success path and the existing finish, killAll and dispose revocations stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 232 "revoke a remote harness scoped bearer when its spawn is cancelled before the PTY starts". In src/remote/serve-processes.ts, on the spawnWithMcp path where pending.end returns undefined or this.mcp is no longer the endpoint, call endpoint.revoke(frame.id) before throwing, so a kill during the async bind and an endpoint replacement both retire the credential endpoint.launch just registered. Leave the existing revocations in finish, killAll and dispose unchanged, and leave the restore-on-adopt path in src/remote/serve-adopt.ts untouched. Add a colocated case in src/remote/serve-processes.test.ts that begins an MCP spawn while the endpoint bind is still pending, calls kill for that id, resolves the bind, and asserts revoke was called for that id and not for a sibling; keep the existing sibling-lifecycle cases passing. The plan promise that a scoped bearer exists only while its harness runs is the behavior this pins.


* Deliver the startup-instructions coverage for the two new file tools (plan fidelity; owned by pending subplan 15).

Existing Issue: src/mcp/instructions.ts MCP_INSTRUCTIONS still explains only question, memory and web, while help/mcp.md tells readers the server sends instructions explaining all five tools, so the in-application startup guidance and the help claim disagree with the advertised registry. Severity: 4/10

Existing Risk: 5/10 - A harness that defers reading tool descriptions never learns that open and edit exist, and the help page points at guidance that does not mention them.

Proposal Risk: 2/10 - This is a text-only change to guidance; tool registration, validation and execution are untouched, and keeping WEB_STARTUP_SENTENCE as the shared last line preserves the web-description invariant.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 232 "teach the MCP startup instructions about the open and edit file tools". Add short guidance to MCP_INSTRUCTIONS in src/mcp/instructions.ts telling the harness that open shows a text file from its own host and edit takes an optional 1-based line and saves back, keeping WEB_STARTUP_SENTENCE as the shared last sentence so the web tool description cannot drift. Update the startup-instructions paragraph of product/specs/mcp-server.md and the corresponding sentence in help/mcp.md so both describe what the instructions actually say; change no source behavior, tests, user or developer documentation trees, or other help pages. This work is exclusively owned by the still-pending subplan product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md, so the orchestrator may decline this entry rather than repair it in the current cycle.
