# Let the test-quality review judge branching the linter leaves to review

**Complexity: 2/10** — 7 requirements, ~2 changed lines in 1 agent file, no test scenarios (p=3.58)

## Goal

Resolve the pull request #2690 finding "The test-quality review never records a conditional in a test, but the testing spec leaves the conditionals the linter can't see to review, so nobody checks them." The linter reports only an `if` written directly in the test callback, while the review excludes every conditional. A ternary or a `switch` that picks the expected value can follow the code's own branches and agree with a wrong result, and today neither check catches it. The fix narrows the excluded conditional to the form the linter reports, and says once that every exclusion stops at what its check reports.

## Requirements

1. An `if` statement written directly in the test callback is never a finding, whether or not the project has a lint rule for it (caller's decision: "the lint plan enforces only a conditional written directly in the test callback. Narrow the excluded conditional to that form").
2. Branching that no excluded check reports can be judged: a ternary, a `switch`, or an `if` nested in a loop, a `try`, or another callback, when it picks an input or an expected value (caller's decision: "Branching the linter leaves to review stays judgeable").
3. Such a branch is a finding only when it makes the test miss one of the existing fourteen standards, and never in itself (caller's decision: "add no new standard").
4. Neither the clause about the preset nor the one about the project's lint configuration excludes a form that its rules don't report (caller's decision: "don't take the unreported forms back out").
5. The same limit applies to every excluded check, so a form that another check is documented not to report is handled the same way (caller's decision: "so this class of gap is closed once").
6. The other excluded checks keep their wording, and an assertion placed inside a branch stays excluded, because the preset reports it.
7. The review spec states the same rule as the task.

## Design decisions

- One general limit at the end of item 8 under "Forbidden" covers all three exclusions: the list, the preset, and the project's configuration. It comes last so that no later clause can widen the exclusion again.
- The limit is about forms, not rules. `vitest/no-conditional-in-test` is turned on in this project, so "checked by a rule that the project's own lint configuration turns on" could otherwise be read as covering every conditional.
- The examples are branches that pick an input or an expected value, because the preset's `no-conditional-expect` already reports an assertion inside any of the same branches (Assumption 2).
- No other list entry needs rewording. `product/specs/testing.md` documents limits for two more excluded checks: a title built by interpolation or joining, and a request whose URL isn't a literal. No standard covers a title's wording or a network call, so neither is ever a finding in itself, and the general limit covers both (Assumption 3).
- Requirement 6 of `product/plans/complete/test-standards-and-quality-review.md` excludes what the lint plan enforces, so the narrower wording follows it. For this one check, it replaces the decision in `product/plans/complete/test-quality-linter-owned-checks.md` to keep the nine checks word for word.

## Preserved behavior

None found

## Assumptions

1. The unreported forms are a documented and tested limit: `product/specs/testing.md:48` "so branching in those forms is left to review" and `src/eslint-test-lint.test.ts:192` "a documented limit of the conditional check".
2. The preset reports an assertion inside a nested `if`, a ternary, or a `switch` as `vitest/no-conditional-expect`, and nothing reports those branches when they only pick a value. Linting a sample of each form with the repository's configuration confirmed both.
3. The other documented limits are `product/specs/testing.md:46` "is not checked for either" and `product/specs/testing.md:52` "A URL that isn't a literal is not checked."
4. Step 6 drops a candidate by pointing at item 8, so it needs no edit: `ai/tasks/analysis/test-quality.md:126` "It is one of the linter's checks in Forbidden 8."

## Existing functionality

1. The list to narrow: `ai/tasks/analysis/test-quality.md:38` "conditionals in a test".
2. The spec sentences to align: `product/specs/pull-request-review.md:9` "Lint rules own the checks that need no judgment".

## Implementation steps

1. **Task.** In item 8 under "Forbidden" in `ai/tasks/analysis/test-quality.md`, narrow the conditional for requirement 1 and end the item with the general limit for requirements 2 to 6. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, state the same limit after the sentences on the excluded checks, for requirement 7. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, and the pull request description they concern.
- `product/specs/testing.md`, `product/plans/complete/vitest-test-lint-layer.md`, and the test lint, which already agree with each other.
- `ai/guidelines/test-standards.md`, which gains no standard.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read item 8 for a test whose ternary picks its expected value by the same condition as the code. It must be a finding under *Expected value from the requirement*. The same ternary in a test that meets every standard must not be one.
3. Read item 8 for an `if` written directly in the test callback, and for an assertion inside a `switch`. Both must be dropped.
4. Compare each limit in the "Test lint" section of `product/specs/testing.md` with item 8. A limit that item 8 contradicts means the edit is incomplete.
5. Read the spec beside item 8 and confirm the two agree.
