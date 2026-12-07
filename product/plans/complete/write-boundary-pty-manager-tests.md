# Add colocated tests for the write boundary and its PTY-manager wiring

**Complexity: 2/10** — test-only: no production lines or files, 9 requirements, 12 scenarios (p=4.15).

## Goal

`src/harness/write-boundary.ts` now has a colocated test file, but it only pins the two failure paths added by the lease-release fix. Its serialization, replay ordering, invalidation, and idempotent-release behavior is covered only indirectly through `src/harness/delegation/delivery.test.ts`, and the `humanInput` entry point plus the invalidation call sites in `src/pseudoterminal-manager.ts` have no tests at all. This change completes the colocated coverage so a regression in hold and replay ordering, or in the kill, close, exit, and replacement invalidation wiring, fails a test instead of silently splicing or dropping input.

## Requirements

1. `src/harness/write-boundary.test.ts` pins that a second `acquire` on the same PTY runs only after the current lease releases, in that order.
2. It pins that held input replays in arrival order when the lease releases.
3. It pins that `invalidate` discards held input and makes the lease stale (`owns` false), so the delayed submit is suppressed.
4. It pins that `invalidate` drops an acquire that was already waiting.
5. It pins that releasing the same lease twice neither replays held input again nor restarts the waiting queue.
6. `src/pseudoterminal-manager.test.ts` pins `humanInput` writing straight through when no automated write holds the PTY.
7. It pins `humanInput` holding typing while a lease is held and replaying it on release.
8. It pins boundary invalidation reached from `kill`, `closeTab`, `closeAll`, `handleExit`, and `registerRemotePty`, including that a replaced PTY never receives the held text.
9. The existing `src/harness/input.test.ts` and `src/harness/delegation/delivery.test.ts` cases stay intact and green.

## Design decisions

- **Extend the existing colocated files.** `src/harness/write-boundary.test.ts` already exists with the two failure-path cases, and `src/pseudoterminal-manager.test.ts` already owns the manager's spawn mock, so both changes append to those files rather than creating new ones.
- **Drive the boundary through its public API only.** Tests call `acquire`, `hold`, `owns`, `invalidate`, and `release` and assert the observable `write` callback calls and return values, never the private entry map (Assumption 1).
- **Observe manager invalidation through the boundary.** Each lifecycle path is exercised after a lease is taken and typing is held; releasing afterwards must not write the held text and `hold` must then answer false, which proves the generation was bumped and the entry dropped (Assumptions 2 and 3).
- **A stub channel stands in for the remote.** `registerRemotePty` only calls `attach` and `send` on the channel, so a two-method stub is enough and the remote session module stays unmocked (Assumption 4).
- **Reach `handleExit` through the captured spawn handlers.** The file already captures `onExit` from the mocked `spawnPty`; the invalidation case uses that same hook rather than calling a private method (Assumption 5).
- **No spec change.** Every behavior these tests pin is already stated in `product/specs/harness.md` § Serialized prompt writes; this change adds no behavior.

## Preserved behavior

1. A throwing start callback releases its lease and the queued acquire still runs. Pinned by `src/harness/write-boundary.test.ts` "releases the lease when a start callback throws so a later acquire still runs".
2. A throwing replay write still advances the waiting queue and does not strand held input. Pinned by `src/harness/write-boundary.test.ts` "advances the waiting queue when a replay write throws".
3. Human input typed during a paste is held and replayed in order after the Enter, and two automated writes never interleave. Pinned by `src/harness/delegation/delivery.test.ts` "holds human input typed during a paste and replays it in order after the Enter" and "does not interleave two automated writes; the second waits for the first".
4. A close or replacement drops the held buffer and any waiting write instead of delivering them to the replacement. Pinned by `src/harness/delegation/delivery.test.ts` "drops the held buffer when the PTY is replaced, and the replay never reaches the replacement" and "drops the waiting write when the PTY is replaced while another write waits".
5. A failed paste or submit in `typeIntoHarness` releases the boundary. Pinned by `src/harness/input.test.ts` "releases the boundary when the paste write throws" and "releases the boundary when the delayed submit throws".

## Assumptions

