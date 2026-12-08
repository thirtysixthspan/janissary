# Write typing for a replaced PTY straight through instead of holding it behind a stale lease

**Complexity: 2/10** — ~3 added lines in 1 file, 4 requirements, 3 scenarios (p=3.82)

## Goal

When a remote PTY is re-registered under its recorded id while a delegated or scheduled write is mid-flight, `WriteBoundary.invalidate` bumps the generation but leaves the stale lease as `holder`. `hold()` then keeps capturing keystrokes the user sends to the replacement PTY, and the stale lease's release discards them as belonging to the old generation, so up to one Enter delay of typing into the new terminal is silently lost. This change makes `hold()` stop capturing input once only a stale lease is outstanding, so that typing reaches the live replacement PTY immediately, as requirement 42 of the harness delegation plan ("replay in order after submission to the same live PTY") and the "Serialized prompt writes" spec intend.

## Requirements

1. Human input for a PTY whose current holder lease belongs to an older generation (the PTY was closed or replaced after the lease was acquired) is not held: `hold` returns false so the caller writes it straight through. From the backlog entry: "Typing during the stale window goes straight to the new PTY".
2. After a `registerRemotePty` replacement under the same id while a lease is outstanding, human input sent through `PseudoterminalManager.humanInput` before `lease.release()` reaches the replacement session's `channel.send` immediately, and is not replayed or duplicated when the stale lease releases.
3. Human input while a lease of the current generation is held is still held and replayed on release (unchanged).
4. Input held before the invalidation is still discarded, not replayed into the replacement (unchanged): "leave `release` clearing the stale span's held input as it does today".

## Design decisions

- Compare `entry.holder.generation` with `entry.generation` inside `WriteBoundary.hold` and return false on mismatch. This is the single place keystrokes are captured, so both the near-side `PseudoterminalManager.humanInput` and the far-side `ServeProcessWrites` pick up the fix with no caller change (see Assumptions 1 and 2).
- Leave `release`, `invalidate`, `owns`, and the waiting queue unchanged. A new automated write acquired after the replacement still waits behind the stale holder and, once it starts, takes a fresh current-generation lease that `hold` honors again (see Assumption 3).
- No new types or modules; the fix is one guard in an existing method.

## Preserved behavior

1. Typing during a live automated write is held and replayed in arrival order on release; regression: typing spliced into a paste. Pinned by `src/harness/write-boundary.test.ts` "replays held input in arrival order when the lease releases".
2. Held input from before an invalidation is discarded and the stale lease no longer owns the PTY; regression: old typing delivered to the replacement or a stale Enter written. Pinned by `src/harness/write-boundary.test.ts` "invalidate drops held input and stales the lease so its submit is suppressed" and `src/pseudoterminal-manager.test.ts` "registerRemotePty invalidates a replaced PTY so held typing never reaches the replacement".
3. A waiting write queued before invalidation is dropped and reported; regression: a stale prompt pasted into the replacement. Pinned by `src/harness/write-boundary.test.ts` "reports a waiting write dropped by invalidation and starts a live one without a report".

## Assumptions

1. `src/pseudoterminal-manager.ts:139` — `if (!this.boundary.hold(id, data)) this.input(id, data);` writes input straight through whenever `hold` returns false.
2. `src/remote/serve-processes-writes.ts:26` — `if (!this.boundary.hold(id, data)) this.write(id, data);` uses the same contract on the far side.
3. `src/harness/write-boundary.ts:52-53` — `if (entry.holder === undefined) run(); else entry.waiting.push(...)` queues a new acquire behind any holder, stale or not, and `leaseFor` stamps the lease with the then-current `entry.generation`.
4. `src/pseudoterminal-manager.ts:118` — `registerRemotePty` calls `this.boundary.invalidate(id)` before installing the replacement session.

## Existing functionality

1. `src/harness/write-boundary.ts:67` — `owns(lease)` already compares `entry.generation === lease.generation`; `hold` reuses the same comparison against `entry.holder`.
2. `src/pseudoterminal-manager.test.ts:25` — `holdTyping` helper and the `registerRemotePty` replacement test at line 414 provide the fixture shape for the new test.

## Implementation steps

1. In `WriteBoundary.hold` in `src/harness/write-boundary.ts`, return false when there is no holder or when the holder's generation differs from the entry's current generation; update the method's comment to say input for a replaced PTY is written through. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` "Serialized prompt writes" to say typing that arrives after the terminal was replaced, while the replaced terminal's write is still finishing, goes straight to the new terminal.

## Tests

1. `src/pseudoterminal-manager.test.ts`, next to the `registerRemotePty` replacement test: acquire a lease, replace the session under the same id with `registerRemotePty`, send human input before `lease.release()`, and assert it reaches `channel.send` as an input frame immediately; then release and assert it was sent exactly once (Requirements 1 and 2).
2. `src/harness/write-boundary.test.ts`: after `invalidate` with a lease still outstanding, `hold` returns false; a write acquired after invalidation starts on release and `hold` returns true during it (Requirements 1 and 3).
3. Existing invalidation and held-input-discard cases in both files keep passing (Requirement 4 and Preserved behavior).

## Out of scope

- Changing how a waiting write acquired after the replacement queues behind the stale holder.
- Changing `release`, `invalidate`, or the far-side `ServeProcessWrites` beyond inheriting the `hold` change.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: in the new `pseudoterminal-manager.test.ts` case, temporarily revert the `hold` guard and confirm the test fails because `channel.send` received no input frame before release; restore it and confirm it passes.
