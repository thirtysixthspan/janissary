# Pin the saved-baseline discard at parked and plain busy interruptions

**Complexity: 1/10** — test-only pin: 0 production lines, 0 production files, 3 requirements, 2 scenarios (p=2.96)

## Goal

Close the test gap named in the pull-request backlog entry: the saved pre-turn baseline discard in `BusyTracker.observe` is pinned end to end for a gate capture inside a keep-alive turn, but not for a parked capture or a plain busy capture interrupting a quiet turn. With an established delegating ready baseline, either interruption followed by a quiet busy stretch and a quiet ready commit must leave `recheck(false, false)` silent; retaining the baseline would restore it and make `recheck` emit `{ busy: false, unread: true }` from stale state. This is a test-only repair; no production behavior changes.

## Requirements

1. Parked interruption: with an established delegating ready baseline, a quiet busy capture, a parked capture inside the keep-alive turn, then a quiet busy capture and two quiet ready captures, leave `recheck(false, false)` silent.
2. Plain busy interruption: with the same established delegating ready baseline, a quiet busy capture, a plain busy capture with no keep-alive turn, then a quiet busy capture and two quiet ready captures, leave `recheck(false, false)` silent.
3. No production behavior changes: the immediate parked and plain busy decisions, the following quiet busy and quiet ready decisions, and every existing keep-alive restoration stay exactly as they are.

## Design decisions

- Add the two cases beside the gate discard case in the existing `BusyTracker` tests in `src/harness/busy-status.test.ts`, mirroring its setup and assertions, rather than a new test file, so each discard branch is pinned in the file that already pins the gate branch.
- Establish the baseline through two delegating ready observations, as the gate case does, so the saved baseline holds `readyRecapExempt` false with a reported unread of false; a retained baseline would then make `recheck(false, false)` emit unread, which is what makes each new case reject a wrong implementation that stops discarding at its interruption.
- Assert the interruption's immediate decision and the following quiet busy and quiet ready decisions exactly, so each case checks the whole interrupting sequence the backlog names and not only the final silent recheck.

## Preserved behavior

1. A gate inside a keep-alive turn still discards the restored baseline, so a later quiet commit followed by `recheck(false, false)` stays silent. Pinned by "discards the restored baseline at a gate inside a keep-alive turn" in `src/harness/busy-status.test.ts`, which must keep passing.
2. An uninterrupted quiet turn still restores a delegating ready baseline, so `recheck(false, false)` reports the pending unread once. Pinned by "restores a delegating ready baseline after a quiet turn so recheck reports the pending unread once" in `src/harness/busy-status.test.ts`, which must keep passing.
3. The committing capture clearing the keep-alive flag still commits as a real ready decision with no restoration. Pinned by "commits as a real ready decision with no restoration when the committing capture clears the flag" in `src/harness/busy-status.test.ts`, which must keep passing.

## Assumptions

1. `BusyTracker.observe` discards the saved baseline at a parked capture, a permission gate, or a capture outside a keep-alive turn: `src/harness/busy-status.ts:72` `if (parked || permissionGate || !keepAliveTurn) this.keepAliveBaseline = undefined;`.
2. The baseline is saved only on a keep-alive capture that is neither parked nor a gate and only while none is held: `src/harness/busy-status.ts:73` `else if (this.keepAliveBaseline === undefined) {`.
3. A quiet commit restores the saved ready exemption and reported unread, then clears the baseline, which is what a retained pre-interruption baseline would resurrect: `src/harness/busy-status.ts:107` `if (quietCommit && this.keepAliveBaseline !== undefined) {` and `src/harness/busy-status.ts:113` `this.keepAliveBaseline = undefined;`.
4. `recheck` emits the ready decision only while the restored exemption is false, so a retained false exemption is the observable failure: `src/harness/busy-status.ts:145` `return { busy: false, unread: !delegating && this.readyRecapExempt === false };`.

## Existing functionality

1. The gate discard case to mirror, with the delegating baseline, the interrupting capture, the quiet busy stretch, the quiet commit, and the silent recheck: `src/harness/busy-status.test.ts:547` `it('discards the restored baseline at a gate inside a keep-alive turn', () => {`.
2. The delegating ready helper that establishes the baseline in both new cases: `src/harness/busy-status.test.ts:207` `function observeReady(tracker: BusyTracker, delegating = false, text = CLAUDE_PROMPT_BOX) {`.
3. The parked immediate decision to assert unchanged inside a keep-alive turn: `src/harness/busy-status.test.ts:452` `expect(afterQuietBusy().observe(capture('waiting'), 'claude', { stuck: true, parked: true, keepAliveTurn: true }))`.
4. The busy tracker and its discard clause under test: `src/harness/busy-status.ts:36` `export class BusyTracker {`.

## Implementation steps

1. In `src/harness/busy-status.test.ts`, after the gate discard case, add the parked case: establish the delegating baseline with two `observeReady(tracker, true)` calls, take a quiet busy capture, assert the parked capture inside the keep-alive turn decides `{ busy: false, unread: false }`, then a quiet busy capture, two quiet ready captures ending in `{ busy: false, unread: false }`, and a silent `recheck(false, false)`. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).
2. Add the plain busy case beside it: the same delegating baseline and quiet busy capture, assert the plain busy capture decides `{ busy: true, unread: false }` with no marker, then a quiet busy capture, two quiet ready captures ending in `{ busy: false, unread: false }`, and a silent `recheck(false, false)`. Run `$janissary/scripts/run.mjs check-diff`.
3. Confirm fault detection with two temporary wrong implementations in turn: drop `parked ||` from the discard clause and watch only the parked case fail, restore the line, then discard only at a parked capture or gate while saving only on a keep-alive capture, so a plain busy capture retains the saved baseline, and watch only the plain busy case fail. Restore `src/harness/busy-status.ts` byte-for-byte and re-run `$janissary/scripts/run.mjs check-diff` green. No production lines are kept from the mutation checks.
4. Confirm no production file, spec, or help page changes: `product/specs/harness.md` already states that a keep-alive turn plainly finishing raises no badge and that a parked tab never badges, and this repair changes no behavior those pages describe.

## Tests

- `src/harness/busy-status.test.ts`, new parked case (requirement 1): the silent recheck after the parked interruption rejects an implementation that retains the baseline at a parked capture, which would restore the false exemption and emit `{ busy: false, unread: true }`.
- `src/harness/busy-status.test.ts`, new plain busy case (requirement 2): the silent recheck after the plain busy interruption rejects an implementation that retains the baseline at a capture outside a keep-alive turn, by the same emission.
- Mutation checks (requirements 1 and 2): removing `parked ||` fails the parked case, and discarding only at a parked capture or gate while saving only on a keep-alive capture fails the plain busy case; restored, both pass, and the gate and restoration cases keep passing (requirement 3).

## Out of scope

- Any production change to `src/harness/busy-status.ts`; the current discard clause already covers both interruptions.
- Spec, help, and user/developer documentation edits; no user-visible behavior changes.
- Backlog entries other than the resolved saved-baseline entry, which is removed when this plan completes.

## Verification

1. Run `npm --silent run check:diff -- --quiet`; the changed test file's lint, typecheck, and tests must pass.
2. Read the new cases in `src/harness/busy-status.test.ts` and confirm each names its interruption, establishes the delegating baseline first, and ends with the silent `recheck(false, false)`.
3. Run the mutation checks from step 3 of the implementation steps: each wrong implementation fails only its case, the restored source passes `npm --silent run check:diff -- --quiet` again.
