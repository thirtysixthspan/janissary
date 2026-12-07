# Keep progress replaceable until the caller write queue can start it

**Complexity: 3/10** — ~20 added production lines across 2 files, 7 requirements, 4 test scenarios (p=4.79)

## Goal

A caller terminal that cannot start a write immediately must not cost a progress event its replaceable slot. Today `EventDelivery.tick` shifts the head event out of the run's event queue on every retry tick and pushes it into the shared `CallerWriteQueue`, even when that queue already has a write in flight or is waiting on the caller's terminal. A progress entry therefore leaves the slot as soon as it is handed over, and the next progress report is appended as a second entry instead of replacing it, so one burst becomes several paste-and-submit prompts carrying stale snapshots. The fix makes the hand-off conditional on the queue being able to start the write at once, keeping the progress entry replaceable until then.

## Requirements

1. A progress event stays in the single replaceable progress slot until its write can start immediately; a later progress report replaces it in place.
2. The hand-off to the shared caller write queue happens only when that queue has no write in flight, nothing pending ahead of it, and the caller terminal gate is open (live, ready, unblocked, empty composer).
3. Once the hand-off happens, the entry leaves the run's event queue and the progress slot retires exactly as it does today.
4. While the queue is busy or the terminal is blocked, the entry stays queued and the retry timer stays armed, so the hand-off happens on a later tick once the queue drains.
5. A second run's write in flight holds the hand-off the same way a blocked terminal does.
6. A burst of progress reports while the queue is busy writes exactly one progress prompt, carrying the latest report.
7. Existing behavior continues: events deliver one at a time in order, the terminal event delivers exactly once with its answer and run link, progress replacement still works after an earlier event is delivered and after the progress entry itself is delivered, and a caller-routed question never shares a paste-and-submit with an event.

## Design decisions

- `CallerWriteQueue.canAccept()` answers whether a prompt handed over now would start writing without waiting. It reads the same caller gate the queue's own tick uses (`eventGate` plus `canDeliver`), together with the queue's `inFlight` and `pending` state, so there is one authority for "idle enough to hand off" rather than a second predicate in `events.ts`.
- `EventDelivery.tick` resolves the shared queue first and shifts the head entry only when `canAccept()` is true. It leaves `progressIndex` untouched when it does not shift, because the entry is still in the same array position.
- `canAccept()` is a pure query. Clearing a settled in-flight write stays in the queue's own tick, so asking whether the queue can accept never changes its state.

## Preserved behavior

1. One paste-and-submit at a time across every run of one caller and its caller-routed questions. Representative test: `writes two runs of one caller as two distinct paste-and-Enter writes` in `src/harness/delegation/delivery.test.ts`; the regression it guards is two prompts pasted into one composer.
2. A caller question never shares a write with an event. Representative test: `never shares a write between a caller question and an event`; the regression is a question prompt overtaking an event write.
3. Event order for non-progress events and exactly one terminal event with its answer and run link. Representative tests: `delivers started, blocked, resumed, and terminal events in that order` and `delivers the terminal event once with the answer and run link`; the regression is a reordered stream or a duplicated terminal.
4. Progress replacement after an earlier event was delivered, and appending after the progress entry itself was delivered. Representative tests: `replaces the progress entry after an earlier event is delivered` and `appends a progress update after the progress entry itself is delivered`; the regression is a progress report that can no longer find its slot, or one that overwrites a delivered entry.
5. A caller composer holding text, or a caller terminal that is gone, still holds or drops events as today. Representative tests: `holds every event while the caller composer is occupied` and `stops the drain and drops queued events when the caller terminal is gone for good`; the regression is a write into an occupied composer or a retry loop for a dead terminal.

## Assumptions

1. `src/harness/delegation/events.ts:89-109` is the only place that moves entries from `RunEventQueue.entries` to the caller write queue; `recordRunEvent` only appends or replaces (`events.ts:16-27`).
2. `src/harness/delegation/caller-writes.ts:25-77` is the single serialized writer for a caller terminal, and its `tick` already owns the gate decision, `canDeliver(eventGate(terminal))`, at lines 58-63.
3. `src/harness/delegation/delivery.ts:75-86` defines `eventGate` and `canDeliver`, and both the event drain and the write queue read the same `DeliveryTerminal`.
4. The run service owns one `CallerWrites` registry per caller session (`src/harness/delegation/run-service.ts:85`, `:92`, `:249-253`), so a queue is shared by every run and question of one caller incarnation.
5. `DELIVERY_RETRY_MS` is 250 (`delivery.ts:5`), and both the event drain and the queue retry on it.

## Existing functionality

1. `CallerWriteQueue` already refuses to start a write unless the terminal gate opens, and already keeps a retry timer while a write or a pending prompt exists (`caller-writes.ts:48-77`); `canAccept` reuses that gate rather than adding another.
2. `recordRunEvent` already keeps one replaceable progress entry through `progressIndex` (`events.ts:16-27`, `run-record.ts:74-82`); the fix only stops the drain from retiring that index too early.
3. `writeSettled` already proves a paste-and-submit completed from a settled post-submit capture (`delivery.ts:92-98`); the fix does not change how a write settles.

## Implementation steps

1. In `src/harness/delegation/caller-writes.ts`, add `canAccept(): boolean` to `CallerWriteQueue`: true only when `inFlight` is undefined, `pending` is empty, and the terminal resolved from `deps.terminal()` passes `canDeliver(eventGate(terminal))`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/events.ts`, change `EventDelivery.tick` to resolve the caller's queue with `this.writes.for(...)` and shift the head entry only when `canAccept()` returns true. Keep the progress-index adjustment inside the shifted branch, and keep `if (queue.entries.length > 0) this.kick();` so a held entry retries. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the regression cases to `src/harness/delegation/delivery.test.ts` (see Tests) and confirm the existing caller-event and caller-write cases still pass. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Update the `Delegated run events` section of `product/specs/harness.md` to state that a progress event stays replaceable until the shared queue can start its write. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/delivery.test.ts`:

1. `keeps one progress entry while the caller terminal is blocked` (Requirements 1, 2, 4, 6): a busy caller terminal, the drain started, a tick, a progress report, another tick, and a second progress report; assert one progress entry remains carrying the second report and not the first. Then unblock the terminal with a settled empty capture, tick, and assert exactly one progress prompt was written.
2. `keeps a progress entry replaceable behind a second run's write in flight` (Requirement 5): share one `CallerWrites` between two runs, let the first run's write go in flight, then report progress twice on the second run with a tick between the reports; assert one progress entry carrying the latest report.

Existing tests that must keep passing are listed under Preserved behavior. The existing `appends a progress update after the progress entry itself is delivered` case gains a settled capture so the shared queue can finish the earlier write before the progress hand-off is asserted; its assertions stay unchanged.

## Out of scope

- Changes to the caller terminal gate, `writeSettled`, or paste framing.
- Caller-routed question delivery beyond the shared queue it already uses.
- User and developer documentation under `documentation/`; no command, flag, or key binding changes, so no help page changes either.

## Verification

`$janissary/scripts/run.mjs check-diff`, then the targeted suite `npx vitest run src/harness/delegation/delivery.test.ts`.

Manual confirmation: with the old eager hand-off, the blocked-terminal case leaves two progress entries after the second report (the first was already handed to the queue) and writes two progress prompts; with the fix it leaves one entry carrying the second report and writes one progress prompt. A failure shows up as the progress-entry count assertion or the written-progress count assertion.
