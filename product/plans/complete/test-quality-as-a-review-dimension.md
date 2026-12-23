# Make test quality a dimension of the pull request review

**Complexity: 5/10** — 14 requirements, ~90 added lines across 6 edited agent files, no test scenarios (p=5.30)

## Goal

"update ai/tasks/analysis/test-quality.md to match the call pattern of the other analysis tasks and update $root/ai/tasks/feature/review-pull-request.md to call the test-quality task". Five of the six tasks in `ai/tasks/analysis/` judge the checked-out branch, change nothing, and return Problem Items to a caller. `test-quality.md` instead takes a pull request target, checks it out, and commits its own findings, so the review can't run it beside the others. After this change it works like its siblings, and every review judges the tests too.

## Requirements

### The analysis task

1. `test-quality.md` is invoked as `execute ./ai/tasks/analysis/test-quality.md` with no target or scope argument, and a caller runs it with a brief instead ("match the call pattern of the other analysis tasks").
2. It changes nothing: no checkout, file, commit, push, or GitHub write (same text).
3. It returns its findings as Problem Items in the result format of `ai/shared/analysis.md` (same text).
4. A direct run judges the checked-out branch against `origin/master`, needs no open pull request, and prints its result (same text).
5. It judges the same test cases, by the same fourteen standards, in the same reading order for each scope, with the same linter exclusions and severity scale as before. Only the call pattern changes (the request names nothing else).
6. When the diff adds or changes no test case, its result says there were no tests to judge.
7. Its result has a line for every file in the brief, so the review's completeness check accepts it. A file with no case to judge says so.
8. It stops when neither `master` nor the installation has `test-standards.md`.

### The review

9. `review-pull-request.md` launches `test-quality.md` beside the other analysis tasks, in every scope ("update review-pull-request.md to call the test-quality task").
10. The report's `Findings:` line and the commit body carry the new dimension.
11. When there were no tests to judge, the report says so in place of a count.
12. `Coverage:` doesn't count a file as reviewed because the test-quality reviewer listed it with no tests to judge.

### One owner for each finding

13. Each analysis task that borders on tests names what `test-quality.md` owns, so one problem isn't returned twice.

### Spec and public documentation

14. `product/specs/pull-request-review.md` and `documentation/user-documentation/workflows/pull-request-review.md` describe the sixth dimension.

## Design decisions

- **The task cites `ai/shared/analysis.md` and drops what that file owns.** The checkout, target, scope validation, quoting, `master` switch, deduplication, commit, push, and report steps all go. What stays is the question, the reading order, the linter exclusions, and the scoring.
- **The dimension runs in all three scopes.** The task already defines how it judges a commit or a range, by titles and code (see [Assumptions](#assumptions) 1).
- **The shared rules gain four small allowances instead of the task contradicting them.** A task may narrow what it judges but still lists every file, may exclude findings of its own, and may define its own severity scale. A test case the diff changes is judged whole, so a weakness it already had isn't dropped as old debt.
- **`test-standards.md` joins the guidelines the installation may supply.** The task already falls back to that copy (see [Assumptions](#assumptions) 2), and the shared rule would otherwise forbid it. `testing-practices.md` and the lint and test runner configuration still come from `master` alone.
- **The brief carries the description and the fix plans' paths to this task in `aggregate` scope.** It reads requirements before tests, so it needs to know where they are. It gets no numbered promises, because it checks none.
- **The dimension is always launched, even when the diff looks test-free.** Deciding what counts as a test file is the task's own work, and a run with nothing to judge ends quickly.
- **Code bugs no longer have a report line.** `functionality-gaps.md` owns them in the same review. A test that asserts wrong behavior stays a finding here, unless the plan forbids that behavior, which `plan-fidelity.md` already owns in `aggregate` scope.

## Preserved behavior

None found

## Assumptions

Line numbers in files this change edits refer to `master` before the change.

1. `commit` and `range` scopes are defined for test quality: `ai/tasks/analysis/test-quality.md:118` "**In `commit` and `range` scopes**, read the tests first and then the code they exercise."
2. The task falls back to the installed standards: `ai/tasks/analysis/test-quality.md:67` "If neither `master` nor the installation has a copy of `test-standards.md`".
3. The review rejects a result that skips a file: `ai/tasks/feature/review-pull-request.md:177` "It has one line for every file in the brief".
4. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The call pattern to match: `ai/tasks/analysis/functionality-gaps.md:5` "It judges the checked-out branch and prints its findings."
2. The shared rules, including direct runs and the result format: `ai/shared/analysis.md:126` "## Result format".
3. The table of tasks the review launches: `ai/tasks/feature/review-pull-request.md:134` "Launch these tasks, and no others".
4. The no-install setup already covers every analysis task: `ai/guidelines/harness-delegation.md:53` "the tasks in `ai/tasks/analysis/`, which install nothing either".

## Implementation steps

1. **Shared rules.** In `ai/shared/analysis.md`, add `test-quality.md` to the opening list, `test-standards.md` to the guidelines the installation may supply, and the four allowances above. Add the `no tests to judge` values to the result format. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Analysis tasks.** Rewrite `test-quality.md` in the shape of its siblings. Update "What the other tasks own" in `technical-debt.md`, `functionality-gaps.md`, and `plan-fidelity.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Review.** In `review-pull-request.md`, add the row to the task table, the brief's extra line, the missing-standards case, the coverage rule, and the report and commit wording, and correct every count of dimensions. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Spec and user page.** Update both files named in requirement 14. Build command: `$janissary/scripts/run.mjs check-diff`.

The report's line becomes:

```text
Findings:       description 1, plan 0, functionality 2, debt 0, security 0, tests 3   (recorded this run, after dedupe)
Findings:       description 1, plan 0, functionality 2, debt 0, security 0, tests none to judge   (recorded this run, after dedupe)
```

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- Any change to the fourteen standards or to the test lint.
- Any change to the build workflows. They already handle a review's findings and unreviewed dimensions without naming the dimensions.
- Editing completed plans and research reports that describe the earlier design.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors. A broken link or missing task reference means a path is wrong.
2. Read the old `test-quality.md` from `git show origin/master:ai/tasks/analysis/test-quality.md` beside the new one and `ai/shared/analysis.md`. Every rule about which tests are judged, and how, must survive in one of them.
3. Search `ai/`, `product/specs/`, and `documentation/` for "five dimensions", "all five", and "three dimensions". A remaining hit about the review means a count was missed.
4. Follow a `commit` review on paper whose diff has no test file. Four reviewers launch, the test-quality result is accepted, and the report reads `tests none to judge`.
