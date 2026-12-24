# Pin the other-submission reset at a second send

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 1 requirement, 1 scenario (p=2.32)

## Goal

Pin the reset of `otherSubmissionSinceOwn` at a second keep-alive send in `src/harness/keep-alive.ts` with a classification assertion, so dropping that reset fails a case instead of passing every case today. The recorded entry states: "The reset of the other-submission flag at a second send is never pinned by a classification assertion." This is a test-only repair; `trySend` already resets the flag before each send, and after a first stretch made real by another submission a second send followed by its busy flip already classifies as keep-alive — but no case asserts `isKeepAliveTurn()` for that second stretch, so a future edit that dropped the reset would misclassify every keep-alive response after an intervening real submission during an earlier ping stretch.

## Requirements

1. After a first ping whose busy stretch is made real by another submission landing between its send and its busy flip, a second send whose busy flip follows with no intervening submission classifies its stretch as keep-alive (`isKeepAliveTurn()` is true), proving the flag was reset at the second send.

## Design decisions

- Make a test-only change in `src/harness/keep-alive.test.ts`: production code already resets `otherSubmissionSinceOwn` in `trySend` before the write and classifies a busy flip as keep-alive only when `awaitingSentAt` is set and that flag is clear, so no production edit is needed unless the new case exposes a defect, in which case this plan is updated before any production change.
- Add one case inside the existing `createKeepAlive` describe block, immediately after "makes the stretch real from its first capture when another submission lands between send and busy", mirroring its first-stretch sequence (`activate`, advance to the due tick, advance past the delayed Enter, `emitSubmitted()`, busy flip) and asserting its stretch is real, rather than extending that case or the "drops a sent prompt…" case, so the second-send reset is reported under its own title and a dropped reset fails exactly this case.
- Continue that sequence through the real stretch's end (busy-to-ready re-arms the countdown while `active`), advance one interval to the second send, assert a second prompt was written, advance past its delayed Enter without any intervening `emitSubmitted()`, then flip busy and assert `isKeepAliveTurn()` is true. Advancing past the Enter first is what arms the pending classification the busy flip consumes.
- Change no spec or help page: the fix changes no user-visible behavior, command, flag, or key binding, and only pins classification behavior the keep-alive module already implements; the neighboring test-only repairs on this branch record the same reasoning.

## Preserved behavior

1. A first stretch is real from its first capture when another submission lands between send and busy. Pinned by `src/harness/keep-alive.test.ts` "makes the stretch real from its first capture when another submission lands between send and busy", which must keep passing.
2. A keep-alive stretch classifies true only from its busy flip until its ready edge or a reclassifying submission, and false before and between stretches. Pinned by `src/harness/keep-alive.test.ts` "classifies stretches: false before and between, true through a keep-alive stretch, false for the next unsent stretch", which must keep passing.
3. A sent prompt dropped with no busy stretch clears its pending classification, and a late real turn restarts a paused countdown and sends a second prompt. Pinned by `src/harness/keep-alive.test.ts` "drops a sent prompt with no busy stretch, clears its pending classification, and a late real turn restarts a paused countdown", which must keep passing.

## Assumptions

1. `trySend` resets the flag before the write of every send: `src/harness/keep-alive.ts` `otherSubmissionSinceOwn = false;` inside `trySend`, under the comment "Begin a ping. `otherSubmissionSinceOwn` resets here, before the write".
2. A counted submission sets the flag: `src/harness/keep-alive.ts` `otherSubmissionSinceOwn = true;` in `recordCountedSubmission`, reached by an automated `prompt-submitted` that is not consumed as the ping's own.
3. The busy flip classifies against the flag: `src/harness/keep-alive.ts` `turnKind = awaitingSentAt !== undefined && !otherSubmissionSinceOwn ? 'keepAlive' : 'real';` in `onCommittedBusy`, and consumes `awaitingSentAt`.
4. The busy-to-ready edge of a real stretch while `active` re-arms the countdown: `src/harness/keep-alive.ts` `endTurn` sets `dueAt = Date.now() + intervalMs` when `currentState === 'active'`, so advancing one interval and the next one-second tick after that edge sends the second ping (the re-armed due time falls 50 ms past a tick, after the first ping's delayed Enter).
5. The delayed Enter finishes the send attempt and arms `awaitingSentAt` only when the ping's own `prompt-submitted` was consumed: `src/harness/keep-alive.ts` `finishAttempt` sets `awaitingSentAt = Date.now()` for a landed ping, and the neighboring tests advance 50 ms past the due tick before flipping busy.
6. No existing case asserts a second stretch's classification after another submission: the first-stretch case ends at its busy flip, and the dropped-prompt case sends a second prompt without flipping busy for it or asserting `isKeepAliveTurn()`.

## Existing functionality

1. `createKeepAlive` in `src/harness/keep-alive.ts` is the module under test; the new case drives it through the existing `make()`, `activate()`, `advance()`, `emitSubmitted()`, and `promptCalls()` helpers in `src/harness/keep-alive.test.ts`, mirroring the neighboring first-stretch case.
2. The first-stretch-making sequence at `src/harness/keep-alive.test.ts` "makes the stretch real from its first capture when another submission lands between send and busy" is the prefix the new case extends, with its `isKeepAliveTurn()` false assertion retained as the precondition that makes the second assertion meaningful.

## Implementation steps

1. In `src/harness/keep-alive.test.ts`, after the first-stretch case, add a case that activates, sends a first ping, lands another submission between send and busy, flips busy and asserts `isKeepAliveTurn()` is false, flips ready, advances `61_000` plus the delayed Enter, asserts a second prompt was written, flips busy, and asserts `isKeepAliveTurn()` is true (requirement 1). Run `npm --silent run check:diff -- --quiet` via `$janissary/scripts/run.mjs check-diff`.
2. Confirm no production file, spec, or help page changes: if the new case fails against the current module, update this plan before changing production code, per the design decisions.

## Tests

- `src/harness/keep-alive.test.ts` (new case in the `createKeepAlive` describe block): requirement 1 is covered by asserting false for the first stretch made real by another submission, then true for the second stretch after a second send with no intervening submission.
- The new case rejects a wrong implementation the current file passes: making the `trySend` reset fire only on the first send leaves the flag set by the intervening submission at the second send, so the second busy flip classifies real and the new case fails at its final assertion, while the first-stretch case and every other case still pass because none sends a second ping after an intervening submission and then asserts its classification. Removing the reset entirely also fails the new case, along with the existing classification cases that depend on the same reset at their first send after `activate()`'s counted submission.

## Out of scope

- Any production change in `src/harness/keep-alive.ts`: the reset and classification already exist per requirement 1, and this plan only pins them.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than "The reset of the other-submission flag at a second send is never pinned by a classification assertion.", which is removed when this plan completes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; the changed test file's lint, typecheck, and tests must pass.
2. Fault-detection check: temporarily make the `otherSubmissionSinceOwn = false;` reset in `trySend` fire only on the first send, rerun the diff check, and confirm only the new case fails at its final `isKeepAliveTurn()` assertion while the first-stretch case and every existing case still pass; revert and rerun to green. The shipped diff contains no production change.
3. Reading check: the final diff touches only `src/harness/keep-alive.test.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any production diff is a failure.
