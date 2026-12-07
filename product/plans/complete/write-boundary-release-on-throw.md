# Release the write lease when a write callback throws

**Complexity: 4/10** — ~24 added production lines across 2 files, 4 requirements, 4 test scenarios (p=4.49).

## Goal

`WriteBoundary` serializes automated prompt writes per PTY and holds human typing during the paste-and-Enter span. Today a throw from the write path leaves the lease held forever: the start callback runs without a guard, a replay write that throws aborts the release before the waiting queue advances, and the delayed Enter in `typeIntoHarness` releases only after its write succeeds. One failed write therefore wedges that PTY's prompt path for the rest of the process. This repair makes every failure path release the lease while still propagating the original exception.

## Requirements

1. When an acquired start callback throws, its lease is released and the error still propagates: a later acquire on the same PTY runs instead of waiting forever.
2. Releasing a lease advances the waiting queue even when replaying held human input throws, and the held buffer is not left behind to strand later input.
3. A paste write that throws in `typeIntoHarness` releases its lease instead of holding the PTY.
4. A delayed submit that throws in `typeIntoHarness` releases its lease in a `finally` instead of holding the PTY.

## Design decisions

- **Guard inside `run`, not at the call site.** `acquire` wraps `start(lease)` in a try/catch so both the immediate run and every queued run are covered; on failure it releases the lease and rethrows the original error.
- **A secondary replay failure must not mask the start failure.** The release performed from that catch is itself guarded: if replaying held input throws while releasing, the queue has already advanced and the original start error is the one rethrown. The plan specifies the explanatory comment in that empty catch.
- **`release` keeps the replay error visible but cannot skip the queue.** The replay and the waiting-queue advance sit in a try/finally: a throwing replay write still reaches `nextWaiting`, then its error propagates as before.
- **`input.ts` releases on every path.** The paste and `onWritten` are wrapped so a throw releases before rethrowing (a failed paste must not schedule an Enter), and the delayed submit is wrapped in try/finally so `lease.release()` runs even when the PTY write throws. A double release stays a no-op.

## Preserved behavior

1. Two automated writes never interleave; the second waits for the first's Enter and release. Pinned by `src/harness/delegation/delivery.test.ts` "does not interleave two automated writes; the second waits for the first".
2. Human input typed during a paste is held and replayed in order after the Enter. Pinned by `src/harness/delegation/delivery.test.ts` "holds human input typed during a paste and replays it in order after the Enter".
3. A close or replacement during the paste drops the held buffer and never delivers it to the replacement. Pinned by `src/harness/delegation/delivery.test.ts` "drops the held buffer when the PTY is replaced, and the replay never reaches the replacement".
4. Releasing twice is a no-op, and input typed after release goes straight through. Pinned by `src/harness/delegation/delivery.test.ts` "writes input straight through after the boundary is released".

## Assumptions

1. `src/harness/write-boundary.ts:37` `acquire(ptyId, start)` is the only place a lease is created, so a guard in its `run` covers every holder.
2. `src/harness/write-boundary.ts:73` `release(lease)` is the only place `nextWaiting` is called, so wrapping it in try/finally is enough to keep queued writers moving.
3. `src/harness/input.ts:42` `boundary.acquire` is the only boundary user in the paste-and-submit writer; `pty.input` is the throwing call in production (`PseudoterminalManager.input` writes through `session.write`).
4. `release` is idempotent (`entry.holder !== lease` returns early), so the local release in `input.ts` plus the guard in `acquire` cannot double-replay.

## Existing functionality

1. `src/harness/write-boundary.ts:73` `private release(lease: WriteLease)` already clears the holder, replays held input, and starts the next waiting run; it only needs the failure path made non-blocking.
2. `src/harness/write-boundary.ts:84` `nextWaiting(entry)` already skips runs from a stale generation; the repair reuses it rather than adding a second queue walk.
3. `src/harness/delegation/delivery.test.ts:1105` `describe('input serialization')` already exercises the boundary through `typeIntoHarness`; the new tests extend the same behavior at the boundary's own layer.

## Implementation steps

1. In `src/harness/write-boundary.ts`, wrap `start(lease)` in `acquire`'s `run` with a try/catch that releases the lease through a small private helper and rethrows the original error. The helper catches a secondary replay failure after the queue has advanced, with a comment explaining why it is swallowed. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In the same file, change `release` so the replay (or the stale-generation buffer clear) runs in a try/finally whose finally advances the waiting queue and deletes an empty entry. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/input.ts`, wrap the paste write and `onWritten` so a throw releases the lease and rethrows, and wrap the delayed submit's owned write in try/finally around `lease.release()`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. Add `src/harness/write-boundary.test.ts` with the cases below, and extend `src/harness/input.test.ts` with the two failing-write cases. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/write-boundary.test.ts`:

- A start callback that throws releases its lease: a write queued during it still runs, held input is replayed to the write callback, and a later hold returns false. (Requirement 1)
- A replay write that throws still advances the waiting queue: the queued acquire runs, the error propagates from `release`, and the held buffer is gone so a later hold returns false. (Requirement 2)

`src/harness/input.test.ts`:

- A paste write that throws propagates but leaves the boundary free, so a later hold returns false. (Requirement 3)
- A delayed submit that throws propagates from the timer but leaves the boundary free. (Requirement 4)

## Out of scope

- Broader colocated coverage of the boundary (serialized order, invalidation wiring through `PseudoterminalManager.humanInput`, idempotent release): that is the next recorded pull-request backlog entry.
- Changing how node-pty write errors are surfaced to the user or the run record.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then, in a delegated child's terminal, type during the first prompt's paste while the PTY write path is healthy: the text appears after the submitted prompt, in order. To see the failure path without a real broken PTY, read the two new `write-boundary.test.ts` cases: reverting the try/catch leaves the second acquire never running, and reverting the try/finally makes the replay-throw case fail on the queued acquire.
