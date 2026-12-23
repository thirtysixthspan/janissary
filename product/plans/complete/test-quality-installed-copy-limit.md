# State when the installed test-quality task can be the pull request's own copy

**Complexity: 2/10** — 5 requirements, ~4 added lines in 1 agent file, no test scenarios (p=3.49)

## Goal

Resolve the pull request #2690 finding "The test-quality review promises that a run started from the installed copy can't have its rules changed by the pull request, but in a Janissary checkout the installed copy can be the pull request's own." `$janissary` is the directory above the running code. When Janissary runs from a source checkout with the pull request's branch checked out, `$janissary/ai/tasks/analysis/test-quality.md` is the branch's file, and the run reaches `master`'s rules only if that file still carries the switch. The task, the spec, and the pull request description say this can't happen, so a clean report from such a run is trusted when it shouldn't be.

## Requirements

1. The task says that the installed copy is the pull request's own when Janissary runs from a source checkout with that branch checked out in it ("With the pull request's branch checked out there, `$janissary/ai/tasks/analysis/test-quality.md` and `./ai/tasks/analysis/test-quality.md` are the same file").
2. The task tells whoever starts the review in that setup to do it while the checkout is on `master` ("A maintainer who checks out a Janissary pull request in the checkout Janissary runs from, then starts the review with the recommended command, can get a run that follows rules the pull request edited").
3. The task says that the fallback for a file `master` lacks has the same limit ("The fallback for a file `master` lacks reads the same branch tree").
4. The spec promises protection only where the installed copy isn't the pull request's own, and names the case where it is ("a review started that way can't have its rules changed by the pull request it judges").
5. The pull request description makes the same narrower promise ("is started from the installed copy, so a pull request can't rewrite the rules it is judged by").

## Design decisions

- Only the wording changes. The `$janissary` invocation and the switch to `master` stay, because together they still protect a review started from a packaged installation, or from a source checkout that doesn't have the branch checked out (Assumptions 1 and 2).
- The task gains no check that compares the opened copy with `master`'s. A branch that deletes the switch would delete the check too.
- The new text goes in the task's two existing preamble paragraphs, the one on which copy to start from and the one on taking instructions from `master`, so each limit sits beside the rule it limits.
- `product/plans/complete/test-quality-task-from-primary-branch.md` stays as written. It records the earlier repair, and this plan corrects its claim that a run started from the installation is protected against any edit.

## Preserved behavior

None found

## Assumptions

1. `$janissary` is the directory above the running code: `src/janissary-root.ts:12` `return path.join(import.meta.dirname, '..');`.
2. A workspace's `$janissary` is the main checkout: `ai/guidelines/running-scripts.md:13` "A Janissary workspace, for example, points `$janissary` at the main checkout."
3. The two task sources can be one directory: `product/specs/task-picker.md:182` "running inside the Janissary repository itself (where the two".

## Existing functionality

1. The recommended invocation and its reason: `ai/tasks/analysis/test-quality.md:9` "The `$janissary` path opens the installed copy of this task."
2. The switch to `master` and its fallback: `ai/tasks/analysis/test-quality.md:11` "This file comes first."

## Implementation steps

1. **Task.** In `ai/tasks/analysis/test-quality.md`, retitle the "Start from a copy the pull request can't edit" paragraph and add the source-checkout case and what to do about it. In the `master` paragraph, add one sentence on the fallback's limit. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, narrow the promise about the installed copy and name the source-checkout case. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Description.** After the push, correct the sentences about the installed copy in the "Three decisions shape it" paragraph. Leave every other paragraph as it is.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entries in `product/backlog/pull-request.md`.
- What `$janissary` points at, and how the task picker lists tasks.
- The same limit in other tasks that read the installation's copy, which this pull request doesn't change.
- `ai/tasks/feature/review-pull-request.md`, as requirement 24 of `product/plans/complete/test-standards-and-quality-review.md` demands.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read the task's preamble, the spec's "Test-quality review" section, and the pull request description side by side. Confirm that each one names the source-checkout case and that none says without a condition that a pull request can't change the rules. Such a sentence means the edit is incomplete.
3. Confirm `git diff origin/master...HEAD -- ai/tasks/feature/review-pull-request.md` prints nothing.
