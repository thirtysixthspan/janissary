# Hold a delegated write until a settled post-submit capture shows an empty composer

**Complexity: 2/10** — ~4 added production lines, 2 files, 4 requirements, 4 scenarios (p=4.13).

## Goal

A delegated prompt is written in two parts: the text now and the Enter key after a short delay. The delivery loop currently treats an empty-composer capture taken at or after the text write as proof that the prompt landed, so a capture taken in the milliseconds before the harness echoes the text can clear the in-flight guard while the composer still holds the pre-write screen. The next queued prompt is then typed into the same composer in the same tick, merging two instructions into one write followed by two submits. This fix makes the landing proof require a settled capture taken after the submit, not merely after the text write, so the next prompt waits until the written one has actually left the composer.

## Requirements

1. A capture timestamped before the delayed Enter is sent never clears the in-flight write, even when it shows an empty composer.
2. Only a settled capture, taken at or after the submit instant, that shows the composer empty clears the in-flight write.
3. The next queued prompt is not written while a write is in flight; it is written on a later tick once requirement 2 is satisfied.
4. Queued follow-ups keep their order and stay queued until the landing capture arrives.

## Design decisions

- **Export the submit delay from the writer.** `typeIntoHarness` sends Enter on a timer and has no injectable clock, so returning a submit instant would mix the real clock with the delivery loop's injected one and make the tests non-deterministic. Exporting `ENTER_DELAY_MS` keeps one source of truth for the delay and lets `Delivery` compute the submit instant from the same clock that recorded `writtenAt`.
- **The landing capture must be settled.** `HarnessScreenReader` marks a capture `settled` only after the screen has been quiet for a further capture interval, so a settled empty composer is the reader's own confirmation that the echo has stopped changing the screen. A non-settled capture can still be a frame from the pre-echo window and never lands a write.
- **Keep the check private.** `writeLanded` stays a private method of `Delivery`; no public API changes beyond the exported constant.

## Preserved behavior

1. One delegated write at a time and in-order follow-ups. A prompt already written must still be delivered once and the next one taken in order; the regression to guard against is skipping or reordering a prompt. Pinned by `queues follow-ups sent during provisioning behind the first prompt and delivers them in order` in `src/harness/delegation/delivery.test.ts`.
2. A closed tab discards the queue. Pinned by `discards the queue and leaves no pending write` in `src/harness/delegation/delivery.test.ts`.

## Assumptions

1. `src/harness/input.ts:15` holds the delay as `const ENTER_DELAY_MS = 50;`, and `src/harness/input.ts:21` sends the submit with `setTimeout(() => pty.input(ptyId, '\r'), ENTER_DELAY_MS);`.
2. `src/harness/delegation/delivery.ts:131` records the write instant with `delivery.writtenAt = (this.deps.now ?? Date.now)();` and `src/harness/delegation/delivery.ts:144` accepts the capture with `capture.capturedAt >= delivery.writtenAt`.
3. `src/harness/screen.ts:15` defines the capture shape as `export type ScreenCapture = { text: string; capturedAt: number; title?: string; settled?: true };`, and `src/harness/screen.ts:124` sets `settled: true` only on the confirming re-read after output stops.

## Existing functionality

1. `src/harness/input.ts:19` defines `typeIntoHarness`, the shared paste-framed writer that sends the text and the delayed Enter; delivery already uses it and only needs its delay.
2. `src/harness/delegation/delivery.ts:140` owns `writeLanded`, the private landing predicate this fix narrows; the drain loop around it already keeps one write in flight.
3. `src/harness/screen.ts:124` produces the `settled` marker in `captureNow`, so no new capture state is needed.

## Implementation steps

1. Export the existing delay from `src/harness/input.ts` as `ENTER_DELAY_MS`; no behavior changes.
2. Narrow `writeLanded` in `src/harness/delegation/delivery.ts`: return false unless a capture and `writtenAt` exist, the capture was taken at or after `writtenAt + ENTER_DELAY_MS`, the capture is settled, and the composer is empty. Keep the method private and the drain loop unchanged.
3. Update `src/harness/delegation/delivery.test.ts`: make the drain helper's clock advance, mark the captures that are meant to land as settled, and add the two regression cases below.
4. Update the Delegated prompt delivery section of `product/specs/harness.md` to state that only a settled capture taken after the submit proves a written prompt left the composer.

Each step ends with `$janissary/scripts/run.mjs check-diff` green before the next one.

## Tests

`src/harness/delegation/delivery.test.ts`:

- A settled, empty capture timestamped inside the pre-submit window leaves `inFlight` true and the queue untouched (requirement 1).
- The next prompt is written only after a settled empty capture at or after the submit instant arrives (requirements 2 and 3).
- The existing in-order follow-up case still passes with settled landing captures (requirement 4).
- The existing tab-close case still discards the queue.

## Out of scope

- Serializing delegated writes with human keystrokes or other writers.
- Detecting a submit that the harness never processes (a permanently occupied composer keeps the queue parked, as before).
- Remote delivery.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then delegate a child and send two follow-ups while it is provisioning: confirm from its terminal that the first prompt arrives once, the second is typed only after the first composer clears, and no two prompts merge into one write.
