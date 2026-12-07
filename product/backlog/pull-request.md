<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Fix the caller progress-slot regression: the shared write queue's eager hand-off defeats progress replacement, a functionality gap that sends several prompts for one burst instead of only the latest.

Existing Issue: EventDelivery hands one queued entry per 250 ms retry tick to the shared CallerWriteQueue whether or not that queue is blocked or has a write in flight, so a progress entry leaves the replaceable slot as soon as it is handed off and a later progress report appends behind it as a second entry instead of replacing it. Severity: 4/10

Existing Risk: 4/10 - A caller whose terminal is busy, occupied, or has another run's or question's write in flight receives every progress report as its own paste-and-submit prompt with an older status snapshot, bloating its context and delaying the events behind them.

Proposal Risk: 1/10 - Backpressure makes the drain wait for an idle queue before handing off, so the progress slot collapses as before; a slow terminal still delays delivery but no longer multiplies it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "preserve progress replacement across write-queue hand-off". In `src/harness/delegation/caller-writes.ts`, expose whether the queue can take another prompt without delay, for example a `canAccept()` that is true only when `inFlight` is undefined and `pending` is empty. In `src/harness/delegation/events.ts`, have `EventDelivery.tick` shift the head entry only when that check passes, leaving the entry in `record.events` (and so still replaceable through `progressIndex`) while the queue is busy, and keep the retry timer armed so the hand-off happens once the queue drains. Add cases to `src/harness/delegation/delivery.test.ts` with a blocked caller terminal: tick between two progress reports and assert exactly one progress entry carrying the latest prompt remains and only one progress prompt is eventually written; repeat with a second run's write in flight. The existing event-ordering, terminal-once, progress-replacement, and shared-write cases must keep passing, and update the `Delegated run events` paragraph in `product/specs/harness.md` only if the hand-off wording changes.
