# Serialize writes into one caller terminal

**Complexity: 6/10** — ~140 added lines, 7 files, 6 requirements (p=5.80).

## Goal

Every prompt Janissary writes into a caller's terminal must go out as its own paste-and-submit. Today each delegated run drains its events independently and a caller-routed question is typed in with no gate at all, so two writes can land in one composer before the harness echoes either and are submitted as one prompt. This change gives one caller terminal one serialized write queue shared by every run event and every caller-routed question, so the existing live, ready, blocked, and empty-composer gate decides when each write may happen.

## Requirements

1. Two runs of one caller that both have events for the same caller terminal write two separate paste-and-submit prompts; the second prompt is not written until a settled capture taken after the first submit shows the composer empty again.
2. A caller-routed question prompt joins the same per-terminal queue as the caller's run events, so a question and an event never share one paste-and-submit write.
3. A caller-terminal write happens only while that terminal is live, the harness is ready, no question panel is waiting, and the composer is empty; otherwise the write stays queued and is retried.
4. The queue is keyed by caller incarnation, so a later tab that reuses a caller's label never inherits an earlier tab's queue.
5. Ending the caller session stops its write queue and drops any queued write; shutting the service down drops them all.
6. Event ordering, the replaceable progress slot, exactly-once terminal delivery, and the child's own prompt delivery keep their current behavior.

## Design decisions

- **One queue per caller terminal, held beside the run service.** `CallerWrites` keys a `CallerWriteQueue` by caller incarnation and is owned by `RunService`, so it is discarded with the caller session exactly like the run records and retry entries (Assumption 1).
- **The queue owns the write state.** The in-flight prompt, its written timestamp, and the settled-capture confirmation move off `RunEventQueue` and onto the queue, which is the only place that decides a write is done.
- **The gate is the existing caller-terminal gate.** The gate reads the same `DeliveryTerminal` adapter the event drain already used: live, ready, not waiting on a panel, empty composer (Assumption 3). A caller-routed question is not a panel, so it does not block its own write.
- **Writes go through `typeIntoHarness`.** The queue serializes the existing paste-and-submit transport rather than adding a parallel one, so paste framing and the delayed Enter stay in one place (Assumption 2).
- **The event drain hands off, it does not write.** `EventDelivery` keeps its per-run queue, progress-slot bookkeeping, and kick/stop handle, and moves one entry into the shared queue per tick. The queue ticks at once on hand-off so a write keeps the existing 250 ms cadence.
- **A standalone `EventDelivery` keeps a private queue.** Direct construction without a `CallerWrites` still serializes its own writes; production wiring always supplies the shared registry.

## Preserved behavior

1. Events are delivered one at a time in order and the terminal event is delivered exactly once with its answer and run link. Guarded by `delivers started, blocked, resumed, and terminal events in that order` and `delivers the terminal event once with the answer and run link` in `src/harness/delegation/delivery.test.ts`.
2. A burst of progress reports leaves only the latest undelivered progress event. Guarded by `leaves only the later of two undelivered progress updates in the queue`.
3. The child's own prompt queue still waits for a settled post-submit capture and still respects the child gate. Guarded by `writes the next prompt only after a settled empty capture taken after the submit` and `keeps a write in flight when an empty capture taken after the submit is not settled`.
4. Ending the caller session still discards queued events and stops the drain. Guarded by `drops queued events when the caller session is discarded`.
5. The local launch still starts the caller drain before the child and still reports the terminal event. Guarded by `starts the caller drain with the local launch and reports the terminal event`.

## Assumptions

