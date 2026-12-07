<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin the event queue's progress-slot index adjustment with a test, since only in-place replacement is covered today.

Existing Issue: Delivering an entry shifts the event queue and `EventDelivery.write` then decrements or deletes `RunEventQueue.progressIndex`, but no test exercises that path because the progress case never lets an earlier entry go out first. Severity: 2/10

Existing Risk: 2/10 - A later change to the shift bookkeeping could replace the wrong entry or queue a second progress event with nothing failing.

Proposal Risk: 1/10 - The added tests pin the index behavior, though the queue stays hand-maintained state.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "test the progress-slot index adjustment". In `src/harness/delegation/events.ts`, `write` shifts the head entry and then either deletes `progressIndex` when the progress entry itself was delivered or decrements it when an earlier entry was. Add a case to `src/harness/delegation/delivery.test.ts` that queues a started event ahead of a progress entry, delivers the started event, reports another progress update, and asserts exactly one progress entry remains carrying the latest prompt; add a second case that delivers the progress entry itself and asserts a later progress update appends instead of replacing. Keep the existing event tests untouched.


* Stop the caller event drain when the caller terminal can never accept a write again instead of retrying for the life of the tab.

Existing Issue: The event drain reschedules a 250 ms timer whenever an event is queued or in flight, and it keeps doing so when `callerTerminal` can only return undefined because the caller's harness exited or its session terminated. Severity: 2/10

Existing Risk: 2/10 - A caller tab left open after its harness exits keeps one referenced timer per pending run forever, and the queued terminal event is never released.

Proposal Risk: 1/10 - The drain still retries while a terminal is merely busy, gated, or provisioning, which is the case that must keep working.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "stop the event drain when the caller terminal is permanently gone". `callerTerminal` in `src/harness/delegation/local-delivery.ts` returns undefined for transient and permanent absences alike; distinguish the permanent ones (no tab, `sessionTerminated` set, `harness.status` of `exited`) and have `EventDelivery` in `src/harness/delegation/events.ts` stop its loop for them while keeping the retry for a live tab that is busy, gated, or still provisioning. Add a case to `src/harness/delegation/delivery.test.ts` asserting the timer count returns to zero once the caller harness has exited, and keep the existing hold-and-retry case green.
