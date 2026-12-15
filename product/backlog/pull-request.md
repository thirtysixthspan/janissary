<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the role walk advance-boundary rebuild between the local and remote walks instead of keeping two copies that can drift.

Existing Issue: The remote walk keeps its own copy of the advance-boundary queue rebuild and entry-launch construction, duplicating the local walk's logic with slight field differences already present. Severity: 4/10

Existing Risk: 4/10 - A future fix to first-prompt or follow-up handling applied to only one walk leaves the other walk delivering the task twice, dropping a follow-up, or launching an entry with different fields, with no shared test failure pointing at the divergence.

Proposal Risk: 2/10 - The shared helpers are pure record and queue transformations already covered by the local walk tests, but moving them touches the working local advance path, so its existing tests must pass untouched before the remote driver switches over.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "share the role walk advance-boundary rebuild between local and remote walks". Extract from src/harness/delegation/run-advance.ts the two pieces the remote walk reimplemented: rebuilding the record's delivery queue with a fresh first prompt ahead of follow-ups, dropping the still-queued original first prompt when the attempt never shifted it, and constructing the next entry's launch from the retained launch and the walker entry. Decide the one field policy for timeoutMs, requestId, and events there, since the local advance omits them and the remote driver includes them, and apply it in both advanceRoleRun and RemoteRoleWalkDriver.begin in src/remote/serve-delegation-role-walk.ts. Delete requeueRemoteRoleFirstPrompt from src/remote/serve-delegation-roles.ts and call the shared rebuild from the driver, keeping release-then-lease ordering, the kill-and-finish await, and per-entry far admission in the remote driver only. The existing local role-walk tests and the remote role tests in src/remote/serve-mcp.test.ts must keep passing unchanged, with no behavioural change for either host.


* Reuse the shared harness executor's launch-result and identity refusals in the remote role wrapper instead of restating them.

Existing Issue: The remote role launch wrapper restates the shared executor's launch branch, including the unresolvable-caller refusal and the receipt-or-refusal result mapping, so the two copies can diverge in the receipt shape a remote role launch returns. Severity: 3/10

Existing Risk: 3/10 - A change to how launch receipts are projected or to the unavailable-action refusal would land on explicit and local launches while remote role launches kept the old shape, and only a remote-role receipt assertion would notice.

Proposal Risk: 1/10 - Exporting the two existing helpers from the tool module and calling them from the wrapper changes no behaviour, and the wrapper's relay-resolution branch remains the only remote-specific logic.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "reuse shared launch-result mapping in the remote role wrapper". In src/harness/delegation/tool.ts, export launchResult and identityRefusal instead of keeping them private, and in src/remote/serve-delegation.ts have the role wrapper return identityRefusal for an unresolvable caller and launchResult for the service launch outcome, deleting its inline receipt projection mapping and any imports that become unused. The wrapper must still resolve the role through the relay before admission, pass the per-launch resolver and callerRunId exactly as today, and delegate every non-role action untouched. The existing remote role refusal and receipt tests in src/remote/serve-mcp.test.ts and the shared executor tests must keep passing unchanged.
