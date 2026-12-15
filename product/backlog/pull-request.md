<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add remote role walk tests for provisioning failure, a working-commit limit, and follow-ups queued across an advance.

Existing Issue: The new remote walk's provisioning-failure advance, working-commit limit parking, and follow-up requeue across an advance have no colocated test, although each is new sequencing logic in the driver, the delivery wiring, and the queue rebuild. Severity: 5/10

Existing Risk: 5/10 - A regression in those paths ships silently, so a clone or spawn failure could hang the walk instead of advancing, a limit after the child starts working could restart the task on the next entry instead of parking the same child, or a queued follow-up could be delivered twice or lost at the advance boundary.

Proposal Risk: 2/10 - The work adds tests only, but the fake-timer harness in this file is timing-sensitive, so the new tests must follow its existing advance-and-settle patterns closely to avoid flakiness.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "add remote role walk tests for provisioning failure, working-commit limits, and follow-up requeue". In src/remote/serve-mcp.test.ts, using the fixture, fake roles relay, separate PTYs, and child-screen helpers already there, add three tests: make clone creation fail for a role attempt and separately make spawn fail, asserting the attempt records the provisioning error as a startup refusal, the next entry launches under the same run ID, and no clone lease stays tracked; launch a remote role attempt, let the first prompt be typed and the child report busy on a delivery tick with no progress report, then show a usage-limit screen and assert the same child parks with clones.create still called once and resumes the same child after the reset, mirroring the existing progress-commit parking test while pinning the onWorking wiring through src/remote/serve-delegation-terminal.ts and src/remote/serve-delegation-launch.ts; and queue a caller follow-up while the first attempt is running but before it shifts the first prompt, plus a second variant after it has shifted, force an advance such as the sign-in screen, and assert the next attempt receives the retained first prompt exactly once ahead of the follow-up with no duplicate delivery of the original. Production code should not need to change, and if a test exposes a defect, fix it minimally in the driver, attach, or roles module and keep the test as the regression pin.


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
