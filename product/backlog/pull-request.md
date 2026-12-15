<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Qualify the harness spec's claim that the first progress report commits a role attempt, which latched and already-committed attempts contradict.

Existing Issue: The Delegated run events passage in product/specs/harness.md states unconditionally that the first progress report commits the running attempt, while classifyRoleSignal in src/harness/delegation/role-walk-classify.ts ignores a progress signal after a usage-limit latch and after an earlier working or clarification commit, so the sentence overstates the committing case. Severity: 2/10

Existing Risk: 3/10 - A reader or spec-driven test trusting the unconditional sentence can misjudge a latched attempt's still-running progress event as a bug and churn the walker classification that the classifier and walker tests pin.

Proposal Risk: 1/10 - The correction is wording-only in the spec, so the remaining risk is a reader missing the qualifier, with no code or event-ordering behavior changed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "qualify the spec's first-progress-commits sentence for latched and already-committed attempts". Rewrite the sentence this range added to the Delegated run events passage in product/specs/harness.md so it covers the committing case only, for example stating that the progress report that commits the running attempt queues an event already showing that attempt as served and naming the serving entry, and make clear that a progress signal ignored because a usage-limit notice is latched on the attempt in src/harness/delegation/role-walk.ts queues an event still showing the attempt running, while a progress signal after a working or clarification commit is a repeat that leaves the already-served snapshot in place. Change no behavior in src/harness/delegation/run-service.ts or src/harness/delegation/run-settlement.ts, leave the new first-progress and settled-progress regression tests in src/harness/delegation/run.test.ts unchanged, and keep the classifier and walker tests in src/harness/delegation/role-walk-classify.test.ts and src/harness/delegation/role-walk.test.ts passing as the evidence for the latched and already-committed cases.
