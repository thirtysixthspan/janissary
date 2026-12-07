# Record a delegated prompt as written only once its paste reaches the PTY

**Complexity: 2/10** — ~8 added production lines across 3 files, 4 requirements, 1 new test scenario (p=4.04).

## Goal

The delegated delivery loop and the caller write queue stamp `writtenAt` before they hand a prompt to `typeIntoHarness`. The per-PTY write boundary may already have a writer, in which case the paste is queued and happens later. A settled empty-composer capture taken after the premature stamp then looks like proof that the write landed, so the in-flight flag clears and the next prompt is taken while the previous one is still waiting to be written. This plan moves the stamp to the moment the paste actually reaches the PTY, through an optional callback on the shared input path, so the settle check can never release a prompt that was not written yet. The gate predicates and the settle check stay exactly as they are.

## Requirements

1. `typeIntoHarness` accepts an optional callback and invokes it immediately after the paste is written, in both the boundary and the no-boundary paths.
2. `Delivery.tick` records `writtenAt` only when that callback fires, and keeps `inFlight` set until it does.
3. `CallerWriteQueue.tick` records `writtenAt` only when that callback fires.
4. A settled empty-composer capture taken while a prompt still waits behind another automated write neither clears the in-flight state nor releases the next prompt.

## Design decisions

- **The callback belongs on `typeIntoHarness`, not on each caller.** That function is the single place that hands the paste to the boundary, so it is the only place that knows when the paste actually runs. Callers pass a closure that stamps their own bookkeeping.
- **The callback fires after the payload write and before the delayed Enter.** `writtenAt` is then the paste's time, and the existing `writtenAt + ENTER_DELAY_MS` settle window still covers the submit that follows.
- **No failure signal is needed today.** The boundary never discards a queued writer: `invalidate` bumps the generation and clears held human input, while every waiting writer still runs when the holder releases. If a later change lets the boundary drop a queued write, it must settle that write's callback as failed so the queue can clear or retry instead of waiting forever.
- **The callback is optional.** The schedule manager and the `send` command keep calling `typeIntoHarness` with four arguments and keep their current behavior.

## Preserved behavior

1. Human input typed during a paste is held and replayed in order after the Enter: existing test `holds human input typed during a paste and replays it in order after the Enter`.
2. Two automated writes never interleave; the second waits for the first: existing test `does not interleave two automated writes; the second waits for the first`.
3. A settled empty capture that predates the submit never clears the in-flight write: existing test `keeps a write in flight when a settled empty capture predates its submit`.
4. The next prompt is released only after a settled post-submit empty capture: existing test `writes the next prompt only after a settled empty capture taken after the submit`.
5. The caller queue keeps one paste-and-submit in flight per caller terminal: existing test `writes two runs of one caller as two distinct paste-and-Enter writes`.
6. The delivery gate, the event gate, and the settle check keep their current decisions: existing tests `keeps a write in flight when a settled empty capture predates its submit` and `writes the next prompt only after a settled empty capture taken after the submit` pin them.

## Assumptions

1. `src/harness/input.ts:35` `boundary.acquire(ptyId, (lease) => {` defers the paste until the boundary runs the callback, so a caller cannot know the write time when it calls.
2. `src/harness/delegation/delivery.ts:156` `delivery.writtenAt = (this.deps.now ?? Date.now)();` runs before `typeIntoHarness` on line 157, and `delivery.ts:148` `if (delivery.inFlight && this.writeLanded(terminal, delivery))` is the only place that clears it.
3. `src/harness/delegation/caller-writes.ts:79` `this.writtenAt = (this.deps.now ?? Date.now)();` runs before `typeIntoHarness` on line 80, and `caller-writes.ts:66` `if (this.inFlight !== undefined && writeSettled(terminal?.capture, this.writtenAt))` is the only place that clears it.
4. `src/harness/write-boundary.ts:74` `const next = entry.waiting.shift();` starts a queued writer on release, and `invalidate` (lines 61-66) only bumps the generation and clears held input.

## Existing functionality

1. `src/harness/input.ts:27` `export function typeIntoHarness(pty: HarnessPty, ptyId: string, name: string, text: string): void` already owns both write paths; extend its signature rather than wrapping it at each call site.
2. `src/harness/delegation/delivery.ts:92` `export function writeSettled(capture: ScreenCapture | undefined, writtenAt: number | undefined): boolean` already treats an undefined `writtenAt` as not landed, which is exactly the state a queued prompt should be in.
3. `src/harness/delegation/delivery.test.ts:1064` `function boundaryPty()` builds a real `WriteBoundary` over a mocked PTY input, and the delivery loop helpers build a mutable terminal with a controllable clock, both reusable by the new case.

## Implementation steps

1. Extend `typeIntoHarness` in `src/harness/input.ts` with an optional `onWritten` callback and invoke it immediately after the payload write in the no-boundary path and inside the boundary's acquire callback after the payload write. Keep the delayed Enter unchanged. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/delivery.ts`, stop stamping `writtenAt` before the call; pass a callback that stamps `delivery.writtenAt` with the delivery clock, leaving `inFlight` true while the write waits. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/caller-writes.ts`, do the same for `this.writtenAt`, stamping only while that prompt is still the in-flight one. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. Add the case described under Tests to `src/harness/delegation/delivery.test.ts`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/delivery.test.ts`:

- A second automated write holds the boundary when a delivery tick takes a prompt: the prompt's `writtenAt` stays undefined and `inFlight` stays true even after a settled empty capture taken after the tick's clock, and `writtenAt` is stamped once the boundary writes the paste.

## Out of scope

- Dropping automated writes queued before a PTY invalidation (a separate pull-request backlog entry).
- Releasing the write lease when a write callback throws (a separate pull-request backlog entry).
- Colocated tests for the write boundary and its PTY-manager wiring (a separate pull-request backlog entry).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the delivery and input tests together (`npx vitest run --project server src/harness/delegation/delivery.test.ts src/harness/input.test.ts`) and confirm the new case fails against the old stamping and passes with the callback.
