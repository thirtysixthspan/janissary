<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The test-quality review never records a conditional in a test, but the testing spec leaves the conditionals the linter can't see to review, so nobody checks them.

Severity: 4/10, Risk: 3/10

The "Test lint" section of `product/specs/testing.md` says the linter reports only an `if` written directly in the test callback. It says one nested in a loop, a `try`, or another callback is not reported, "and neither is a ternary or a `switch`, so branching in those forms is left to review". `product/plans/complete/vitest-test-lint-layer.md` keeps that limit on purpose, and `src/eslint-test-lint.test.ts` pins the unreported forms. In `ai/tasks/analysis/test-quality.md`, item 8 under "Forbidden" lists "conditionals in a test", without a qualifier, among checks that "are never findings, whether or not the project has a lint rule for them", and Step 6 drops any candidate on that list. The general review in `ai/tasks/feature/review-pull-request.md` has no test-quality dimension, so this task is the only review that would look. The "Test-quality review" section of `product/specs/pull-request-review.md` says lint rules own "the checks that need no judgment", which doesn't describe a form the linter deliberately leaves to a reader. Requirement 6 of `product/plans/complete/test-standards-and-quality-review.md` excludes "conditionals in tests" as a check the lint plan "enforces", and the lint plan doesn't enforce these forms. The preset's own rule on conditional assertions narrows the gap for an assertion placed inside a branch, but not for a branch that picks the input or the expected value. `ai/guidelines/testing-practices.md` rules out automated tests of files under `ai/`, so only reading catches this.

A test whose ternary or `switch` picks its expected value can follow the code's own branches and agree with a wrong result. The linter passes it, and the reviewer who notices the branch is told to drop it. Two specs then give opposite answers about who is responsible, and each reader can assume the other check covers it.


* The pull request description says the test-quality task can't be run before the merge, but its own account of the installed copy describes a setup where it can.

Severity: 3/10, Risk: 3/10

The last paragraph of "How to verify" in the description says the task "has not been run end to end" because "It reads its guideline from `master` or the installed Janissary, and neither has the file until this merges." The "Three decisions shape it" paragraph says that when Janissary runs from a source checkout with the pull request's branch checked out, "the installed copy is the branch's own". In that setup the installed Janissary does have `ai/guidelines/test-standards.md` and `ai/tasks/analysis/test-quality.md`. `master` has neither, so the preamble of `ai/tasks/analysis/test-quality.md` sends the run to the installation's copies and the run can go ahead. The "Test-quality review" section of `product/specs/pull-request-review.md` describes the same case: "the installed copies are the pull request's own, including any used because the primary branch has none". `janissaryRoot` in `src/janissary-root.ts` returns the directory above the running code, which confirms it. Verification step 4 of `product/plans/complete/test-standards-and-quality-review.md` asks for exactly this run, on an open pull request that changes tests, and the plan doesn't defer it. No automated test can stand in for it, because `ai/guidelines/testing-practices.md` rules out tests of files under `ai/`.

A reader accepts the missing run as unavoidable and merges a task that has push access to pull request branches without anyone having seen it finish. A step that doesn't work in practice would then first show up on someone else's pull request.


* The pull request description lists nine checks the test-quality review leaves to the linter, and leaves out the wider exclusion the task now applies.

Severity: 2/10, Risk: 2/10

The paragraph of the description that starts "The linter keeps what it already decides" names real sleeps, `Math.random`, remote network calls, snapshots, tests with no assertion, focused or disabled tests, title form, conditionals in tests, and a bare `toHaveBeenCalled()`, and says "the task may not record one". Step 7 under "How to verify" expects item 8 under "Forbidden" in `ai/tasks/analysis/test-quality.md` to list the same nine. That item now goes further. It also excludes anything else the recommended preset of `@vitest/eslint-plugin` reports, such as a promise assertion that is never awaited, and anything checked by a rule the project's own lint configuration turns on for test files. Step 1 of the task reads that configuration from `master` for this purpose, and the "Test-quality review" section of `product/specs/pull-request-review.md` states both exclusions. `product/plans/complete/test-quality-linter-owned-checks.md` added them to the task and the spec, and its steps don't include the description. The nine checks the description names are accurate, but neither the paragraph nor the step mentions the rest.

A reviewer who approves from the description doesn't learn that the project's lint configuration decides what this review may record. Someone following step 7 can't tell whether the extra text in item 8 is intended, and a later edit that drops it would still pass the step.
