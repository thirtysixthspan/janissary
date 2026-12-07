# Settle queued automated writes dropped by PTY invalidation

**Complexity: 5/10** — ~18 added lines across 4 production files, 6 requirements and 5 scenarios (p=4.96).

## Goal

`WriteBoundary` serializes automated prompt writes per PTY id and drops a waiting write whose PTY generation was invalidated before it started. The drop is silent: the waiting entry's start callback never runs, so the paste-time callback that `Delivery` and `CallerWriteQueue` rely on to stamp `writtenAt` never fires, and their in-flight prompt is never cleared. A remote reattach or PTY replacement that drops one queued write therefore wedges that terminal's queue for the rest of the session. This change reports the drop back to the waiting caller so it can clear its in-flight state and let the next prompt start.

## Requirements

1. A waiting automated write discarded because its queued generation no longer matches the PTY entry reports the drop to its acquirer exactly once.
2. A waiting write whose generation is still live starts normally and never receives a drop report.
3. `typeIntoHarness` accepts an optional drop callback, forwards it to the boundary's acquire, and never reports a drop on the no-boundary path.
4. `Delivery` clears its in-flight prompt and written timestamp when its queued write is dropped, so the loop writes the next queued prompt after the replacement.
5. `CallerWriteQueue` clears its in-flight prompt and written timestamp on a drop only while that prompt is still the one it tracks, so the next queued prompt starts.
6. A dropped write writes neither its paste nor its submit to the replacement PTY.

## Design decisions

- **The waiting entry carries the drop callback.** `WaitingRun` gains a `dropped` closure beside `generation` and `run`, and `acquire` takes it as an optional third argument. The boundary owns the queue, so it is the only place that knows an entry was discarded; the acquirer owns what a drop means for its own state (Requirement 1).
- **The drop runs where the stale entry is discarded.** `nextWaiting` already shifts entries until one matches the current generation; it invokes `dropped` for each entry it skips and leaves the live entry's `run` path untouched (Requirements 1 and 2).
- **The callback is optional.** Existing acquirers that pass nothing keep the old silent-drop behavior, and `typeIntoHarness` only forwards a callback when the caller supplied one (Requirement 3).
- **Delivery clears unconditionally, CallerWriteQueue behind an identity guard.** `Delivery` never starts another prompt while `inFlight` is set, so the dropped write is always its current one. `CallerWriteQueue` mirrors its existing `onWritten` guard, `if (this.inFlight === prompt)`, because a stopped or reused queue may already track a later prompt when the drop arrives (Requirements 4 and 5).
- **No retry.** The drop releases the turn; the dropped prompt itself is not re-queued, matching the boundary's existing discard semantics (Requirement 6).

## Preserved behavior

1. A waiting write is dropped rather than written to the replacement. Guarded by `drops the waiting write when the PTY is replaced while another write waits` in `src/harness/delegation/delivery.test.ts`.
2. A queued delivery prompt is not marked landed before the boundary writes it. Guarded by `does not mark a queued prompt landed before the boundary writes it` in `src/harness/delegation/delivery.test.ts`.
3. Two automated writes never interleave; the second waits for the first. Guarded by `does not interleave two automated writes; the second waits for the first`.
4. Held human input replays in arrival order after the Enter. Guarded by `holds human input typed during a paste and replays it in order after the Enter`.
5. Releasing a lease twice remains a no-op. Guarded by `releasing the same lease twice neither replays again nor restarts the queue` in `src/harness/write-boundary.test.ts`.

## Assumptions

