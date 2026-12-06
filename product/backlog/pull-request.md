<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Settle a run as failed when its queued child start throws or rejects instead of letting the error escape the microtask.

Existing Issue: RunService.launch runs the injected startRun hook in a bare queueMicrotask, so a synchronous throw becomes an uncaught exception and an async hook's rejection becomes an unhandled rejection while the published run stays in provisioning forever. Severity: 5/10

Existing Risk: 5/10 - A provisioning failure can take down the server process or strand the run in provisioning, and every retry keeps returning the original receipt for a run that will never advance.

Proposal Risk: 2/10 - The failure is contained and visible as a failed run, but the hook's error no longer propagates to the caller, which the receipt contract already says is correct for post-receipt failures.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "settle a run when its queued child start fails". In src/harness/delegation/run-service.ts, widen RunServiceOptions.startRun to return void or Promise<void> and wrap the queued call: catch a synchronous throw, attach a rejection handler to a returned promise, and on either failure call settleRun from run-settlement.ts with terminal status failed and a reason so the record reaches a terminal state; do not change the receipt already returned. Add cases to src/harness/delegation/run.test.ts for a throwing hook and a rejecting hook, each awaiting a microtask and asserting the record is failed with a reason, and keep the existing receipt-before-start test passing.


* Skip a discarded run's queued child start so closing the caller session cannot provision an orphan.

Existing Issue: RunService.launch closes over the published record in a queued microtask while RunService.discardCallerSession deletes that record from the registry, so a session discarded in the same turn still calls startRun for a run that can no longer be listed, settled, or reached.

Existing Risk: 3/10 - Closing a caller tab right after a launch can leave a child tab, workspace, or PTY running with no owner record to manage or clean it up.

Proposal Risk: 1/10 - The guard only skips a start for a record that is already gone; a live run still starts normally.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "skip a discarded run's queued start". In src/harness/delegation/run-service.ts, capture the run ID and start only when the registry still holds that same record (or track pending starts per caller and clear them in discardCallerSession). Add a case to src/harness/delegation/run.test.ts that launches, discards the caller session synchronously, awaits a microtask, and asserts no workspace request was observed; the existing discard test must keep passing.


* Scope the run service's record lookup to the caller that owns the run.

Existing Issue: RunService.get returns any caller's RunRecord, including progress, clarification, answer, and caller identity, without checking the requesting caller, even though the harness spec says a run's status and result are visible only to its owner and the registry, the connection manager, and the ACP delivery path all compare label and incarnation.

Existing Risk: 4/10 - The first status or result surface built on get(runId) can disclose another tab's run data, and the leak would pass tests because the accessor is already public and unscoped.

Proposal Risk: 1/10 - Owner-scoped lookup still serves settlement paths through a private unscoped accessor if they need one.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "scope run lookup to the owning caller". In src/harness/delegation/run-service.ts change the public accessor to take the caller and return undefined unless the record's label and incarnation match (add an owned lookup to run-registry.ts beside list and discardCallerSession, and keep any unscoped lookup private for settlement). Update src/harness/delegation/run.test.ts to assert that the owner still reads its record while a caller with the same label and a different incarnation, and one with a different label, both get undefined.


* Return a copy of a retried receipt so a caller cannot mutate the retry index through it.

Existing Issue: RunRetryIndex.record copies the receipt into the index, but lookup returns the stored entry and RunService.launch hands that same receipt object back on every retry, so mutating a returned receipt silently changes what later retries receive.

Existing Risk: 3/10 - A caller that treats the receipt as its own mutable result corrupts retry responses for the rest of the session, and the damage is invisible until a retry returns the wrong run ID.

Proposal Risk: 1/10 - Copying on lookup removes the aliasing without changing any observable behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "copy retried receipts before returning them". In src/harness/delegation/run-retry.ts make lookup return a fresh entry whose receipt is spread from the stored one (or freeze stored receipts at record time), and add a case to src/harness/delegation/run.test.ts that mutates a returned receipt and asserts the next matching retry still returns the original run ID and status.


* Cover the blank request-id refusal with a test and state the timeout's lower bound in the harness spec.

Existing Issue: Admission refuses a blank request ID and a negative timeout, but no test exercises the request-id branch and the new spec section says only that a timeout must be no greater than 24 hours, omitting the non-negative bound the code enforces.

Existing Risk: 2/10 - The only untested admission branch can regress silently, and a reader implementing a caller from the spec can believe a negative timeout is accepted.

Proposal Risk: 1/10 - Pinning current behavior with a test and one spec sentence changes no code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "test the request-id rule and document the timeout bound". Add refusal cases for an empty and a whitespace-only requestId (and an acceptance case for a normal one) to the launch admission describe in src/harness/delegation/run.test.ts, and reword the timeout sentence in the "Delegated launch admission and retries" section of product/specs/harness.md to say a supplied timeout is a whole number of milliseconds from 0 to 24 hours. The existing timeout and memory-id tests cover the rest of the range.
