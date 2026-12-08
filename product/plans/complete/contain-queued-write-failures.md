# Contain a queued automated write's failure and a held-input replay failure inside the Enter timer

**Complexity: 3/10** — ~14 added lines in 2 files, 6 requirements, 3 test scenarios (p=4.54)

## Goal

An automated write that waits behind another one starts inside the previous write's `lease.release()`, which runs in the `finally` of that write's delayed-Enter timer. When the waiting write has no `onDropped` channel (`send`, a scheduled command, the far-side resume prompt) and its paste throws, `typeIntoHarness` rethrows and `WriteBoundary.acquire` rethrows again, so the error escapes a `setTimeout` callback as an uncaught exception. A throwing replay of held human typing escapes the same timer the same way. Either can take down the server process instead of dropping one prompt, contrary to the spec's promise that a failed automated write only releases its turn. The fix contains both failures where they surface: a queued start reports through its own `dropped` callback and is swallowed, and the timer swallows a failed release.

## Requirements

1. Two writes typed into one PTY with no `onDropped`, where the second's paste throws, do not throw when the first's Enter delay elapses ("two writes typed with no `onDropped` where the second's paste throws, asserting `vi.advanceTimersByTime(ENTER_DELAY_MS)` does not throw").
2. After that failed queued paste the boundary is free, so human input is written straight through rather than held ("the boundary is free afterwards").
3. A held-input replay that throws inside the Enter timer does not throw out of the timer ("the same for a held-input replay that throws inside the timer").
4. After that failed replay the boundary is free ("the boundary is free afterwards").
5. A queued start that throws reports through the `dropped` callback it was queued with ("report a thrown start through that entry's `dropped` callback and swallow it rather than rethrowing").
6. An immediate start that throws still rethrows to its synchronous caller ("keep the immediate path's rethrow so a synchronous caller still sees its own failure").

## Design decisions

- Catch a deferred start in `WriteBoundary.release`, not in `acquire`'s `run`: only the queued path runs off its caller's stack, and `acquire`'s immediate path must keep rethrowing (Assumption 1, 2).
- Report a thrown queued start through that waiting entry's own `dropped` callback, the same channel invalidation already uses for a waiting write that never starts (Assumption 3).
- Swallow a failed `lease.release()` in the Enter timer without calling `onDropped`. By then the write's outcome is settled: either the submit succeeded or its failure already reported through `onDropped`. With the boundary change, the only error release can still raise there is a held-input replay, which is not this prompt's failure; reporting it would make a delegated delivery queue clear `writtenAt` for a prompt that did land (Assumption 4, 5). This departs from the proposal's "reports through `onDropped?.()`".
- Leave `typeIntoHarness`'s rethrow for a failed paste without `onDropped` unchanged, so a synchronous `send` still sees its failure (Assumption 6).

## Preserved behavior

1. A start callback that throws on the immediate path still rethrows and frees the boundary for the next acquire; the regression is a swallowed synchronous failure. Pinned by `WriteBoundary > releases the lease when a start callback throws so a later acquire still runs` in `src/harness/write-boundary.test.ts`.
2. A replay failure on a direct `release()` still advances the waiting queue and still throws to that release's caller; the regression is a stranded queue. Pinned by `WriteBoundary > advances the waiting queue when a replay write throws`.
3. A waiting write dropped by invalidation reports once and a live one starts without a report; the regression is a double or missing report. Pinned by `WriteBoundary > reports a waiting write dropped by invalidation and starts a live one without a report`.
4. A failed paste on the immediate path without `onDropped` still throws to the caller and frees the boundary. Pinned by `typeIntoHarness > releases the boundary when the paste write throws` in `src/harness/input.test.ts`.
5. A failed paste of a waiting write with `onDropped` reports exactly once. Pinned by `typeIntoHarness > reports a failed paste of a waiting write through onDropped`.
6. A failed delayed submit reports once through `onDropped` and frees the boundary. Pinned by `typeIntoHarness > reports a failed delayed submit through onDropped and releases the boundary`.

## Assumptions

1. `src/harness/write-boundary.ts:41` — `const run = (): void => { ... this.releaseAfterFailedStart(lease); throw error; }` rethrows on both paths.
2. `src/harness/write-boundary.ts:88` — `const next = this.nextWaiting(entry); if (next !== undefined) next();` starts a waiting write inside `release`'s `finally`.
3. `src/harness/write-boundary.ts:109` — `next.dropped?.();` already reports a waiting write dropped by a generation change.
4. `src/harness/input.ts:74` — `} finally { lease.release(); }` runs the release inside the Enter timer.
5. `src/harness/delegation/delivery.ts:163` and `src/harness/delegation/caller-writes.ts:99` — the `onDropped` callbacks clear `inFlight` and `writtenAt`.
6. `src/harness/input.ts:55` — `if (onDropped === undefined) { lease.release(); throw error; }` is the rethrow `send` relies on.

## Existing functionality

1. `src/harness/write-boundary.ts:96` — `releaseAfterFailedStart` already contains a secondary release failure; the new containment follows the same swallow-with-reason style.
2. `src/harness/input.test.ts:77` — "reports a failed paste of a waiting write through onDropped" sets up two queued writes with a throwing fake input; the new cases reuse that setup without `onDropped`.

## Implementation steps

1. In `src/harness/write-boundary.ts`, change `nextWaiting` to return the `WaitingRun` itself and add a private `startWaiting(next)` that runs `next.run()` and, on a throw, calls `next.dropped?.()` and swallows; call it from `release`'s `finally`. Update the `acquire` comment to say a queued start that throws reports through `dropped`. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/input.ts`, wrap the Enter timer's `lease.release()` in a try/catch that swallows, with a one-line comment that the write's outcome is already settled. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add the tests below. Build with `$janissary/scripts/run.mjs check-diff`.
4. Extend the failed-write paragraph of "Serialized prompt writes" in `product/specs/harness.md` to say a waiting write that fails as it starts is dropped and never stops the app, and a held-typing replay failure after a submit is contained the same way.

## Tests

- `src/harness/input.test.ts`: two writes with no `onDropped`, the second's paste throwing; `vi.advanceTimersByTime(ENTER_DELAY_MS)` does not throw and `boundary.hold` returns false afterwards (Requirements 1, 2). A write with held human input whose replay throws; advancing the Enter delay does not throw and `boundary.hold` returns false afterwards (Requirements 3, 4).
- `src/harness/write-boundary.test.ts`: a queued acquire whose start throws, with a `dropped` callback; the holder's `release()` does not throw, `dropped` is called once, and the boundary is free (Requirement 5). Requirement 6 is pinned by Preserved behavior 1.

## Out of scope

- Surfacing a dropped `send` or scheduled command to the user; it stays visible only through its missing effect, as the proposal accepts.
- The immediate path's rethrow when a release inside a failed paste also throws.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm by reading the new `typeIntoHarness` cases: before the change, advancing the timers throws `paste failed` (or the replay error) out of the Enter timer; after it, the timers advance cleanly and the boundary is free.
