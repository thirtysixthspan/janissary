<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The pull request description lists nine checks the test-quality review leaves to the linter, and leaves out the wider exclusion the task now applies.

Severity: 2/10, Risk: 2/10

The paragraph of the description that starts "The linter keeps what it already decides" names real sleeps, `Math.random`, remote network calls, snapshots, tests with no assertion, focused or disabled tests, title form, conditionals in tests, and a bare `toHaveBeenCalled()`, and says "the task may not record one". Step 7 under "How to verify" expects item 8 under "Forbidden" in `ai/tasks/analysis/test-quality.md` to list the same nine. That item now goes further. It also excludes anything else the recommended preset of `@vitest/eslint-plugin` reports, such as a promise assertion that is never awaited, and anything checked by a rule the project's own lint configuration turns on for test files. Step 1 of the task reads that configuration from `master` for this purpose, and the "Test-quality review" section of `product/specs/pull-request-review.md` states both exclusions. `product/plans/complete/test-quality-linter-owned-checks.md` added them to the task and the spec, and its steps don't include the description. The nine checks the description names are accurate, but neither the paragraph nor the step mentions the rest.

A reviewer who approves from the description doesn't learn that the project's lint configuration decides what this review may record. Someone following step 7 can't tell whether the extra text in item 8 is intended, and a later edit that drops it would still pass the step.
