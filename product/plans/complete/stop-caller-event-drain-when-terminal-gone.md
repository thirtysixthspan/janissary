# Stop the caller event drain when its terminal is gone for good

**Complexity: 5/10** — ~30 added production lines, 4 files, 6 requirements (p=5.35).

## Goal

A run's caller event drain retries every 250 ms whenever events remain queued, and the caller write queue it feeds retries the same way while a write is pending or in flight. Neither distinguishes a caller terminal that is merely busy, gated, or still provisioning from one that can never accept a write again: a missing tab, a terminated remote session, a label reused by a new incarnation, or an exited harness. A caller tab left open after its harness exits therefore keeps a referenced timer and an undelivered terminal event for the life of the tab. This change classifies the permanent absences once, stops both retry loops for them, and keeps the existing retry for a live terminal.

## Requirements

1. The caller terminal is reported permanently gone when its tab is missing, its session has terminated, its recorded incarnation no longer owns the tab, or its harness has exited.
2. A terminal that is merely provisioning, or whose harness or PTY is not ready yet, is not permanently gone: the drain keeps retrying.
3. When the caller terminal is permanently gone, the event drain stops retrying and drops the events still queued for it rather than holding them for the life of the tab.
4. When the caller terminal is permanently gone, the caller write queue stops retrying and drops its pending and in-flight writes.
5. A busy, gated (question panel open), or occupied-composer caller terminal keeps the existing hold-and-retry behavior and delivers once it clears.
6. Existing behavior is preserved: events deliver in order, the progress slot still replaces the previous undelivered entry, and the terminal event delivers exactly once to a live caller.

## Design decisions

- **One classifier, one meaning.** `callerTerminalGone(caller, managers)` sits in `local-delivery.ts` beside `callerTerminal` and answers only the permanent question, while `callerTerminal` keeps its live, ready, and capture projection. Splitting them avoids widening `DeliveryTerminal`, which the child delivery and the write queue also consume.
- **The drain checks before it hands off.** `EventDelivery` checks the predicate at the top of both `kick` and `tick`, so a gone terminal is noticed even when a timer is already armed, and nothing more is shifted into the write queue.
- **The write queue checks too.** After hand-off the retry lives in `CallerWriteQueue`, so stopping only the drain would leave the handed-off write retrying forever. The queue takes the same optional predicate and stops itself.
- **Optional dependencies keep direct constructions unchanged.** Both `EventDeliveryDeps` and `CallerWriteDeps` gain `gone?`; a test or caller that does not supply it keeps the old retry.
- **Dropping is the release.** A gone terminal can never read the queued events or writes, so both loops clear their queues on the way out instead of retaining undeliverable data.

## Preserved behavior

1. Events deliver in order and the terminal event exactly once to a live caller. Existing tests: "delivers started, blocked, resumed, and terminal events in that order" and "delivers the terminal event once with the answer and run link".
2. The progress slot still replaces the earlier undelivered progress entry. Existing test: "replaces the progress entry after an earlier event is delivered".
3. A live but occupied composer still holds the event until the composer clears. Existing test: "holds every event while the caller composer is occupied".
4. A caller question still waits behind an event write and still delivers when the composer clears. Existing tests: "never shares a write between a caller question and an event" and "holds a caller question while the caller composer is occupied".
5. Ending the caller session still drops queued events and stops the drain. Existing test: "drops queued events when the caller session is discarded".

## Assumptions

1. `callerTerminal` returns undefined both for a terminal that is not live yet and for one that is gone, at `src/harness/delegation/local-delivery.ts:33`, quoted `export function callerTerminal(caller: RunCaller, managers: Managers): DeliveryTerminal | undefined`.
2. A harness tab's status is `'running' | 'exited' | 'provisioning'`, at `src/tab/types.ts:65`, quoted `status: 'running' | 'exited' | 'provisioning'`.
3. A remote tab whose session ends stays open with `sessionTerminated` set, at `src/controller/events.ts:60`, quoted `if (harnessTab.remote && harnessTab.harness?.sessionTerminated) return;`.
4. `CallerWriteQueue.tick` arms its retry timer whenever a write is in flight or pending, at `src/harness/delegation/caller-writes.ts:65`, quoted `if (this.timer === undefined && (this.inFlight !== undefined || this.pending.length > 0))`.

## Existing functionality

1. `EventDelivery` at `src/harness/delegation/events.ts:41` already owns the per-run drain timer and a `stop()` that clears it; the gone check hangs off the same timer lifecycle.
2. `CallerWriteQueue.stop()` at `src/harness/delegation/caller-writes.ts:38` already clears the timer and drops pending and in-flight writes for a session that is ending; the gone path reuses it.
3. `callerTerminal` at `src/harness/delegation/local-delivery.ts:33` already reads the tab, its incarnation, its session termination, and its harness, so the classifier reads the same facts once.

## Implementation steps

1. Add `callerTerminalGone(caller, managers)` to `src/harness/delegation/local-delivery.ts` and pass `gone: () => callerTerminalGone(record.caller, managers)` from `startEventDelivery`. Checkpoint `$janissary/scripts/run.mjs check-diff`.
2. Add the optional `gone` dependency to `EventDeliveryDeps`; in `EventDelivery`, check it at the top of `kick` and `tick`, and on a gone terminal clear the queued entries and the progress slot and stop the loop. Pass the same predicate into the write queue's dependencies at hand-off. Checkpoint.
3. Add the optional `gone` dependency to `CallerWriteDeps`; in `CallerWriteQueue.tick`, check it first and call `stop()` when it reports gone. Pass the predicate from caller-question delivery as well. Checkpoint.
4. Add the tests below and update `product/specs/harness.md`; run the final checkpoint.

## Tests

`src/harness/delegation/delivery.test.ts`:

- The classifier reports not-gone for a running harness, a provisioning harness, and a tab with no harness yet, and gone for an exited harness, a terminated session, a reused label, and a missing tab (Requirements 1 and 2).
- An event drain with a queued event stops when the predicate turns true: the queued entries are cleared and no fake timer remains (Requirement 3).
- A caller write queue with a pending or in-flight write stops when the predicate turns true: its timer is cleared and the prompt is dropped (Requirement 4).
- The existing occupied-composer and question hold-and-retry cases stay green (Requirement 5).
- The existing event ordering, progress, terminal, and session-discard cases stay green (Requirement 6).

## Out of scope

- Cancelling the pending caller-routed question or settling its child when the caller terminal is gone; the run's own lifetime still releases it.
- Discarding the caller's run records when its harness exits; only ending the tab session does that.
- Any change to the child's own prompt delivery.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then, with a caller tab whose remote session has ended (or a fake harness marked exited), launch a delegated child that settles: the caller's terminal receives nothing further, and no delivery timer remains armed after the next retry interval. With a live caller whose composer holds text, the event is still held and delivered once the composer clears. A drain that keeps firing timers after the session ended, or a held event that is dropped while the terminal is merely busy, would show the bug.
