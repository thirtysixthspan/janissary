# Pin the ready latch for gate and usage-limit facts

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 2 requirements, 2 scenarios (p=2.76)

## Goal

Pin the gate and usage-limit disjuncts of the keep-alive ready latch (`src/harness/keep-alive.ts`) with isolated test cases, so dropping either disjunct from the latch assignment fails a case instead of passing every case today. The recorded entry states: "The ready latch is pinned only for parked facts, never isolatedly for gate or usage-limit facts." This is a test-only repair; the production latch already sets on any of the three facts, and a bare Enter submitted after a gate or usage-limit screen clears would go uncounted only if a future edit dropped a disjunct — the turn would then not start the countdown until a later typed submission happened to count.

## Requirements

1. A gate fact fed while busy and uncounted, followed by cleared facts and a bare Enter, latches readiness so the Enter counts as a submission, and the following not-busy feed activates the countdown from `waiting`.
2. A usage-limit fact fed while busy and uncounted, followed by cleared facts and a bare Enter, latches readiness so the Enter counts as a submission, and the following not-busy feed activates the countdown from `waiting`.

## Design decisions

- Make a test-only change in `src/harness/keep-alive.test.ts`: production code already sets the latch on `facts.gate || facts.parked || facts.usageLimit` in `onCapture`, so no production edit is needed unless a new case exposes a defect, in which case this plan is updated before any production change.
- Add two cases inside the existing `createKeepAlive` describe block, immediately after the parked case, mirroring its shape exactly with `GATE` and `USAGE` in place of `PARKED`, rather than a new test file or a loop over both facts, so each fact's failure is reported under its own title and a dropped disjunct fails exactly one case.
- For each fact, feed the fact first while the module is still at its initial committed-busy value with no counted submission (so the gate/usage-limit countdown start in `onCapture` cannot fire), assert `waiting`, clear the facts with `NO_FACTS`, send a bare Enter, assert still `waiting`, then feed not-busy and assert `active`. Clearing before the Enter is required for the gate, whose keys the draft rule ignores entirely, and is applied to the usage-limit case too so both cases also pin that the latch is never cleared when the facts clear; no not-busy feed occurs before the Enter in either case, so the Enter can count only through the fact-fed latch.
- Change no spec or help page: the fix changes no user-visible behavior, command, flag, or key binding, and only pins behavior the completed subplan `product/plans/complete/harness-keep-alive-4-keep-alive-module.md` already specifies for the latch; the keep-alive spec text lands with the later wiring subplans, as the neighboring test-only repairs on this branch record.

## Preserved behavior

1. A parked fact alone does not start the countdown, and sets the ready latch for a bare Enter, whose counted submission the following not-busy feed activates. Pinned by `src/harness/keep-alive.test.ts` "does not start on a parked fact alone, and a parked fact sets the ready latch for a bare Enter", which must keep passing.
2. A bare Enter before any latch does not count, while typed text plus Enter before it does. Pinned by `src/harness/keep-alive.test.ts` "does not count a bare Enter before the ready latch, but counts typed text plus Enter before it", which must keep passing.
3. A bare Enter after a not-busy feed sets the latch counts and the following turn end activates. Pinned by `src/harness/keep-alive.test.ts` "counts a bare Enter after the ready latch is set by a not-busy feed", which must keep passing.
4. A gate or usage-limit fact after a counted submission while not busy starts the countdown from `waiting`. Pinned by `src/harness/keep-alive.test.ts` "starts the countdown from waiting on a gate or usage-limit fact after a counted submission while not busy", which must keep passing (it feeds not-busy before its bare Enter, so it cannot pin the latch today).
5. A gate first seen while busy, or with no counted submission, does not start the countdown. Pinned by `src/harness/keep-alive.test.ts` "does not start on a gate first seen while busy; the following real turn end starts it instead" and "does not start on a gate with no counted submission", which must keep passing.

## Assumptions

