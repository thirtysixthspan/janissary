<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the duplicate progress prompt a paused caller write queue can deliver after a reconnect.

Existing Issue: `CallerWriteQueue.canAccept` in `src/harness/delegation/caller-writes.ts` reports the queue ready while it is paused, so `EventDelivery` moves an undelivered progress prompt into a queue that cannot start its write and retires the one replaceable progress slot; a later progress report then queues a second prompt, and reconnecting delivers both although the run events contract keeps only the latest. Severity: 2/10

Existing Risk: 3/10 - A caller reconnecting after an outage receives a stale duplicate progress prompt in its terminal, which is noise rather than corruption but can make it act on an outdated status snapshot.

Proposal Risk: 1/10 - The guard only delays handing the entry to the queue while the link is down; the queue drains on resume exactly as it does today, and the added test pins both the single slot and the single write.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "keep a progress event replaceable while caller writes are paused". In `src/harness/delegation/caller-writes.ts`, make `CallerWriteQueue.canAccept()` return false while the queue is paused, beside the existing in-flight and pending checks, so `EventDelivery` keeps the one progress entry in `record.events` replaceable until the link resumes instead of handing it to a queue that cannot start its write. Add a case to the caller-writes tests in `src/harness/delegation/delivery.test.ts`: pause a `CallerWrites` registry, queue two progress reports for one run, assert one progress entry remains carrying the second text, resume, and assert exactly one progress prompt is written. The existing delivery, event-order, and progress-replacement tests must keep passing unchanged.


* Deliver the plan's preserved guarantee that a panel question does not change the run's status by asserting it in the test that claims to pin it.

Existing Issue: `product/plans/complete/harness-spec-waiting-status-scope.md` preserved behavior 3 is pinned by `writes nothing while an ordinary question is pending on the child tab, then delivers once cleared` in `src/harness/delegation/delivery.test.ts`, but that test asserts only that delivery is blocked and later resumes; a change that made a panel question transition the run to `waiting_for_input` would still pass it. Severity: 2/10

Existing Risk: 3/10 - The exact regression the plan names, spec-driven code starting to transition the run for panel questions, could land unnoticed and change the run's status, blocked event stream, and delivery gating for ordinary questions.

Proposal Risk: 1/10 - One assertion added to an existing test; no production behavior changes, and the assertion states the behavior the plan already requires.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin the panel question's unchanged run status in its delivery test". In `src/harness/delegation/delivery.test.ts`, extend the existing test `writes nothing while an ordinary question is pending on the child tab, then delivers once cleared` to assert that `record.status` is still `running` while the panel question is pending and after it clears (the `drain` helper already returns the record). This is the test named by preserved behavior 3 of `product/plans/complete/harness-spec-waiting-status-scope.md`; `beginClarification` in `src/harness/delegation/caller-question.ts` is the only producer of `waiting_for_input`, so the assertion must hold without touching any production file.
