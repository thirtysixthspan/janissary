# Treat a title-only change the same for every test in the test-quality review

**Complexity: 1/10** — 4 requirements, ~2 changed lines in 1 agent file, no test scenarios (p=3.25)

## Goal

Resolve the pull request #2690 finding "The test-quality task's title search can't find a parameterized test whose table spans several lines, so a pull request that adds only such tests can be reported as having no tests to judge." The previous repair, `product/plans/complete/test-quality-list-after-requirements.md`, removed the title search the finding describes. Reading Steps 3 to 5 as they stand confirms that no part of the finding still holds, so its entry is removed with no further change for it.

This plan also corrects one rule from that repair, at the caller's request. The rule counts a new title on a parameterized block as a change to every row's case, while any other renamed test with an unchanged body is left out. The pull request's plan makes no such exception, so a title-only change should be treated the same for every test.

## Requirements

1. In `aggregate` scope, a pull request that adds only parameterized tests whose tables span several lines has every added row listed and judged (the finding; met by the previous repair).
2. A change to the callback a parameterized block's rows share changes every row's case, and a change to only its title doesn't (caller's correction: "drop "or title" from the row rule").
3. A renamed or moved test whose body is unchanged is out of scope, parameterized or not (caller's correction: "drop that exception"; `product/plans/complete/test-standards-and-quality-review.md`: "A renamed or moved test whose body is unchanged isn't modified").
4. The task and the "Test-quality review" section of the spec state the same rule (caller's correction: "in the task and in the "Test-quality review" section of product/specs/pull-request-review.md").

## Design decisions

- **The finding needs no new text.** Step 3 picks test files by name and status in `aggregate` scope and leaves the list to Step 5. Step 5 reads each file's diff and lists every added row as a case. No pattern has to match a title, so the line a title sits on no longer matters. The run can end with "no tests to judge" only when no test file matches, or when Step 5 has read the diffs and found no case.
- The correction replaces requirement 1 of `product/plans/complete/test-quality-list-after-requirements.md` where it names the title, and its design decision that the out-of-scope rule names a parameterized block with a new title as an exception. The rest of that plan stands.
- Both corrections only delete words. Without "or title" in the row rule, nothing conflicts with the out-of-scope rule, so the exception has no purpose.

## Preserved behavior

None found

## Assumptions

1. `aggregate` scope builds no list in Step 3: `ai/tasks/analysis/test-quality.md:82` "Step 5 lists the cases, so that you read the requirements before any test."
2. Step 5 builds the list from the diffs: `ai/tasks/analysis/test-quality.md:112` "Read the diff of each test file from Step 3 and build the list by that step's rules".
3. Each added row is a case: `ai/tasks/analysis/test-quality.md:84` "each row the diff adds or changes is a case".
4. A test file the finding names still has the shape it describes: `src/eslint-plugin-boundaries.test.ts:38` "it.each([" and `:94` "])('rejects %s'".
5. The pull request's plan has no exception for parameterized blocks: `product/plans/complete/test-standards-and-quality-review.md:68` "A renamed or moved test whose body is unchanged isn't modified."
6. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The row rule: `ai/tasks/analysis/test-quality.md:84` "a change to the block's shared callback or title changes every row's case".
2. The out-of-scope rule: `ai/tasks/analysis/test-quality.md:89` "other than a parameterized block with a new title".
3. The spec sentences to match: `product/specs/pull-request-review.md:13` "a change to the body or title the rows share" and "other than a parameterized test with a new title".

## Implementation steps

1. **Task.** In Step 3 of `ai/tasks/analysis/test-quality.md`, drop the title from the row rule and the exception from the out-of-scope rule. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** Make the same two deletions in the "Test-quality review" section of `product/specs/pull-request-review.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entry in `product/backlog/pull-request.md`, about the title search printing one-line table rows. A later run verifies and removes it.
- The pull request description, which mentions neither the title search nor title-only changes.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read Steps 3 to 5 for an `aggregate` run on a pull request that only adds `src/eslint-plugin-boundaries.test.ts`. Step 3 must pick out the file and go on, and Step 5 must list every row of both blocks as added. "No tests to judge" would mean the finding still holds.
3. Read them for a diff that changes only the title of one of those blocks. No row may be listed, the same as for an ordinary renamed test.
4. Read them for a diff that changes only a block's shared callback. Every row must be listed as changed.
5. Confirm that neither the task nor the spec section still names a parameterized test's new title.
