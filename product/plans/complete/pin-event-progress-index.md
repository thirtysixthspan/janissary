# Pin the event queue's progress-slot index adjustment

**Complexity: 1/10** — test-only: no production lines or files, 2 requirements and 2 scenarios (p=2.76).

## Goal

The caller event queue keeps one replaceable progress slot, tracked by `progressIndex`. Delivering an entry shifts the queue, and the drain then either deletes `progressIndex` (the progress entry itself was delivered) or decrements it (an earlier entry was). Today only in-place replacement of an undelivered progress entry is tested, so the shift bookkeeping is unguarded: a regression could replace the wrong entry or leave a stale index that swallows a later event. Add the two missing cases to `src/harness/delegation/delivery.test.ts` without touching the existing event tests.

## Requirements

1. When a started event is queued ahead of a progress entry and the started event is delivered, a later progress report replaces the progress entry in place: exactly one progress entry remains, carrying the latest prompt, and the slot index points at it.
2. When the progress entry itself is delivered, the slot is retired: a later progress report appends after another queued event instead of replacing it, and the slot index points at the appended entry.

## Design decisions

- Reuse the existing `eventDrain()` helper and the fake-timer lifecycle of the `caller events` block, so the tests drive the real `EventDelivery` over the same fake caller terminal as their neighbors.
- Assert on `record.events.entries` and `record.events.progressIndex` rather than only on written prompts, because the index adjustment is the subject being pinned.
- For requirement 2, queue a blocked event between the delivered progress entry and the later progress report: with an empty queue, appending and replacing produce the same array, so the intervening event is what makes the two behaviors distinguishable.

## Preserved behavior

1. A burst of undelivered progress reports leaves only the latest entry. Existing test: "leaves only the later of two undelivered progress updates in the queue".
2. Lifecycle events still deliver in order. Existing test: "delivers started, blocked, resumed, and terminal events in that order".

## Assumptions

1. `runningRecord()` (delivery.test.ts:33) leaves a started event queued because `transitionRun` records it on the move to running (run-settlement.ts:79).
2. `EventDelivery.tick` (events.ts:74) shifts the head entry and adjusts `progressIndex` before handing the prompt to the caller write queue.

## Existing functionality

1. `eventDrain()` (delivery.test.ts:528) builds a real `EventDelivery` over a mutable fake caller terminal, reusable as-is.
2. `tick()` (delivery.test.ts:73) advances the fake clock by one delivery retry interval, which fires the event drain timer.

## Implementation steps

1. In the `caller events` block of `src/harness/delegation/delivery.test.ts`, add a case that queues a progress report behind the started entry, ticks once to deliver started, reports another progress update, and asserts a single progress entry carrying the latest prompt with the slot index at 0. Run `$janissary/scripts/run.mjs check-diff`.
2. Add a second case that ticks once to deliver started, queues and ticks to deliver the progress entry itself, asserts the slot index is retired, queues a blocked event, reports another progress update, and asserts the entries are blocked then progress with the slot index at 1. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/delivery.test.ts`: "replaces the progress entry after an earlier event is delivered" covers requirement 1.
- `src/harness/delegation/delivery.test.ts`: "appends a progress update after the progress entry itself is delivered" covers requirement 2.
- No mocks beyond the existing fake terminal and fake timers; the two existing progress and ordering tests above must stay green untouched.

## Out of scope

- Changing `src/harness/delegation/events.ts` or any other production code.
- Covering progress replacement for other event kinds or the caller write queue's ordering.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Manual check: `npx vitest run src/harness/delegation/delivery.test.ts` shows both new cases passing alongside the untouched existing event tests; reverting the index adjustment in `events.ts` makes the first case fail with two progress entries and the second with a replaced blocked entry.