1. The latch is set by any of the three facts in `onCapture`: `src/harness/keep-alive.ts:258` `if (facts.gate || facts.parked || facts.usageLimit) ready = true;`.
2. The latch starts unset and is never cleared: `src/harness/keep-alive.ts:74` `let ready = false;` and the comment at `src/harness/keep-alive.ts:70` "The ready latch: set by a not-busy feed or by a gate, parked, or usage-limit capture fact, and never cleared."
3. Any not-busy feed also sets the latch, which is the confound the new cases must avoid before their Enter: `src/harness/keep-alive.ts:274` `if (!busy) ready = true;`.
4. A bare Enter counts only with content before it or under the latch: `src/harness/keep-alive.ts:225` `if (advance.enterOccurred && (advance.contentBeforeEnter || ready)) recordCountedSubmission();`.
5. Keys at a permission gate report no Enter, so a gate case must clear the gate fact before its bare Enter: `src/harness/keep-alive.ts:223` `const advance = advanceKeepAliveDraft(draft, event.data, facts.gate);` and `src/harness/keep-alive-keys.ts:96` `if (atPermissionPrompt) {`.
6. The committed busy value starts busy, so a fact fed at construction cannot start the countdown and the first not-busy feed is a busy-to-ready edge that ends the startup stretch: `src/harness/keep-alive.ts:67` `let committedBusy = true;`.
7. The gate/usage-limit countdown start in `onCapture` needs a counted submission and a not-busy committed state, neither of which holds before the new cases' Enter: `src/harness/keep-alive.ts:259` `if (currentState === 'waiting' && (facts.gate || facts.usageLimit)`.
8. The completed keep-alive module subplan specifies this latch for all three facts: `product/plans/complete/harness-keep-alive-4-keep-alive-module.md:30` "is set permanently the first time a not-busy committed state is fed or a `gate`, `parked`, or `usageLimit` fact is fed true".
9. No existing case isolates the gate or usage-limit disjunct: the parked case at `src/harness/keep-alive.test.ts:369` feeds no not-busy before its Enter, while the gate/usage-limit case at `src/harness/keep-alive.test.ts:405` feeds `onCommittedBusy(false)` at line 408 before its bare Enter at line 409, setting the latch itself.

## Existing functionality

1. `createKeepAlive` in `src/harness/keep-alive.ts:53` is the module under test; the new cases drive it through the existing `make()` helper at `src/harness/keep-alive.test.ts:237` and `emitHuman()` at `src/harness/keep-alive.test.ts:271`, reusing the `NO_FACTS`, `GATE`, `USAGE`, and `PARKED` constants at `src/harness/keep-alive.test.ts:10`.
2. The parked case shape at `src/harness/keep-alive.test.ts:369` "does not start on a parked fact alone, and a parked fact sets the ready latch for a bare Enter" is the neighbor the new gate and usage-limit cases mirror, with the gate case additionally clearing its fact before the Enter (assumption 5).

## Implementation steps

1. In `src/harness/keep-alive.test.ts`, after the parked case, add a case that feeds `GATE` while busy and uncounted, asserts `waiting`, clears the facts, sends a bare Enter, asserts still `waiting`, then feeds not-busy and asserts `active` (requirement 1). Run `npm --silent run check:diff -- --quiet`.
2. Add the mirrored case feeding `USAGE` instead of `GATE` (requirement 2). Run `npm --silent run check:diff -- --quiet`.
3. Confirm no production file, spec, or help page changes: if any new case fails against the current module, update this plan before changing production code, per the design decisions.

## Tests

- `src/harness/keep-alive.test.ts` (new cases in the `createKeepAlive` describe block): requirement 1 is covered by a gate fact, cleared facts, and a bare Enter before any not-busy feed, asserting the states stay `['waiting']` until the not-busy feed makes them `['waiting', 'active']`; requirement 2 by the same sequence with a usage-limit fact.
- Each new case rejects a wrong implementation the current file passes: dropping `facts.gate` from the latch assignment fails only the gate case, because the existing gate cases either feed not-busy first (setting the latch themselves) or never send a bare Enter after a lone gate fact, and the parked and usage-limit cases keep their own disjuncts; dropping `facts.usageLimit` fails only the usage-limit case symmetrically. Clearing the latch when facts clear fails both, because both clear their fact before the Enter.

## Out of scope

- Any production change in `src/harness/keep-alive.ts`: the latch already covers gate, parked, and usage-limit facts per requirements 1 and 2, and this plan only pins that behavior.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than "The ready latch is pinned only for parked facts, never isolatedly for gate or usage-limit facts.", which is removed when this plan completes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; the changed test file's lint, typecheck, and tests must pass.
2. Fault-detection check: temporarily drop `facts.gate` from the latch assignment in `src/harness/keep-alive.ts`, rerun the diff check, and confirm only the new gate case fails while the parked case, the usage-limit case, and every existing gate case still pass; revert, then drop `facts.usageLimit` the same way and confirm only the new usage-limit case fails; revert and rerun to green. The shipped diff contains no production change.
3. Reading check: the final diff touches only `src/harness/keep-alive.test.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any production diff is a failure.
