# Drop automated writes queued before a PTY invalidation

**Complexity: 3/10** — ~12 added lines, 1 file, 5 requirements (p=4.13).

## Goal

`WriteBoundary` serializes automated prompt writes per PTY id and invalidates an id when its PTY closes or is replaced. Invalidation already makes the running lease stale, so its delayed Enter is suppressed, and it drops held human input. A second automated write that was already waiting in the boundary's queue, however, is started after the invalidation under the new generation, so both its paste and its submit are written to whatever now owns the id. This change records the generation each waiting write was queued under and skips a waiting write whose generation no longer matches, so a prompt queued for a dead PTY is dropped instead of being delivered to its replacement.

## Requirements

1. An automated write that was waiting when its PTY is invalidated never writes its paste or its submit afterwards.
2. An automated write acquired after the invalidation still runs once the slot frees, so the replacement session receives only post-invalidation writes.
3. Held human input is replayed before the next live writer only when the releasing lease's generation still matches the entry's.
4. Releasing a lease twice remains a no-op.
5. Two automated writes still never interleave, and held human input still replays in arrival order when the PTY is unchanged.

## Design decisions

- **Waiting entries carry their queue-time generation.** A waiting item becomes `{ generation, run }` instead of a bare closure, and `acquire` records `entry.generation` when it pushes. Invalidation is already the only thing that changes the generation, so the recorded number is exactly the "queued before invalidation" fact, with no separate stale flag to keep in sync (Assumption 1).
- **The queue advances only to a live entry.** A private helper drains waiting items until it finds one whose generation equals the entry's current generation, discarding the rest. `release` calls it where it used to `shift()` (Assumption 2).
- **A skipped write gets no lease.** Because `start` is never called for it, neither the paste nor the delayed Enter exists for the replacement, and nothing needs to be cancelled later.
- **Replay keeps its existing generation check.** `release` already replays held input only when `entry.generation === lease.generation` and otherwise clears the buffer; that stays as is (Assumption 3).

## Preserved behavior

1. Human input typed during a paste is held and replayed in order after the Enter when the PTY is unchanged. Guarded by `holds human input typed during a paste and replays it in order after the Enter` in `src/harness/delegation/delivery.test.ts`.
2. Two automated writes do not interleave; the second waits for the first. Guarded by `does not interleave two automated writes; the second waits for the first`.
3. Closing the PTY during the paste drops the held buffer. Guarded by `drops the held buffer when the PTY closes during the paste`.
4. Replacing the PTY during the paste drops the held buffer and the replay never reaches the replacement. Guarded by `drops the held buffer when the PTY is replaced, and the replay never reaches the replacement`.
5. Input typed after the boundary is released goes straight through. Guarded by `writes input straight through after the boundary is released`.

## Assumptions

1. `src/harness/write-boundary.ts:40` pushes the waiting closure, quoted `entry.waiting.push(run);`, and the closure reads the generation only when it later runs, through `leaseFor`.
2. `src/harness/write-boundary.ts:61` is the invalidation entry point, quoted `invalidate(ptyId: string): void {`, which bumps `entry.generation` and needs no other change.
3. `src/harness/write-boundary.ts:72` already conditions replay on the generation, quoted `if (entry.generation === lease.generation) this.replay(entry, lease.ptyId);`.
4. `src/harness/input.ts:42` is the only production caller that acquires the boundary, quoted `boundary.acquire(ptyId, (lease) => {`, so the waiting shape is internal to `write-boundary.ts`.

## Existing functionality

1. `WriteBoundary.acquire` at `src/harness/write-boundary.ts:32` already queues a second writer while one holds the slot; the fix extends that queue rather than adding a parallel one.
2. `WriteLease.generation` at `src/harness/write-boundary.ts:14` already records the generation a lease was taken under, and `owns` already compares it; the waiting entries reuse the same value.

## Implementation steps

1. In `src/harness/write-boundary.ts`, change the waiting type to carry a generation and a run closure, and push `{ generation: entry.generation, run }` in `acquire`. Checkpoint `$janissary/scripts/run.mjs check-diff`.
2. Add a private method that shifts waiting items until one matches the entry's current generation and returns its run, or `undefined` when none is left. Use it in `release` in place of `entry.waiting.shift()`, keeping the idempotent holder guard, the generation-conditioned replay, and the entry deletion when nothing is held or waiting. Checkpoint.
3. Extend `src/harness/delegation/delivery.test.ts` with the case below. Checkpoint.
4. Update `product/specs/harness.md` § Serialized prompt writes with the queued-write drop. Checkpoint.

## Tests

`src/harness/delegation/delivery.test.ts`, in the `input serialization` block:

- A first write holds the boundary and a second write is waiting; the PTY is invalidated and a third write is queued after it. Advancing the Enter delay writes nothing for the first or second write, runs the third, and the third's own Enter follows on the next advance. Asserting the recorded writes are exactly the first paste, the third paste, and the third Enter proves the stale second write was dropped rather than run on the replacement (Requirements 1 and 2).
- The existing cases above stay green (Requirements 3, 4, and 5).

## Out of scope

- Reporting the dropped write back to its caller as a failure; the proposal accepts the drop and leaves retry policy to the caller.
- A colocated `src/harness/write-boundary.test.ts`; a separate backlog entry owns the boundary's own test file.
- Releasing the lease when a write callback throws; a separate backlog entry owns that.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the new case alone with `npx vitest run src/harness/delegation/delivery.test.ts -t "replaced while another write waits"` and confirm it passes; on the pre-fix boundary it fails because the waiting write's paste appears between the first paste and the replacement paste. For a visible check in a scratch instance, queue two `send` commands at one harness tab and replace its PTY while the first paste is in flight: the second prompt must never appear in the replacement session. Seeing the second prompt's text or its Enter in the new session shows the bug.
