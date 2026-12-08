# Keep a progress event replaceable while caller writes are paused

**Complexity: 2/10** — ~2 added production lines in 1 file against 4 requirements (p=3.50).

## Goal

A caller that reconnects after a link outage can receive the same progress prompt twice. `CallerWriteQueue.canAccept()` reports the queue ready while it is paused, so `EventDelivery` hands the one replaceable progress entry to a queue that cannot start its write, retiring the progress slot; a later progress report then queues a second prompt, and resume delivers both. The fix makes a paused queue refuse the handoff so the single progress slot keeps being replaced until the link resumes, and then delivers only the latest text.

## Requirements

1. `CallerWriteQueue.canAccept()` returns false while the queue is paused, in addition to its existing in-flight, pending, terminal, and delivery-gate checks.
2. While a `CallerWrites` registry is paused, two progress reports for one run leave exactly one progress entry in `record.events`, carrying the second report's text and not the first's.
3. Resuming the registry delivers exactly one progress prompt for that burst, carrying the latest text.
4. The existing event-delivery, event-order, and progress-replacement behavior is unchanged: a paused queue keeps every queued prompt and drains it on resume exactly as it does today.

## Design decisions

- Add the paused check inside `canAccept()` rather than in `EventDelivery`: the queue already owns its paused state, and every caller of `canAccept()` gets the same answer about whether a prompt handed over now would start writing.
- Do not change `pause()`, `resume()`, or `enqueue()`: the queue already holds pending prompts and drains them on resume, so only the handoff decision is wrong.
- Pin the behavior through the real `EventDelivery` and a shared `CallerWrites` registry, matching the existing caller-writes tests, so the test fails if either the queue or the drain regresses.

## Preserved behavior

1. Progress replacement behind a busy or in-flight caller write must continue: the existing test `keeps a progress entry replaceable behind a second run's write in flight` in `src/harness/delegation/delivery.test.ts` must keep passing.
2. Event ordering must continue: `delivers started, blocked, resumed, and terminal events in that order` must keep passing.
3. The direct progress-replacement cases must continue: `leaves only the later of two undelivered progress updates in the queue` and `keeps one progress entry while the caller terminal is blocked` must keep passing.
4. A caller question and an event must still never share a write: `never shares a write between a caller question and an event` must keep passing.

## Assumptions

1. `src/harness/delegation/caller-writes.ts:57` defines `canAccept(): boolean` with the checks `this.inFlight === undefined`, `this.pending.length === 0`, `terminal !== undefined`, and `canDeliver(eventGate(terminal))`, and no paused check.
2. `src/harness/delegation/caller-writes.ts:36` reads `if (this.timer === undefined && !this.paused) this.tick();`, so an enqueue while paused only appends to `pending`.
3. `src/harness/delegation/caller-writes.ts:47` `resume(): void` clears `paused` and ticks, which drains anything queued during the pause.
4. `src/harness/delegation/events.ts:102` reads `if (writes.canAccept()) {` before shifting the head entry out of `record.events` and calling `writes.enqueue`.
5. `src/harness/delegation/events.ts:19` reads `if (event === 'progress' && queue.progressIndex !== undefined)`, so replacement only happens while the entry is still in `record.events`.
6. `src/harness/delegation/run-link.ts:33` calls `resume` when the link reconnects, and `src/remote/serve-delegation.ts:90` wires pause and resume to `callerWrites`.

## Existing functionality

1. `CallerWrites.pause()` and `CallerWrites.resume()` in `src/harness/delegation/caller-writes.ts:134` already hold and drain every queue; the fix reuses them.
2. The `EventDelivery` drain loop in `src/harness/delegation/events.ts:90` already retires the progress slot as an entry leaves; the fix only delays that handoff while paused.
3. The caller-writes tests in `src/harness/delegation/delivery.test.ts:1109` already build shared registries and fake terminals; the new case reuses `callerRun`, `callerTerminalState`, `writtenPrompts`, and `tick`.

## Implementation steps

1. In `src/harness/delegation/caller-writes.ts`, make `canAccept()` return false while paused by adding `!this.paused` to its predicate, and adjust its comment to say a paused queue cannot start a write either. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/delivery.test.ts`, add a case to the `caller writes` describe block: start an `EventDelivery` over a shared `CallerWrites`, settle the first write, pause the registry, queue two progress reports for one run, assert exactly one progress entry remains carrying the second text, resume, and assert exactly one progress prompt was written with the second text. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/harness.md`, extend the Delegated run events section to state that a paused caller write queue (a down link) also keeps the progress event replaceable until it resumes.

## Tests

One new test in `src/harness/delegation/delivery.test.ts` under `describe('caller writes')`: `keeps one progress entry while the caller write queue is paused`. It covers the paused handoff, the replacement of both progress reports into one entry, and the single write after resume.

## Out of scope

- Changing the reconnect window, expiry, or cancellation behavior in `src/harness/delegation/run-link.ts`.
- Changing queued prompt retention or ordering in `CallerWriteQueue`.
- Any user or developer documentation under `documentation/`.

## Verification

- `npm --silent run check:diff -- --quiet` after the code change, after the test, and after the spec change.
- The new test fails without the `canAccept()` change (the progress entry is handed to the paused queue and the entry assertion sees none) and passes with it.
- The preserved-behavior tests listed above still pass.