1. `src/harness/write-boundary.ts:30` exposes the whole surface under test on the class, quoted `export class WriteBoundary {`, with `acquire`, `hold`, `owns`, and `invalidate` public and `release` reached through the lease.
2. `src/pseudoterminal-manager.ts:24` exposes the boundary as a public field, quoted `readonly boundary = new WriteBoundary((id, data) => { this.input(id, data); });`, so a test can take a lease without spawning a real harness.
3. `src/pseudoterminal-manager.ts:138` routes human typing through the boundary first, quoted `humanInput(id: string, data: string): void {`, so a held keystroke is observable as a missing `write` call.
4. `src/pseudoterminal-manager.ts:111` invalidates before constructing the replacement session, quoted `registerRemotePty(`, with `this.boundary.invalidate(id);` at line 118; a stub channel satisfies `createRemotePtySession`'s `attach` and `send` calls.
5. `src/pseudoterminal-manager.test.ts:24` captures the spawn handlers, quoted `let capturedHandlers:`, and existing tests already invoke `capturedHandlers!.onExit(id, 0)` to reach `handleExit`.

## Existing functionality

1. `src/harness/write-boundary.test.ts:4` `describe('WriteBoundary', ...)` already holds the two failure-path tests; the new cases extend the same block.
2. `src/harness/delegation/delivery.test.ts:1105` `describe('input serialization')` already exercises hold, replay, and invalidation through `typeIntoHarness`; the new boundary tests cover the same behavior at its own layer without touching those cases.
3. `src/pseudoterminal-manager.test.ts:35` already mocks `spawnPty` and returns a session with `write`, `resize`, and `kill` spies, so `humanInput` and every invalidation path can be driven with the existing fixture.
4. `src/controller/tab-adapter.test.ts` already pins that the adapter forwards owned input to `humanInput`; this change tests the manager behind that call, not the adapter.
5. `product/specs/harness.md` § Serialized prompt writes already documents one writer at a time, ordered replay, replacement drops, and failure release; it needs no edit.

## Implementation steps

1. Append the five cases from the Tests section to `src/harness/write-boundary.test.ts`, importing `WriteLease` as a type alongside the existing `WriteBoundary` import. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. Extend `src/pseudoterminal-manager.test.ts` with a small helper that acquires a lease and holds typing, the two `humanInput` cases, and the invalidation cases for `kill`, `closeTab`, `closeAll`, `handleExit`, and `registerRemotePty`; import `WriteLease` and `RemoteChannel` as types. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Read `product/specs/harness.md` § Serialized prompt writes against the new cases; confirm every assertion is already documented and leave the spec unchanged. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/write-boundary.test.ts`:

- Two acquires on one PTY: the second's callback does not run until the first lease releases, and the recorded order is first start, first end, second. (Requirement 1)
- A lease holds three keystrokes, nothing is written while held, and release writes them in arrival order. (Requirement 2)
- A lease holds typing, then `invalidate`: `owns` answers false, release writes nothing, and a later hold answers false. (Requirement 3)
- A second acquire is waiting when `invalidate` runs: releasing the first lease never starts the waiting write. (Requirement 4)
- A lease with held input and a waiting acquire is released twice: the held input is written once and the waiting acquire runs once. (Requirement 5)

`src/pseudoterminal-manager.test.ts`:

- `humanInput` on a spawned PTY with no lease writes the keystroke straight to the session. (Requirement 6)
- While a lease is held, `humanInput` writes nothing; releasing the lease replays the keystroke to the session. (Requirement 7)
- After holding typing, each of `kill`, `closeTab`, `closeAll`, and `handleExit` (through the captured `onExit`) leaves the held text unwritten on release and `hold` answering false. (Requirement 8)
- After holding typing on an id that `registerRemotePty` re-registers under the same recorded id, release writes no input frame to the stub channel and `hold` answers false. (Requirement 8)

The existing cases named in Preserved behavior stay untouched and must keep passing.

## Out of scope

- Any production change to `src/harness/write-boundary.ts`, `src/harness/input.ts`, or `src/pseudoterminal-manager.ts`.
- Tests for the adapter's ownership gate (`src/controller/tab-adapter.test.ts` already covers it).
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Adding a spec section; the behavior is already documented.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read the two changed test files and confirm every scenario above is present by name, and read `product/specs/harness.md` § Serialized prompt writes to confirm no assertion goes beyond it. Reverting any single invalidation call site (`kill`, `closeTab`, `closeAll`, `handleExit`, `registerRemotePty`) must make its corresponding manager test fail on the held-text assertion; deleting the generation check in `release` must make the boundary's invalidate and idempotent-release tests fail.
