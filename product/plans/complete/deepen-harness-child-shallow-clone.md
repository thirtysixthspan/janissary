# Deepen each harness child's shallow clone during setup

**Complexity: 1/10** — no production code lines or files, 6 requirements, 0 test scenarios (p=2.95)

## Goal

A delegated harness child starts in a fresh clone of `origin` that holds only the newest ten commits of each branch, and the child setup in `ai/guidelines/harness-delegation.md` never deepens it. The review and update children that the feature playbooks launch find the pull request's own plan from the first commit of `origin/master..HEAD` and diff against `origin/master...HEAD`, and both need the branch's history back to its merge base with `master`. A complex feature's branch passes ten commits quickly with its review, repair, and backlog commits, after which a review child misidentifies or misses the own plan or fails on a missing merge base, and an update child picks the wrong plan, which `build-a-complex-feature.md` treats as a blocker. Adding one unshallow step to the guideline's child setup closes that gap for every delegated step at once.

## Requirements

1. The guideline's child setup tells the child, after it checks out the named branch and confirms the head SHA, to run `git fetch --unshallow origin` when `git rev-parse --is-shallow-repository` prints `true`, before its task's own steps. From the backlog entry: "add a step after the branch checkout and SHA confirmation: when `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin` before the task's own steps."
2. The new step states its reason in one sentence: `review-pull-request.md` Step 2 and `update-pull-request.md` Step 3 read the branch's first commit from `git log --reverse origin/master..HEAD`, and an aggregate review diffs `origin/master...HEAD`, which has no merge base in a depth-ten clone. From the backlog entry: "Give the reason in one sentence".
3. A child whose clone is already complete, where `git rev-parse --is-shallow-repository` prints `false`, skips the fetch, since `git fetch --unshallow` refuses to run on a complete repository.
4. The "Publish before the launch" paragraph, which states the ten-commit limit, points at the new setup step. From the backlog entry: "make the 'Publish before the launch' paragraph, which states the ten-commit limit today, point at the new setup step."
5. `ai/tasks/feature/build-a-complex-feature.md` and `ai/tasks/feature/build-a-feature.md` keep deferring the child's setup to the guideline and don't restate the new step. From the backlog entry: "Leave ai/tasks/feature/build-a-complex-feature.md and ai/tasks/feature/build-a-feature.md deferring setup to the guideline rather than restating it."
6. The pull request review spec states that a delegated review, repair, or update fetches the rest of its clone's history first, so it still finds the pull request's own plan and its merge base on a branch longer than the clone's depth.

## Design decisions

- Put the new step in the guideline's "Tell the child how to set up" list, after the SHA confirmation and before the dependency reinstall, so the SHA check still runs against the exact fetched head and the deepening is done before anything reads history. Grounded in the backlog entry's placement ("after the branch checkout and SHA confirmation") and Assumption 1.
- Guard the fetch with `git rev-parse --is-shallow-repository` rather than running it unconditionally, because `git fetch --unshallow` fails on a complete repository and a child may run in a full clone (Assumption 3).
- Run it for every child, including one on `master`, rather than only for review and update children. One extra fetch is the backlog entry's accepted cost, and a single unconditional rule needs no list of tasks that read history to maintain.
- Leave both playbooks untouched, since they already defer the child's setup to the guideline (Assumption 4).
- Record the behavior in `product/specs/pull-request-review.md` "Review cycle after building a feature", which describes the delegated review, repair, and update cycle, rather than in `workspaced-agent.md`, which already says `git fetch --unshallow` fetches the rest of a workspace's history (Assumption 5).

## Preserved behavior

None found

## Assumptions

1. The guideline's child setup has four steps, ending with the dependency reinstall: `ai/guidelines/harness-delegation.md:43` "Confirm `git rev-parse HEAD` equals the named head SHA" and `ai/guidelines/harness-delegation.md:44` "rerun Steps 2 and 3 of `prepare-workspace.md` on the checked-out branch".
2. The ten-commit limit is stated in the publish section: `ai/guidelines/harness-delegation.md:21` "A child starts in a fresh shallow clone of `origin` holding the newest ten commits of each branch."
3. A harness's clone is depth ten and the check for it is `git rev-parse --is-shallow-repository`: `ai/tasks/workspace/prepare-workspace.md:8` "A harness's or an agent run's holds the newest 10 commits of each branch (depth 10)" and "run `git fetch --unshallow` first to fetch the rest."
4. Both playbooks defer the setup to the guideline: `ai/tasks/feature/build-a-complex-feature.md:9` "the child's workspace setup and commit-and-push instruction" and `ai/tasks/feature/build-a-feature.md:154` "the child's workspace setup and commit-and-push instruction".
5. The history-dependent reads: `ai/tasks/feature/review-pull-request.md:88` "Run `git log --reverse --format=%H origin/master..HEAD` and take its first line", `ai/tasks/feature/review-pull-request.md:128` "Run `git diff origin/master...HEAD --name-status`", and `ai/tasks/feature/update-pull-request.md:87` "Run `git log --reverse --format=%H origin/master..HEAD` and take its first line".

## Existing functionality

1. `ai/tasks/workspace/prepare-workspace.md:8` already documents the shallow-check and unshallow commands ("Run `git rev-parse --is-shallow-repository`", "run `git fetch --unshallow`"); the new step reuses the same commands rather than inventing another way to deepen.
2. `product/specs/workspaced-agent.md:13` "Running `git fetch --unshallow` inside the workspace fetches the rest of the history when it is needed." The spec addition refers to that behavior rather than restating the clone depth mechanics.

## Implementation steps

1. In `ai/guidelines/harness-delegation.md` "Tell the child how to set up", insert a new item 4 after the SHA confirmation: when `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin`, followed by the one-sentence reason naming the own-plan lookup in `review-pull-request.md` Step 2 and `update-pull-request.md` Step 3 and the aggregate review's `origin/master...HEAD` diff. Renumber the dependency reinstall to item 5. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the same file's "Publish before the launch" paragraph, extend the ten-commit sentence to say the child's setup deepens the clone before its task starts, linking to `#tell-the-child-how-to-set-up`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-review.md` "Review cycle after building a feature", add a short paragraph stating that each delegated review, repair, and update first fetches the rest of its workspace's history, so it finds the pull request's own plan and compares the branch with the primary branch from their common ancestor even on a branch longer than the clone's depth. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes: the edits are to `ai/guidelines/harness-delegation.md` and `product/specs/pull-request-review.md`, and `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files. Verify by reading the guideline end to end and the spec paragraph.

## Out of scope

- Changing the clone depth Janissary uses for a harness workspace.
- Restating the setup in `build-a-complex-feature.md` or `build-a-feature.md`.
- Exempting review children from the dependency reinstall, which is a separate backlog entry on this pull request.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/guidelines/harness-delegation.md` end to end and confirm: the setup list runs prepare-workspace, the branch fetch and checkout, the SHA confirmation, the guarded `git fetch --unshallow origin`, then the dependency reinstall, in that order; the step names its reason; and the publish section's ten-commit sentence links to the setup section. The edit is incomplete if the unshallow step comes before the SHA confirmation, runs unguarded, or the publish section still states the limit with no pointer. Optionally, by hand, in `git clone --depth 10` of a repository whose branch has more than ten commits past `master`, confirm `git diff origin/master...HEAD` fails with no merge base before `git fetch --unshallow origin` and succeeds after it.
