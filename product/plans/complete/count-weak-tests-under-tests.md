# Count weak-test findings under tests

**Complexity: 2/10** — ~6 added lines, 3 edited agent files, 4 requirements (p=3.73)

## Goal

"change the merge rule so weak-test findings count under tests". In a trial review, the plan-fidelity and test-quality reviewers both found two tests that check too little. The review merged each pair under plan and reported `tests 0`, which the task defines as tests that were judged with nothing wrong.

## Requirements

1. A finding that a test exists but checks too little counts under tests, whichever reviewer returned it, even when the plan names the test.
2. The test-quality reviewer returns such a finding even when the plan names the test.
3. When the test-quality dimension is unfinished, the finding counts under plan.
4. A missing test that the plan names, and a test that pins behavior the plan forbids, still count under plan.

## Design decisions

- **The ownership rules change with the merge rule.** `test-quality.md` left a weak test to plan fidelity when the plan named it. A reviewer that followed this would return nothing, and the report would still read `tests 0`.
- **The plan-fidelity reviewer still returns a named test that doesn't test what the plan says.** The test is a promise that reviewer must account for. The review already merges findings that share location and cause.
- **An unfinished dimension keeps `not reviewed` as its count.** The finding goes to plan then, so that it's still counted (requirement 3).

## Preserved behavior

None found

## Assumptions

None

## Existing functionality

1. The merge rule: `ai/tasks/feature/review-pull-request.md`, "Check the findings".
2. The ownership rules: "What the other tasks own" in `ai/tasks/analysis/test-quality.md` and `ai/tasks/analysis/plan-fidelity.md`.

## Implementation steps

1. Add the counting rule to `review-pull-request.md`, and update the ownership rules in `test-quality.md` and `plan-fidelity.md`. Update `product/specs/pull-request-review.md` to match. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- Entries that earlier reviews already recorded or counted.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Apply the new rules on paper to the trial review of #2708. Its two weak-test findings must count under tests, giving `plan 3` and `tests 2`.
