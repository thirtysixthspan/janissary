# Say how the test-quality task can be run before its pull request merges

**Complexity: 1/10** — 5 requirements, no production files or test scenarios (p=2.84)

## Goal

Resolve the pull request #2690 finding "The pull request description says the test-quality task can't be run before the merge, but its own account of the installed copy describes a setup where it can." The last paragraph of "How to verify" blames the missing run on the guideline being absent from both `master` and the installed Janissary "until this merges". That isn't so when Janissary runs from a source checkout of this branch. A reader who believes it accepts the missing run as unavoidable, and merges a task that can push to pull request branches without knowing that a trial was possible.

## Requirements

1. The description still says that the task has not been run end to end ("The last paragraph of "How to verify" in the description says the task "has not been run end to end"").
2. The description no longer says or implies that the run has to wait for the merge ("In that setup the installed Janissary does have `ai/guidelines/test-standards.md` and `ai/tasks/analysis/test-quality.md`").
3. The description gives the actual reasons for the missing run: no open pull request had tests to judge, and the installed Janissary had neither file (caller instruction: "give the true reasons").
4. The description says how to run the task before the merge ("`master` has neither, so the preamble of `ai/tasks/analysis/test-quality.md` sends the run to the installation's copies and the run can go ahead").
5. The description says how to run the task after the merge (caller instruction: "say how it can be run before the merge as well as after").

## Design decisions

- Only the last paragraph of "How to verify" changes. The "Three decisions shape it" paragraph already describes the source-checkout setup correctly, and no other paragraph is named by the finding.
- The steps for a run before the merge start the review in a workspace. The task checks out the pull request it judges in its own working directory, so a run started in the source checkout itself would replace this branch and take the installed files away (Assumptions 2 and 3).
- The steps offer a draft pull request that changes a test when no other is open, because the task stops with "no tests to judge" on one that changes none, this pull request included (Assumption 4).
- The run itself is not made part of this repair. The finding is about what the description says, and the paragraph claims no result.
- The task and the spec stay as they are. Both already describe the setup correctly (Assumptions 1 and 5).

## Preserved behavior

None found

## Assumptions

1. The task falls back to the installation's copies when `master` has none: `ai/tasks/analysis/test-quality.md:11` "When `master` has no copy, read the installation's at `$janissary/<path>`."
2. The installation is the directory above the running code, and a workspace's `$janissary` is the main checkout: `src/janissary-root.ts:12` `return path.join(import.meta.dirname, '..');` and `ai/guidelines/running-scripts.md:13` "A Janissary workspace, for example, points `$janissary` at the main checkout."
3. The task checks out the branch it judges, through the general review's Step 1: `ai/tasks/feature/review-pull-request.md:57` "Run `gh pr checkout <number>`."
4. A pull request with no test changes ends the review early: `ai/tasks/analysis/test-quality.md:87` "If the list is empty, there is nothing to judge."
5. The spec names the same case: `product/specs/pull-request-review.md:9` "the installed copies are the pull request's own, including any used because the primary branch has none".

## Existing functionality

1. The run the paragraph describes, with its expected result: `product/plans/complete/test-standards-and-quality-review.md:140` "Execute the task on an open pull request that changes tests."

## Implementation steps

1. **Description.** After the push, replace the last paragraph of "How to verify" in the description of pull request #2690 so that it meets requirements 1 to 5. Keep its expected result and its note that a browser can't exercise the run. Leave every other paragraph and the title as they are. No file in the repository changes for this step, so `$janissary/scripts/run.mjs check-diff` covers only this plan and the backlog.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the description is verified by reading.

## Out of scope

- The other entry in `product/backlog/pull-request.md`.
- Running the task end to end.
- Any edit to `ai/tasks/analysis/test-quality.md`, `product/specs/pull-request-review.md`, or `product/plans/complete/test-standards-and-quality-review.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Compare the description before and after the edit. Any difference outside the last paragraph of "How to verify" is a failure.
3. Read the new paragraph beside the "Three decisions shape it" paragraph and the preamble of `ai/tasks/analysis/test-quality.md`. A sentence that says the run must wait for the merge, or that reports a run, means the edit is wrong.
