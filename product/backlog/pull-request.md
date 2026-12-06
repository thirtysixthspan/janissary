<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Release a result wait's settlement subscription when the wait ends, so an expired or aborted wait stops retaining request state on the run.

Existing Issue: `waitForRunResult` in `src/harness/delegation/run-wait.ts` resolves its own promise on timer expiry or request abort but leaves the reaction it registered on `record.settled.promise` attached, since a promise continuation cannot be unregistered, so each expired or aborted wait keeps its closure, the request's `AbortSignal`, and the resolved waiter reachable from the record until the run settles. Severity: 3/10

Existing Risk: 2/10 - A client polling the result action with a wait on a long-lived run accumulates one retained closure per poll for up to the 24-hour deadline; the growth is bounded and invisible, so no user-visible failure would surface it.

Proposal Risk: 1/10 - Draining a removable waiter set at settlement releases the wait fully; the residual hazard is a waiter left registered if settlement and removal disagree, which a settle-with-pending-wait test and an expire-with-pending-wait test pin.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "release an expired or aborted result wait from the run's settlement". Replace the single `settled: Deferred<void>` handle on `RunRecord` in `src/harness/delegation/run-record.ts` with a removable waiter collection created by `createRunRecord` (a `Set<() => void>` is enough) so a waiter can detach itself. In `src/harness/delegation/run-settlement.ts`, have the accepted terminal path notify every registered waiter after the status fields are latched, where `record.settled.resolve()` runs today, iterating a copy and clearing the set. In `src/harness/delegation/run-wait.ts`, add `finish` to the collection before racing, and in `finish` delete it alongside the existing `clearTimeout` and abort-listener removal so timer, abort, and settlement outcomes all leave the collection empty. Keep the existing deadline and wait tests in `src/harness/delegation/run.test.ts` passing; add one test that an aborted wait and an expired wait each leave no registered waiter while the deadline timer remains, and one that settlement resolves a still-pending wait with the terminal projection.