1. `RunService.discardCallerSession` is the caller-session teardown that already drops runs and retry entries, at `src/harness/delegation/run-service.ts:243`, quoted `discardCallerSession(caller: RunCaller): void`.
2. `typeIntoHarness` is the single paste-and-submit transport, at `src/harness/input.ts:19`, quoted `export function typeIntoHarness(pty: HarnessPty, ptyId: string, name: string, text: string): void`.
3. `callerTerminal` already derives the caller terminal's live, ready, needsInput, and capture facts, at `src/harness/delegation/local-delivery.ts:32`, quoted `export function callerTerminal(caller: RunCaller, managers: Managers): DeliveryTerminal | undefined`.
4. The screen capture is throttled and re-read settled only after output stops, at `src/harness/screen.ts:19`, quoted `const CAPTURE_DELAY_MS = 1000`, so a second write cannot rely on the pre-write composer.

## Existing functionality

1. `Delivery` at `src/harness/delegation/delivery.ts:100` already drains a prompt queue with an in-flight write and a settled-capture check; the caller queue follows the same tick shape.
2. `RunDeliveryLoop` at `src/harness/delegation/run-record.ts:69` is the kick/stop handle the event drain stores; it stays the per-run handle while the shared queue owns delivery.
3. `createLocalExecutor` at `src/mcp/executor.ts:73` builds one `RunService` per `Managers`; it can create the shared `CallerWrites` once and hand it to both the service and the local launch.

## Implementation steps

1. Move `eventGate` from `events.ts` to `delivery.ts` and export it there, leaving no forwarding re-export. Checkpoint `$janissary/scripts/run.mjs check-diff`.
2. Add `src/harness/delegation/caller-writes.ts` with `CallerWriteDeps`, `CallerWriteQueue`, and `CallerWrites`. The queue owns the pending prompts, the in-flight prompt, its written timestamp, the gate read, and the retry timer; `enqueue` ticks at once when no timer is pending, and a retry timer is armed only while a write is pending or in flight. `CallerWrites.for(caller, deps)` returns the queue for an incarnation, and `discard(caller)` stops and drops it. Checkpoint.
3. Give `RunService` a `callerWrites` option and field, discard it in `discardCallerSession`, and dispose it in `dispose`. In `executor.ts` create one registry, pass it to the service, and pass it to `LocalLaunch`, which forwards it to `startEventDelivery`. Checkpoint.
4. Rewrite `EventDelivery` to hand one queued entry per tick to the queue and adjust the progress slot at hand-off; remove `inFlight`, `writtenAt`, and `gate` from `RunEventQueue`. A delivery constructed without a registry keeps a private one and disposes it on stop. Checkpoint.
5. Route caller-question delivery through the queue: keep the tab, incarnation, and PTY checks, then enqueue the prompt with the caller terminal adapter instead of calling `typeIntoHarness` directly. Checkpoint.
6. Add the tests below, update `product/specs/harness.md` and `product/specs/agent-questions.md`, and run the final checkpoint.

## Tests

`src/harness/delegation/delivery.test.ts`:

- Two runs of one caller share a terminal: the first event is written with its Enter, the second stays queued through the pre-write empty capture, and after a settled post-submit capture it is written as its own paste-and-Enter (Requirement 1).
- A caller-routed question asked while an event write is in flight is not written until that event's settled capture, and the recorded input order is event prompt, Enter, question prompt, Enter (Requirement 2).
- A caller-routed question is held while the caller composer holds text and is written once the composer is empty (Requirement 3).
- A queue discarded with its caller incarnation stops writing, and a tab that reuses the label with a new incarnation gets a fresh queue (Requirement 4).
- The existing event and prompt-delivery cases above stay green (Requirements 5 and 6).

## Out of scope

- Holding and replaying human keystrokes typed during a paste-and-submit; `harness-delegation-17-input-serialization.md` owns that.
- Serializing the child's prompt queue, the `send` command, or the schedule manager with the caller queue.
- Stopping a caller drain whose terminal can never accept a write again; the separate backlog entry covers that.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then start a delegated child that reports progress while a second run of the same caller is live or asks a caller-routed question, and watch the caller's terminal: each prompt arrives as its own paste followed by Enter, and the next one appears only after the previous composer clears. A merged prompt, two prompts in one composer, or a question written before the previous submit's Enter would show the bug.
