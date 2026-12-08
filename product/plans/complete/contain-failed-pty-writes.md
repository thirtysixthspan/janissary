# Contain failed PTY writes in delegated delivery and caller writes

**Complexity: 4/10** — ~25 added production lines across 3 files, 7 requirements, 5 test scenarios (p=5.01)

## Goal

A delegated run's prompt queue and a caller terminal's shared write queue must survive a PTY write that fails. Today both loops latch their in-flight write before calling `typeIntoHarness`, and a synchronous throw from the paste leaves that latch set with no written timestamp, so the queue never takes another prompt; the same throw from the delayed Enter escapes a `setTimeout` and can take the process down. The fix contains the failure at the write boundary, releases each loop's latch, drops the failed prompt (retry policy belongs to the caller), and keeps the remaining prompts flowing.

## Requirements

1. When `typeIntoHarness` throws synchronously from `Delivery.tick`, the delivery clears `inFlight` and any `writtenAt`, does not re-queue the dropped prompt, and keeps draining the prompts that remain. Quoted from the entry: "on a throw reset `inFlight` ... leave the prompt dropped rather than re-queued ... and re-kick the loop so the next prompt can start".
2. When `typeIntoHarness` throws synchronously from `CallerWriteQueue.tick`, the queue clears `inFlight` and `writtenAt`, does not re-queue the dropped prompt, and keeps draining the prompts that remain.
3. A failure writing the delayed Enter in `typeIntoHarness`'s no-boundary branch is caught inside its timer and reported through `onDropped` instead of escaping the timer. Quoted: "catch that error there and report it through the existing `onDropped` callback instead of rethrowing from the timer".
4. A failure writing the delayed Enter in `typeIntoHarness`'s boundary branch is caught inside its timer, reported through `onDropped`, and still releases the lease exactly once.
5. A paste failure that happens when a waiting boundary write starts later, during a lease release, is reported through `onDropped` for a delegated writer instead of escaping the releasing timer. A caller that supplies no `onDropped` keeps today's synchronous throw and lease release.
6. No failed prompt is retried automatically; the run's status is unchanged by a dropped write. The plan for this PR already excludes the alternative: "Retrying or reporting a dropped automated write as a run failure; the drop releases the turn and leaves retry policy to the caller." (`product/plans/complete/harness-delegation.md:222`)
7. The behavior the harness spec already promises must hold after the fix: "A failed automated write does not keep the harness locked: when the paste or the submit cannot be written, the turn is released so the next automated write can start" (`product/specs/harness.md:873`).

## Design decisions

- Reset the latch in the `catch` and let the existing tail of each tick schedule the retry. `Delivery.tick` already ends with `if (delivery.inFlight || delivery.prompts.length > 0) this.kick();` and `CallerWriteQueue.tick` already schedules while `inFlight` or `pending` is non-empty, so the catch needs no separate kick and a failure on the last prompt leaves no timer behind.
- Drop, never re-queue. The failed prompt was shifted off the queue before the write; leaving it dropped matches the documented out-of-scope note and avoids a hot retry against a dead PTY.
- Contain the timer error in `input.ts`, not in its callers: a `setTimeout` callback's throw cannot be caught by `Delivery.tick` or `CallerWriteQueue.tick` at all. `onDropped` is already the parameter the boundary uses to report a waiting write that never started (`src/harness/input.ts:61`), so it is the existing channel for this.
- For a paste failure in the boundary branch, report through `onDropped` before releasing the lease when a callback exists. Releasing can synchronously start the next waiting write, and reporting first keeps an unguarded latch reset (as in `Delivery`) from clearing the newer write's latch.
- Keep `WriteBoundary` unchanged. Its `releaseAfterFailedStart` already advances the queue after a failed start (`src/harness/write-boundary.ts:96`); only the propagation of that error changes.

## Preserved behavior