1. `src/harness/write-boundary.ts:102` is the discard point, quoted `private nextWaiting(entry: BoundaryEntry): (() => void) | undefined {`, and it currently returns the live entry's run without notifying skipped ones.
2. `src/harness/input.ts:42` is the only production acquire, quoted `boundary.acquire(ptyId, (lease) => {`, so extending the boundary signature touches one production caller.
3. `src/harness/delegation/delivery.ts:156` passes the paste-time callback, quoted `typeIntoHarness(this.deps.pty, terminal.ptyId, terminal.harnessName, prompt, () => {`, which sets `delivery.writtenAt`.
4. `src/harness/delegation/caller-writes.ts:79` passes the guarded paste-time callback, quoted `if (this.inFlight === prompt) this.writtenAt = (this.deps.now ?? Date.now)();`.
5. `src/harness/write-boundary.ts:71` is the invalidation entry point, quoted `invalidate(ptyId: string): void {`, which bumps the entry generation and leaves the waiting queue for `release` to drain.

## Existing functionality

1. `WriteBoundary.nextWaiting` at `src/harness/write-boundary.ts:102` already drains stale waiting entries; the fix adds the notification to that loop rather than a second scan.
2. `typeIntoHarness` at `src/harness/input.ts:27` already accepts an optional `onWritten` callback, so an optional `onDropped` parameter follows the same shape.
3. `Delivery.tick` at `src/harness/delegation/delivery.ts:148` already clears `inFlight` and `writtenAt` when a settled capture proves the write landed; the drop callback clears the same fields when the write can never land.
4. `CallerWriteQueue.tick` at `src/harness/delegation/caller-writes.ts:66` already clears `inFlight` and `writtenAt` when the write settles, with the same identity guard the drop callback reuses.

## Implementation steps

1. In `src/harness/write-boundary.ts`, add an optional `dropped` closure to `WaitingRun`, add an optional third `dropped?: () => void` parameter to `acquire`, push it with the waiting entry, and invoke it in `nextWaiting` for every entry discarded on a generation mismatch. Checkpoint `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/input.ts`, add an optional `onDropped?: () => void` parameter after `onWritten` and pass it as `boundary.acquire`'s third argument; the no-boundary branch ignores it. Checkpoint.
3. In `src/harness/delegation/delivery.ts`, pass a drop callback to `typeIntoHarness` that sets `delivery.inFlight = false` and deletes `delivery.writtenAt`. Checkpoint.
4. In `src/harness/delegation/caller-writes.ts`, pass a drop callback to `typeIntoHarness` that clears `this.inFlight` and `this.writtenAt` only while `this.inFlight === prompt`. Checkpoint.
5. Add the three regression cases below to `src/harness/write-boundary.test.ts` and `src/harness/delegation/delivery.test.ts`. Checkpoint.
6. Add one sentence to `product/specs/harness.md` § Serialized prompt writes saying a dropped queued write releases its turn. Checkpoint.

## Tests

`src/harness/write-boundary.test.ts`:

- A second acquire waits behind a holder, the PTY is invalidated, the holder releases, and the waiting start never ran while its drop callback ran once (Requirements 1 and 2).

`src/harness/delegation/delivery.test.ts`, in the `delivery loop` block:

- A delivery write waits behind another boundary writer, the PTY is invalidated, and after the holder's release the loop writes the next prompt to the replacement; the dropped prompt's paste never appears (Requirements 4 and 6).

`src/harness/delegation/delivery.test.ts`, in the `caller writes` block:

- A caller queue write waits behind another boundary writer, the PTY is invalidated, and the queue starts the later prompt once the waiting write is dropped (Requirement 5).

The preserved cases above stay green unchanged.

## Out of scope

- Retrying or reporting the dropped prompt as a run failure; the drop releases the turn and leaves retry policy to the caller.
- The no-boundary path, which has no queue and therefore never drops.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the new cases alone with `npx vitest run src/harness/write-boundary.test.ts src/harness/delegation/delivery.test.ts -t "dropped"` and confirm they pass; on the pre-fix boundary the delivery case fails because `inFlight` never clears and the second prompt is never written. For a visible check in a scratch instance, queue two delegated prompts at one child harness and replace its PTY while the first paste is in flight: the second prompt must still reach the replacement session.
