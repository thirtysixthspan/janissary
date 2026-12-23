# Build the test-quality case list after the requirements, with one rule for parameterized rows

**Complexity: 2/10** — 8 requirements, ~12 added lines in 1 agent file, no test scenarios (p=3.98)

## Goal

Resolve the pull request #2690 finding "In aggregate scope, the test-quality task keeps only the rows a pull request adds or changes from a parameterized test, so a change to the test's shared body can go unjudged." Step 5 of the task replaces each parameterized block with the rows the diff adds or changes, so a pull request that edits only the callback every row shares leaves nothing to judge. The finding comes from a mechanism that builds the case list twice: Step 3 estimates it from a title search and line ranges, and Step 5 corrects it. The fix replaces that mechanism. The list is built once, from the test diffs, under one rule about rows that holds in every scope.

## Requirements

1. An added or changed row of a parameterized block is a case in scope, and a change to the block's shared callback or title changes every row's case (caller's decision: "an added or changed row is a case, and a change to the block's shared callback or title changes every row's case").
2. That rule is stated once and applies in every scope (caller's decision: "One rule, stated once for every scope").
3. In `aggregate` scope, Step 3 lists only the test files the diff adds, modifies, or renames, from `--name-status`, and opens none of them (caller's decision: "lists only the test files the diff adds or modifies, from --name-status, and opens none of them").
4. In `aggregate` scope, Step 4 picks the specs from those paths, the code they sit beside, the plan, and the description, with no test or implementation contents opened (caller's decision).
5. In `aggregate` scope, Step 5 reads each test file's diff, builds the list there, applies the out-of-scope rules, and only then judges (caller's decision).
6. A diff with no test files ends the run in Step 3, and an empty case list ends it where the list is built. Both report "no tests to judge" (caller's decision; requirement 23 of `product/plans/complete/test-standards-and-quality-review.md`).
7. `commit` and `range` scopes keep reading the test diffs in Step 3, and no plan, spec, or description (caller's decision; requirement 15 of the same plan).
8. A moved test whose body is unchanged is still not judged, and one whose body changed still is.

## Design decisions

- **The list is built after the requirements.** Implementation step 2 of `product/plans/complete/test-standards-and-quality-review.md` names the other order, "list the test cases in scope, read the requirements". Its requirement 14 is what binds: in `aggregate` scope the task "reads the requirements first (plan, specs, and description), then the tests". An exact list needs the test diffs, and reading them shows the expected values. So the list can be exact or it can come before the requirements, but not both. The title search tried to get both and failed on parameterized tests. Listing files first keeps requirement 14 without a search.
- This replaces the first two design decisions and requirement 1 of `product/plans/complete/test-quality-requirements-first.md`, which had Step 3 list titles from `git grep` and line ranges. Its promise that no assertion is read before the requirements still holds, and more simply, because no test file is opened at all.
- The rules for building the list stay in Step 3, where `commit` and `range` scopes use them. Step 5 applies them in `aggregate` scope and repeats none of them.
- The scope rules leave out a renamed test whose body is unchanged. A parameterized block with a new title would fall under both that rule and requirement 1, so the out-of-scope rule names it as the one it doesn't cover.
- Step 4 can no longer pick specs by test title, so it reads every spec that may cover the behavior rather than only those a title names.
- The step headings, the numbering, and the report's shape stay as they are. The closing note of Step 10 is tied to finding no test files in Step 3, the only case where Step 4 never runs.

## Preserved behavior

None found

## Assumptions

1. A file's status and path come from `--name-status` with none of its contents: `ai/tasks/analysis/test-quality.md:81` "Run that diff with `--name-status`."
2. For a renamed file, `git diff` needs both paths, or every line counts as added: `product/plans/complete/test-quality-requirements-first.md:34` "For a renamed file it needs both paths".
3. Tests sit beside the code they cover, so a test's path points to its behavior: `ai/guidelines/testing-practices.md:14` "Colocate tests with the source."
4. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The rule that loses the rows: `ai/tasks/analysis/test-quality.md:119` "replace each parameterized block with the rows the diff adds or changes".
2. The search and line-range commands to remove: `ai/tasks/analysis/test-quality.md:88` "git grep -noE" and `:89` "git diff -U0".
3. The out-of-scope rules Step 5 applies: `ai/tasks/analysis/test-quality.md:93` "These are not in scope:".
4. The spec sentence to match: `product/specs/pull-request-review.md:11` "it only lists the tests by file and title".

## Implementation steps

1. **Task.** In `ai/tasks/analysis/test-quality.md`, have Step 3 pick out the test files, end the run when there are none, and state the list rules once for every scope, with the row rule among them. Remove both commands and the text around them. Have Step 4 pick specs without a case list, and have Step 5 build the list first in `aggregate` scope. Match the closing note of Step 10. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, describe the new order and the row rule. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other two entries in `product/backlog/pull-request.md`. They describe the same mechanism, and later runs verify and remove them.
- The pull request description, which already states the order this fix keeps.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read Steps 3 to 5 for an `aggregate` run on a diff that edits only the shared callback of "refuses %s with %s" in `src/file-write/target.test.ts`. All five rows must be listed as changed in Step 5 and judged. An empty list means the edit is incomplete.
3. Read them for a diff that changes one row of that block. Only that row must be listed.
4. Read them for a diff with no test files, and for one that only moves a test with its body unchanged. The first must end in Step 3 and the second in Step 5, both with "no tests to judge".
5. Read them for a `commit` run. It must read the test diffs in Step 3, no requirements, and the code last.
6. Confirm that no instruction opens a test file or its diff before Step 5 in `aggregate` scope, and that Steps 3 to 5 are shorter than before.