1. Automated writes stay serialized and held human input replays in order after the Enter. Existing test: `src/harness/input.test.ts` "holds human input typed during a paste and replays it in order after the Enter" (in `delivery.test.ts`'s input serialization block). The regression that must never occur: a second paste interleaves with the first, or held typing is lost.
2. A waiting write dropped by a PTY replacement reports `dropped`, never starts on the replacement, and the next prompt proceeds. Existing test: `src/harness/delegation/delivery.test.ts` "writes the next prompt after a queued delivery write is dropped by a PTY replacement" and "starts the next prompt after a waiting caller write is dropped by a PTY replacement".
3. A paste failure with no `onDropped` still throws synchronously and still frees the boundary. Existing test: `src/harness/input.test.ts` "releases the boundary when the paste write throws".
4. The caller write queue still serializes events, questions, and runs of one caller. Existing tests: "writes two runs of one caller as two distinct paste-and-Enter writes" and "never shares a write between a caller question and an event".
5. A caller terminal gone for good still stops its queue and drops its write. Existing test: "stops the queue and drops its write when the caller terminal is gone for good".

## Assumptions

1. `Delivery.tick` writes through the shared input path and keeps its write in flight until a settled capture taken after `writtenAt`: `src/harness/delegation/delivery.ts:152` "`if (!delivery.inFlight && delivery.prompts.length > 0`" and `src/harness/delegation/delivery.ts:156` "`typeIntoHarness(this.deps.pty`".
2. `CallerWriteQueue.tick` latches the prompt string, not a boolean: `src/harness/delegation/caller-writes.ts:95` "`this.inFlight = prompt;`" and `src/harness/delegation/caller-writes.ts:96` "`typeIntoHarness(this.deps.pty`".
3. The boundary runs a start callback synchronously when free, and from `nextWaiting` during a release otherwise: `src/harness/write-boundary.ts:51` "`if (entry.holder === undefined) run();`" and `src/harness/write-boundary.ts:88` "`const next = this.nextWaiting(entry);`".
4. The delayed Enter is already a timer in both branches, and the boundary branch releases in `finally`: `src/harness/input.ts:40` "`setTimeout(() => pty.input(ptyId, '\r'), ENTER_DELAY_MS);`", `src/harness/input.ts:53` "`setTimeout(() => {`", `src/harness/input.ts:58` "`lease.release();`".
5. `onDropped` is already forwarded to `boundary.acquire`: `src/harness/input.ts:61` "`}, onDropped);`".
6. The spec already promises the intended outcome: `product/specs/harness.md:873` "`A failed automated write does not keep the harness locked`".

## Existing functionality

1. `WriteBoundary.releaseAfterFailedStart` already releases a lease whose start threw and swallows a secondary replay error (`src/harness/write-boundary.ts:96`) "`private releaseAfterFailedStart(lease: WriteLease): void {`". Reuse it unchanged.
2. `WriteBoundary.nextWaiting` already calls the stored `dropped` callback for a waiting write whose generation is stale (`src/harness/write-boundary.ts:109`) "`next.dropped?.();`". The new containment extends the same reporting idea to a waiting start that throws.
3. The caller queue's `onDropped` closure already resets only its own write (`src/harness/delegation/caller-writes.ts:98`) "`if (this.inFlight !== prompt) return;`". Reuse that guard as the model for the delivery reset.
4. `src/harness/input.test.ts` already pins paste and submit failures at the boundary, so the timer change extends existing tests instead of inventing a new harness.

## Implementation steps

1. In `src/harness/input.ts`, wrap the no-boundary delayed Enter in `try`/`catch` and call `onDropped?.()` from the catch.
2. In the same function's boundary branch, wrap the owned Enter write in `try`/`catch`, call `onDropped?.()` from the catch, and keep `lease.release()` in the `finally` so the lease is released exactly once.
3. In the boundary start callback, catch a paste failure. With an `onDropped` callback, report it and release the lease without throwing; without one, keep the current `lease.release(); throw error;` behavior. Build with `$janissary/scripts/run.mjs check-diff`.
4. In `src/harness/delegation/delivery.ts` `Delivery.tick`, wrap the `typeIntoHarness` call in `try`/`catch` and, on a throw, set `delivery.inFlight = false` and delete `delivery.writtenAt`. Build with `$janissary/scripts/run.mjs check-diff`.
5. In `src/harness/delegation/caller-writes.ts` `CallerWriteQueue.tick`, wrap the `typeIntoHarness` call in `try`/`catch` and, on a throw, clear `this.inFlight` and `this.writtenAt`. Build with `$janissary/scripts/run.mjs check-diff`.
6. Extend the tests in `src/harness/input.test.ts` and `src/harness/delegation/delivery.test.ts` as the Tests section names. Build with `$janissary/scripts/run.mjs check-diff`.
7. Add a sentence to `product/specs/harness.md` "Delegated prompt delivery" stating that a prompt whose write fails is dropped while the remaining queue continues and the run's status is unchanged.

## Tests

- `src/harness/input.test.ts`
  - Update "releases the boundary when the delayed submit throws": the timer no longer throws, `onDropped` is called once, and the boundary is free afterwards. Ties to requirement 4.
  - New: the no-boundary delayed Enter failure is contained and reported through `onDropped`. Ties to requirement 3.
  - New: a waiting boundary write whose paste throws reports `onDropped` instead of escaping the release, and the boundary still advances. Ties to requirement 5.
- `src/harness/delegation/delivery.test.ts`
  - New in "delivery loop": `pty.input` throws on the paste and on a later submit; after each failure `record.delivery.inFlight` is false and the following prompt is still written. Ties to requirements 1 and 3.
  - New in "caller writes": `pty.input` throws on the paste and on a later submit; the queue starts the next pending prompt afterwards. Ties to requirements 2 and 3.

## Out of scope

- Retrying a dropped write or settling the run failed for it; the drop releases the turn and leaves retry policy to the caller (`product/plans/complete/harness-delegation.md:222`).
- Containing a failure while replaying held human input inside `WriteBoundary.release`; the boundary already advances to the next write, and the error's reporter is the raw PTY path.
- Error handling for the other `typeIntoHarness` callers (`src/schedule/manager.ts`, `src/commands/send.ts`, `src/remote/serve-delegation-terminal.ts`), which pass no `onDropped` and keep today's synchronous behavior.
- Changing the remote PTY adapter or the boundary's generation rules.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm the regression by reading the new delivery test against the unfixed code: with the old `Delivery.tick`, the paste throw leaves `inFlight` true and no later prompt is written, and the submit throw surfaces as an uncaught timer error; after the fix both assertions pass. The input test likewise shows the old delayed-submit throw escaping `vi.advanceTimersByTime` and the new one reporting through `onDropped` with the boundary released.
