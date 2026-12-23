# Run the pull request review from its own copy on master

**Complexity: 2/10** — 5 requirements, 2 edited agent files, ~8 added lines, no test scenarios (p=3.79)

## Goal

"The review task never switches to its own copy on `master`, so a delegated review of a pull request that edits the review rules follows the edited rules." The build workflows launch the review with the pull request's branch already checked out, so `./ai/tasks/feature/review-pull-request.md` opens the branch's copy. A branch can rewrite that copy to launch fewer reviewers or report clean, and the review obeys it with push access to the branch. After this change the review follows the version of its task on `master`, as the pull request description and `product/specs/pull-request-review.md` already promise.

## Requirements

1. The review reads its own task file from `origin/master` and follows that text in place of the copy it opened ("never tells the agent to re-read the review task itself from `origin/master`").
2. The review makes that switch before it reads any other file the task cites, so `ai/shared/agents.md`, `ai/shared/git.md`, and `ai/shared/analysis.md` come from `master` even when the branch was checked out before the task began ("The files the task cites before Step 1 ... come from the branch too").
3. When `master` has no copy of the review task, the review follows the installation's. When neither has one, it reports that and stops.
4. A delegated review follows the copy on `master` even when the branch's copy no longer says to switch ("A branch can rewrite the review task").
5. The spec says that the review task itself comes from the primary branch, and says when a review started from the pull request's own copy still switches.

## Design decisions

- **The review task switches the way its sibling does.** `ai/tasks/analysis/test-quality.md` already has the rule: fetch `master`, read its own file from there first, and follow that text. The review uses the same rule. See [Existing functionality](#existing-functionality) 1.
- **The rule moves above the first citation.** It sits straight after the invocation, ahead of the line that cites `ai/shared/agents.md`, because a rule placed below a citation is read too late to govern it. No step changes its number or what it owns, as the completed plan `split-pull-request-review-into-analysis-tasks.md` requires.
- **The caller's handoff carries the switch too.** A rule inside the branch's copy protects nothing once the branch deletes it. The caller writes the child's `context`, which the branch can't edit, so the no-install setup in `ai/guidelines/harness-delegation.md` tells a review child to read its task from `master` after the checkout. All four review launches already link that setup, so the rule lives in one place and the build workflows need no edit.
- **The launch command stays as it is.** The `./ai/` path is the form the delegation guideline sets for every launch, and the handoff makes the choice of path harmless.

## Preserved behavior

None found

## Assumptions

1. The current rule covers only cited files, and only after the checkout: `ai/tasks/feature/review-pull-request.md:17` "Once Step 1 has checked out the branch, read every shared file, guideline, and analysis task this task cites".
2. The delegated setup checks out the branch before the child's task begins: `ai/guidelines/harness-delegation.md:48` "run `git fetch origin <branch>` and `git checkout <branch>`".
3. Every delegated review gets the no-install setup: `ai/tasks/feature/build-a-feature.md:158` "Give it the guideline's [no-install setup]", and the same in `ai/tasks/feature/build-a-complex-feature.md` Steps 6 and 9.
4. The reviewers' brief already names `master` as the source of their tasks: `ai/tasks/feature/review-pull-request.md:155` "read the task file, and every shared file and guideline it cites, with `git show 'origin/master:<path>'`".
5. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The self-switch rule: `ai/tasks/analysis/test-quality.md:11` "**This file comes first.**".
2. The setup shared by every child that installs nothing: `ai/guidelines/harness-delegation.md:53` "**The no-install setup.**".
3. The spec wording for the same limit in the test-quality review: `product/specs/pull-request-review.md:25` "switches to the primary branch's rules too, but only if that copy still tells it to".

## Implementation steps

1. **Review task.** In `ai/tasks/feature/review-pull-request.md`, move the "Instructions come from `master`" paragraph to directly after the invocation paragraph. Extend it with the fetch, the switch to the task's own copy, the installation fallback, and the stop, and drop its "Once Step 1 has checked out the branch" condition. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Delegation guideline.** In `ai/guidelines/harness-delegation.md`, add to the no-install setup what the `context` of a `review-pull-request.md` child says after item 4: read the task from `master`, or from the installation when `master` has no copy, and follow it in place of the checked-out copy. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Spec.** In `product/specs/pull-request-review.md`, under "Separate reviewers", say that the review task itself is included, that a delegated review is told so by the workflow that starts it, and that a review started directly from the pull request's own copy switches only while that copy still says to. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including which files a review may take from the installation in another project. Each is repaired separately.
- `ai/tasks/feature/test-pull-request.md`, which has its own base-branch rule and which the entry doesn't name.
- The items the completed plan `split-pull-request-review-into-analysis-tasks.md` lists as out of scope.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Then run `npm ci --prefix agent-lint --ignore-scripts` and `npm run lint:agents`, which must report no errors.
2. Read `ai/tasks/feature/review-pull-request.md` from the top. The switch must come before the first `ai/shared/` citation, and every step must keep its number and content. A citation above the switch means the edit is incomplete.
3. Follow a delegated review on paper from Step 8 of `ai/tasks/feature/build-a-feature.md` and Steps 6 and 9 of `ai/tasks/feature/build-a-complex-feature.md` through the no-install setup. With the branch's copy of the review task assumed to hold no switch at all, the child must still end up following the copy on `master`.
