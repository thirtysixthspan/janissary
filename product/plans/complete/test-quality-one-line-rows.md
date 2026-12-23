# Resolve the one-line parameterized rows finding in the test-quality review

**Complexity: 1/10** — 0 added lines, 0 production files, 3 requirements (p=2.56)

## Goal

Resolve the pull request #2690 finding "The test-quality task's title search prints the rows of a one-line parameterized test, so the reviewer sees expected values before reading the requirements." An earlier repair, `product/plans/complete/test-quality-list-after-requirements.md`, removed the title search the finding describes. Reading the task and its spec section as they stand confirms that no part of the finding still holds, so its entry is removed and neither document changes.

## Requirements

1. In `aggregate` scope, nothing the task runs or opens before the requirements are read shows a test's rows, body, or assertions (the finding; met by the earlier repair).
2. The "Test-quality review" section of `product/specs/pull-request-review.md` promises only the order the task delivers (the finding; met by the earlier repair).
3. The entry is removed from `product/backlog/pull-request.md`. It is the last one, so the file returns to its exact `master` skeleton (caller: "restore the backlog file to its exact master skeleton once it is resolved").

## Design decisions

- **The task needs no new text.** Before Step 5, an `aggregate` run learns about the tests only from `--name-status`, which prints a status and a path for each file. Step 3 says not to open the test files or their diffs, and Step 4 repeats it. No pattern is matched against a test's text, so it no longer matters whether a table sits on one line.
- **The steps cited from the general review don't leak rows either.** They find the own plan and the fix plans with `--name-status`. The task never cites that review's file-by-file reading of the diff.
- **The spec needs no new text.** It says the review only lists the paths of the test files before it reads the requirements, and opens none of them.
- The promise the finding quotes from requirement 1 of `product/plans/complete/test-quality-requirements-first.md` described the title search. The earlier repair already records that it replaces that requirement, so the older plan stays as it was written.

## Preserved behavior

None found

## Assumptions

1. Step 3 lists files without their contents: `ai/tasks/analysis/test-quality.md:81` "Run that diff with `--name-status`."
2. Step 3 opens no test in `aggregate` scope: `ai/tasks/analysis/test-quality.md:82` "don't open those files or their diffs."
3. Step 4 keeps them closed while the requirements are read: `ai/tasks/analysis/test-quality.md:106` "Don't open the test files, the implementation, or their diffs yet."
4. Step 5 is the first to read a test: `ai/tasks/analysis/test-quality.md:112` "Read the diff of each test file from Step 3 and build the list by that step's rules".
5. The cited steps find plans by name and status: `ai/tasks/feature/review-pull-request.md:88` "git show --name-status --format=" and `:89` "git diff origin/master...HEAD --name-status".
6. The spec makes the same promise: `product/specs/pull-request-review.md:11` "it only lists the paths of the test files the pull request adds or changes, and opens none of them."
7. The one-line tables the finding names are still there, so they are a fair check: `web/src/harness/HarnessTab.test.tsx:469` "it.each([['memoryAbsent'" and `src/file-write/filesystem.test.ts:61` "it.each([['LF'".

## Existing functionality

1. The empty form of the backlog: `ai/shared/pull-request-backlog-template.md:3` "# pull-request".

## Implementation steps

1. **Backlog.** Remove the entry from `product/backlog/pull-request.md`, which leaves the exact content of `ai/shared/pull-request-backlog-template.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- Any edit to `ai/tasks/analysis/test-quality.md` or `product/specs/pull-request-review.md`, because the finding no longer applies to them.
- The pull request description, which doesn't mention the title search and already gives the order the task follows.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, which must pass.
2. Read Steps 0 to 5 of `ai/tasks/analysis/test-quality.md`, and the steps they cite, for an `aggregate` run on a pull request that changes both files in assumption 7. Before Step 5, the run may see only their paths and statuses. A command that prints any of their lines would mean the finding still holds.
3. Search the task for `git grep`, `-U0`, and "title search". None may appear.
4. Compare `product/backlog/pull-request.md` with the copy on `master`. They must be identical.
