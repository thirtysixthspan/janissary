# Limit the scratch clone setup to the steps that work in it

**Complexity: 1/10** — 4 requirements, no production lines or files, no test scenarios (p=2.71)

## Goal

The **Setup** paragraph under "How to verify" in the pull request description offers a scratch clone with a local bare `origin` for every step. Steps 2 and 3 run the pull request review, which stops at once in that clone because `gh` can't look a pull request up there. Someone checking the change before it merges would report a failure that isn't one, or skip those steps without knowing why. The paragraph has to say which steps the scratch clone suits.

## Requirements

1. The Setup paragraph says that steps 1, 4, 5, and 6 work in the scratch clone ("The direct analysis steps, such as 1, 4, and 6, do work in that clone").
2. The Setup paragraph says that steps 2 and 3 can't run in the scratch clone and gives the reason ("a local bare repository is not a GitHub remote, so the review stops at Step 0 and starts no reviewer").
3. The Setup paragraph says when steps 2 and 3 can run ("The description doesn't say that the scratch clone suits only those").
4. Every other character of the description stays as it is ("change only the text that entry names").

## Design decisions

- **Only the Setup paragraph changes.** Steps 2 and 3 are right as written once the change is on `master`, so their **Do** and **Expect** lines stay.
- **Step 5 joins the steps that work.** The entry names 1, 4, and 6 as examples. Step 5 works too, because a direct run treats a failed lookup as no pull request (assumption 3), and that is the case step 5 checks.
- **The paragraph cites Step 0 of the review task.** A verification claim has to name the text that proves it, as `ai/tasks/analysis/description-fidelity.md` requires.
- **The description is edited after the push**, as Step 8 of `ai/tasks/feature/work-pull-request-issue.md` directs.

## Preserved behavior

None found

## Assumptions

1. The review stops when the lookup fails: `ai/tasks/feature/review-pull-request.md:52` "If the lookup fails or the state is not `OPEN`, stop as required above."
2. The review checks the pull request out by number: `ai/tasks/feature/review-pull-request.md:61` "Run `gh pr checkout <number>`."
3. A direct analysis run goes on without the lookup: `ai/shared/analysis.md:41` "When the lookup itself fails, go on as though there were none, and say so in a line above your result."
4. The description task stops without a pull request: `ai/tasks/analysis/description-fidelity.md:11` "When the branch has no open pull request, say there is no description to judge and stop."

## Existing functionality

1. An earlier repair of one verification step in a description: `product/plans/complete/correct-the-error-path-verification-step.md:1` "Correct the description's error-path verification step".

## Implementation steps

1. **Backlog.** Remove the resolved entry from `product/backlog/pull-request.md` and restore the empty skeleton from `ai/shared/pull-request-backlog-template.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Description.** After the push, replace the Setup paragraph with one that meets requirements 1 to 3, and compare the old and new bodies to confirm requirement 4.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed.

## Out of scope

- Any change to the review task, the analysis tasks, or the spec. They behave as their own text says.
- A way to run steps 2 and 3 before the change is on `master`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. In a scratch clone whose `origin` is a local bare repository, run `gh pr view 2702`. Expect it to fail because no remote points to a GitHub host. A successful lookup would mean the new paragraph is wrong.
3. Compare the description before and after the edit. Any difference outside the Setup paragraph means the edit went too far.
