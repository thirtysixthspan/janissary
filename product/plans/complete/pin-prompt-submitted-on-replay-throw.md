# Pin prompt-submitted when lease release throws on held-input replay

**Complexity: 1/10** — 0 production lines or files, 1 requirement, 1 scenario (p=2.32)

## Goal

Pin the already-implemented `prompt-submitted` emission for the held-input replay failure path, so a future refactor cannot silently swallow the event when releasing the write-boundary lease throws. The recorded entry states: "The prompt-submitted event is not pinned when releasing the boundary lease throws on a held-input replay."

## Requirements

1. When the delayed Enter was written and releasing the boundary lease throws because held input replay fails, exactly one `prompt-submitted` event for that PTY is raised. (From the recorded entry title and its evidence paragraph.)

## Design decisions

- Make a test-only change: production code already catches a throwing `lease.release()`, then emits `prompt-submitted` when `enterWritten` is set, then calls `onFinished`, so no production edit is needed.
- Strengthen the existing "contains a held-input replay that throws inside the Enter timer" case in place, rather than adding a parallel case, because that case already builds the exact scenario: `boundary.hold('p1', 'typed')` queues input whose replay throws on release.
- Assert the collected `submitted` array equals exactly one `{ type: 'prompt-submitted', id: 'p1' }` after the timer, alongside the case's existing assertions that the timer does not throw, the Enter was written, and the boundary was freed. This rejects the wrong implementation that moves the emit inside the release `try` after `release()`, which would lose the event in exactly this scenario.
- Change no spec or help page: the fix changes no user-visible behavior, command, flag, or key binding, and only pins behavior the code and the completed subplan already specify.

## Preserved behavior

1. Keys held during an automated write are replayed after it, in order, and raising `prompt-submitted` must never drop, reorder, or duplicate them. Pinned by `src/harness/write-boundary.test.ts` "replays held input in arrival order when the lease releases".
2. A boundary-backed Enter that is written raises `prompt-submitted` exactly once after the timer. Pinned by `src/harness/input.test.ts` "raises prompt-submitted exactly once after the timer when a boundary-backed Enter is written".
3. `prompt-submitted` is raised before a throwing `onFinished` can swallow it. Pinned by `src/harness/input.test.ts` "raises prompt-submitted before a throwing onFinished can swallow it".

## Assumptions

1. The finish path catches a throwing lease release so completion continues: `src/harness/input.ts:40` `lease?.release();` inside the `try` at line 40, with the catch comment at line 43.
2. The emit follows the catch and is gated on the Enter having been written: `src/harness/input.ts:45` `if (enterWritten) messageBus.emit('pty', { type: 'prompt-submitted', id: ptyId });`.
3. The caller's callback runs after the emit: `src/harness/input.ts:46` `onFinished?.(submitted);`.
4. The existing replay-throws case queues held input whose boundary replay throws: `src/harness/input.test.ts:152` `if (data === 'typed') throw new Error('replay failed');` with `boundary.hold('p1', 'typed')` at line 156.
5. The case already collects events into `submitted` through the suite setup: `src/harness/input.test.ts:13` `messageBus.on('pty', 'prompt-submitted', (event) => {`.

## Existing functionality

1. The `submitted` collector and fake-timer setup in `src/harness/input.test.ts:10` `beforeEach(() => {` is reused as-is; the new assertion needs no new harness.
2. Neighboring cases already assert the exact collected array, for example `src/harness/input.test.ts:176` `expect(submitted).toEqual([{ type: 'prompt-submitted', id: 'p1' }]);`, which the strengthened case mirrors.
3. `WriteBoundary.hold` in `src/harness/write-boundary.ts` queues the held chunk that release replays; no change to it is needed.

## Implementation steps

1. In `src/harness/input.test.ts`, extend the existing "contains a held-input replay that throws inside the Enter timer" case with an exact `submitted` assertion after the timer advances, beside its existing Enter-written and boundary-freed assertions. Leave production code, the test's setup, and every other case unchanged. Build and check: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/input.test.ts` (requirement 1): the strengthened replay-throws case expects `submitted` to equal exactly `[{ type: 'prompt-submitted', id: 'p1' }]` once the Enter timer has run, while still expecting the timer not to throw, the Enter to have been written to `p1`, and the boundary to be free for a later hold. The case fails against the wrong implementation that emits inside the release `try` after `release()`, because the replay throw then skips the emit; it passes against the current catch-then-emit order.

## Out of scope

- Any production change in `src/harness/input.ts` or `src/harness/write-boundary.ts`: the emission order is already correct and this plan only pins it.
- Any spec, help, or documentation change: no user-visible behavior changes.
- Any other `prompt-submitted` case: neighboring cases already pin their paths exactly.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass, with the strengthened case green in `src/harness/input.test.ts`.
2. Fault-detection check: temporarily move the `prompt-submitted` emit inside the release `try` after `lease.release()` in `src/harness/input.ts`, rerun the diff check, and confirm the strengthened case fails while the neighboring prompt-submitted cases still pass; then revert the temporary move and rerun the diff check to green. The shipped diff contains no production change.
3. Reading check: the final diff touches only this test file, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any production diff is a failure.
