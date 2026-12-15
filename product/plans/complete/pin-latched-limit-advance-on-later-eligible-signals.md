# Pin what a later eligible signal does after a usage limit latches

**Complexity: 2/10** — no production lines expected across 0 production files, 7 requirements, 6 scenarios (p=3.76)

## Goal

Pin, in colocated classifier and walker tests, what a later eligible signal does after a usage limit has latched for a role-walk attempt: a sign-in or startup-refusal signal arriving after the latch advances the attempt, and the advanced (or exhausted) attempt records the later signal's error rather than the latched limit's error. Today every other latched outcome is pinned while this branch and its error precedence have no test, so later delegated wiring built on the walker could silently change the ledger outcome for a sign-in or startup refusal that follows a latched limit and no test would fail. This resolves the selected pull-request backlog entry on PR #2550, "Pin what a later eligible signal does after a usage limit latches, in classifier and walker tests."

## Requirements

1. With a usage limit latched and no commit, the classifier dispositions a `sign-in` signal as `advance`. (Source: the selected entry's Proposal, "add latched-limit cases asserting sign-in and startup-refusal classify as advance alongside the existing exit and failure cases".)
2. With a usage limit latched and no commit, the classifier dispositions a `startup-refusal` signal as `advance`, separately from Requirement 1.
3. In the walker, latching a usage limit and then reporting a `sign-in` signal advances: the report outcome is `advance`, the latched attempt is recorded `advanced` with the later sign-in signal's error rather than the latched limit error, and the next entry is appended `running`.
4. In the walker, latching a usage limit and then reporting a `startup-refusal` signal advances: the report outcome is `advance`, the latched attempt is recorded `advanced` with the later startup-refusal signal's error rather than the latched limit error, and the next entry is appended `running`.
5. In the walker, when the latched attempt is the last entry, a later `sign-in` or `startup-refusal` signal exhausts the walk: the report outcome is `exhausted` and the last attempt is recorded `failed` with the later signal's error rather than the latched limit error, with no further attempt appended.
6. The harness spec states the latched-limit error precedence this pins: a later sign-in or startup-refusal signal after a latched limit records its own error on the advanced or exhausted attempt, while an exit or failure ending through the same latch records the latched limit's error.
7. No production code changes unless a new test exposes the walker disagreeing with the classifier branch it consumes; in that case align the walker's error choice to that branch and name the change in the commit body.

## Design decisions

- Add the classifier cases beside the existing latched exit and failure case, using the existing `latchedLimit` state, so the new advance branch is pinned in the same matrix the other latched outcomes already occupy.
- Mirror the existing latched-exit walker test's shape for the sign-in and startup-refusal walker cases — latch with a limit error, then report the later signal with a distinct error — so the recorded error proves which signal's error won.
- Cover exhaustion separately on the last entry, because the walker's last-entry path records `failed` and reports `exhausted` instead of appending a running attempt, and that path chooses the error through the same precedence.
- Keep the existing latched-exit and latched-failure walker cases untouched, since they pin the opposite error precedence for endings and must keep passing unchanged.
- Change no production code on the expected path: the classifier's latched branch already advances both eligible kinds, and the walker's error choice already prefers the later signal's error for non-ending advance signals; only a test failure showing disagreement triggers the conditional alignment in Requirement 7.

## Preserved behavior

1. An exit or failure ending after a latched limit still advances with the latched limit's error recorded on the advanced attempt. The regression that must never occur is the new later-signal cases flipping ending precedence to the later signal's error. Representative existing tests: `advances an exit or failure ending when a limit was latched first` in `src/harness/delegation/role-walk-classify.test.ts`, `latches a limit then advances on exit with the latched error recorded` in `src/harness/delegation/role-walk.test.ts`, and `ignores a commit signal while a limit is latched, then advances through the latch` in `src/harness/delegation/role-walk.test.ts`.
2. Fresh eligible signals still advance, commit signals still commit, and signals after a commit still settle. The regression that must never occur is the latched-limit additions changing any unlatched or committed disposition. Representative existing tests: `advances on sign-in, usage-limit before any commit, and startup-refusal`, `commits on progress, clarification, and working`, and `settles every eligible signal and every ending after a commit` in `src/harness/delegation/role-walk-classify.test.ts`.

## Assumptions

1. The classifier's latched branch already advances a later sign-in or startup-refusal signal. Anchored at `src/harness/delegation/role-walk-classify.ts:37` — `if (signal.kind === 'sign-in' || signal.kind === 'startup-refusal') return 'advance';`.
2. The walker's error choice already prefers the later signal's error for advance signals that are not exit or failure endings, and the latched error for exit or failure endings. Anchored at `src/harness/delegation/role-walk.ts:90` — `const error = signal.kind === 'exit' || signal.kind === 'failure'` with the latched-error branch, falling back to `signal.error ?? latched?.error` for other kinds.
3. A first `usage-limit` report latches and leaves the attempt `running` for a following ending. Anchored at `src/harness/delegation/role-walk.ts:86` — `if (signal.kind === 'usage-limit' && latched === undefined)` returning `latched`.
4. On the last entry an advancing signal exhausts instead of appending the next attempt. Anchored at `src/harness/delegation/role-walk.ts:93` — `if (position === snapshot.length - 1)` recording `failed` and returning `exhausted`.
5. The classifier test's latched-limit state is already defined for the existing latched cases. Anchored at `src/harness/delegation/role-walk-classify.test.ts:10` — `const latchedLimit: RoleAttemptSignalState = { committed: false, latchedKind: 'usage-limit' };`.

## Existing functionality

1. `classifyRoleSignal` in `src/harness/delegation/role-walk-classify.ts:27` — the pure classification over signal kind and attempt state that the walker consumes; the new cases extend its latched-limit matrix without changing it.
2. The existing latched exit and failure classifier case at `src/harness/delegation/role-walk-classify.test.ts:33` — `advances an exit or failure ending when a limit was latched first` — whose `latchedLimit` state and `classify` helper the sign-in and startup-refusal cases reuse.
3. `createRoleWalk` in `src/harness/delegation/role-walk.ts:53` and the `first` and `second` entries in `src/harness/delegation/role-walk.test.ts:4` — the walker and fixtures the new latched-limit advance and exhaustion cases drive, mirroring the existing latched-exit case.
4. The existing latched-exit walker case at `src/harness/delegation/role-walk.test.ts:55` — `latches a limit then advances on exit with the latched error recorded` — whose latch-then-report shape and distinct limit and ending errors the new cases reuse to prove error precedence.

## Implementation steps

1. In `src/harness/delegation/role-walk-classify.test.ts`, add latched-limit classifier cases asserting `sign-in` and, separately, `startup-refusal` classify as `advance` under `latchedLimit`, alongside the existing exit and failure case. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/role-walk.test.ts`, add walker cases that latch a usage limit and then report a `sign-in` signal and, separately, a `startup-refusal` signal, asserting the `advance` outcome, the later signal's error on the advanced attempt, and the next attempt appended `running`; add the exhausted outcome with the later error for each later signal when the latched attempt is the last entry. Keep the existing latched-exit and latched-failure cases untouched. Build: `$janissary/scripts/run.mjs check-diff`.
3. If any new test exposes the walker disagreeing with the classifier branch it consumes, align the walker's error choice in `src/harness/delegation/role-walk.ts` to that branch and name the change in the commit body; otherwise change no production code. Build: `$janissary/scripts/run.mjs check-diff`.
4. Extend `product/specs/harness.md`'s delegated usage-limit material with the pinned precedence from Requirement 6, in prose describing the role attempt ledger outcome only. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/role-walk-classify.test.ts`: `sign-in` under `latchedLimit` classifies as `advance` (Requirement 1); `startup-refusal` under `latchedLimit` classifies as `advance` (Requirement 2).
- `src/harness/delegation/role-walk.test.ts`: latch a usage limit, then `sign-in` advances with the sign-in error recorded and the next attempt `running` (Requirement 3); latch a usage limit, then `startup-refusal` advances with the startup-refusal error recorded and the next attempt `running` (Requirement 4); latch a usage limit on the last entry, then a `sign-in` signal exhausts with the sign-in error recorded as `failed` and no further attempt, and separately a `startup-refusal` signal exhausts with the startup-refusal error recorded as `failed` and no further attempt (Requirement 5).
- The preserved-behavior tests named above keep passing unchanged, including the latched-exit and latched-failure cases pinning the opposite error precedence.

## Out of scope

- Any production change beyond the conditional alignment in Requirement 7; on the expected path the classifier branch and the walker's error choice already agree.
- Broader role-launch documentation in the specs and help, which the feature's later subplan owns; only the latched-limit precedence pinned here is added to the harness spec.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page change, since no command, flag, or key binding changes.
- Re-deciding the pinned precedence as a design question; the tests record the precedence the classifier branch and walker already implement.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) after each change; all lint, typecheck, and related tests must pass.
- Manual check: read the new classifier and walker cases against the latched branch in `classifyRoleSignal` and the error choice in `createRoleWalk`; confirm each new walker case gives the latched limit and the later signal distinct errors, so the assertion fails visibly if the recorded error flips to the latched limit's error, and confirm the exhausted case's latched attempt is the last entry. A new case passing with the latched error recorded, or an existing latched-exit or latched-failure case changed, is the visible failure.
