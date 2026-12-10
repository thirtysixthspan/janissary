# Exempt delegated review children from the shared setup's dependency installation

**Complexity: 1/10** — no production code lines or files, 9 requirements, 0 test scenarios (p=3.20)

## Goal

The child setup in `ai/guidelines/harness-delegation.md` tells every harness child to execute `prepare-workspace.md` in full and then rerun its install Steps 2 and 3 on the checked-out branch. `review-pull-request.md` forbids running `npm install`, `npm rebuild`, or any part of `prepare-workspace.md`, and treats the missing install as a security property: no install means a reviewed branch's lifecycle and native install scripts never run. The feature playbooks tell the orchestrator both to give each review child the guideline's setup and to preserve the review task's rules, so every delegated review gets contradictory instructions. It either runs the reviewed branch's install scripts or ignores its launch context, and an install that rewrites `package-lock.json` leaves a dirty tree that stops the review at its clean-tree check. Making the child task's no-install rule win over the setup, and telling the orchestrators to hand review children that reduced setup, closes the gap.

## Requirements

1. The guideline's "Tell the child how to set up" section states that when the child's own task forbids installing dependencies or running `prepare-workspace.md`, that rule wins over the setup. From the backlog entry: "Word it so the child task's no-install rule always wins over the setup, so the next such task is covered without a list to maintain."
2. Such a child runs only the branch fetch and checkout, the head SHA confirmation, and the guarded unshallow fetch, and never executes any step of `prepare-workspace.md`, including its dependency installation and native rebuilds. From the backlog entry: "runs only ... the branch fetch, checkout, and SHA confirmation, and never Steps 2 and 3."
3. The guideline names `review-pull-request.md` Forbidden 8 as today's example of such a task, without making the rule a list of tasks. From the backlog entry: "today ai/tasks/feature/review-pull-request.md Forbidden 8".
4. `build-a-complex-feature.md` Step 6 item 1 tells the orchestrator to give the focused review child the no-install setup in its `context`. From the backlog entry: "In ai/tasks/feature/build-a-complex-feature.md Step 6 items 1 and 4 and Step 9 item 1 ... add one clause telling the orchestrator to give each review child that reduced setup in its `context`."
5. `build-a-complex-feature.md` Step 6 item 4 does the same for the resolution review child.
6. `build-a-complex-feature.md` Step 9 item 1 does the same for the full-PR review child.
7. `build-a-feature.md` Step 8 item 1 does the same for its review child. From the backlog entry: "and in ai/tasks/feature/build-a-feature.md Step 8 item 1".
8. `review-pull-request.md` is unchanged. From the backlog entry: "Do not change review-pull-request.md."
9. The pull request review spec states that a delegated review installs no dependencies, so the reviewed branch's install scripts never run.

## Design decisions

- The reduced setup skips `prepare-workspace.md` entirely, including its Step 1 checkout and pull of `master`, rather than running Step 1 as the backlog proposal suggests. `review-pull-request.md` Forbidden 8 and its Step 1 closing paragraph forbid "any part" and "any step" of `prepare-workspace.md` (Assumption 2), and the proposal's own rule is that the child task's rule wins. The fresh clone already has `origin`'s default branch checked out (Assumption 4), and the SHA confirmation still catches a checkout that isn't at the named head, so nothing is lost.
- The reduced setup keeps the guarded `git fetch --unshallow origin`, because the review task's own-plan lookup and aggregate diff need the full history (Assumption 1).
- Write the rule as a condition on the child's own task, not a list of exempt tasks, so a future task with the same rule is covered. Grounded in the backlog entry.
- Put the rule as a paragraph after the setup list in the same section, so the playbooks can link to `#tell-the-child-how-to-set-up` and call it the no-install setup.
- Add one clause to each review launch in the playbooks rather than restating the steps, so the guideline stays the single owner of the setup (Assumption 3).
- Extend the existing delegated-workspace paragraph of `product/specs/pull-request-review.md` "Review cycle after building a feature" rather than adding a new subsection (Assumption 5).

## Preserved behavior

None found

## Assumptions

1. The setup list has five items and the install is items 1 and 5: `ai/guidelines/harness-delegation.md:41` "Execute `ai/tasks/workspace/prepare-workspace.md` in full. It checks out `master` and installs dependencies." and `ai/guidelines/harness-delegation.md:45` "rerun Steps 2 and 3 of `prepare-workspace.md` on the checked-out branch".
2. The review task forbids any part of the preparation: `ai/tasks/feature/review-pull-request.md:38` "Do not run `npm install`, `npm rebuild`, or any part of `ai/tasks/workspace/prepare-workspace.md`." and `ai/tasks/feature/review-pull-request.md:76` "do not execute any step of `ai/tasks/workspace/prepare-workspace.md`".
3. The playbooks' review launches: `ai/tasks/feature/build-a-complex-feature.md:130` "Launch `ai/tasks/feature/review-pull-request.md` as a harness child on the PR branch at its current remote head SHA", `ai/tasks/feature/build-a-complex-feature.md:133` "launch `ai/tasks/feature/review-pull-request.md` as a harness child for a resolution review", `ai/tasks/feature/build-a-complex-feature.md:157` "This is the first review of the aggregate PR diff.", and `ai/tasks/feature/build-a-feature.md:156` "It reviews the full PR against the completed plan".
4. A harness workspace is a plain clone of `origin` with every branch present: `product/specs/workspaced-agent.md:13` "Every branch of `origin` is present, as in a full clone".
5. The spec paragraph about delegated workspaces: `product/specs/pull-request-review.md:25` "Each review, repair, and update that a feature workflow delegates starts in a fresh workspace".

## Existing functionality

1. The setup's items 2 through 4 at `ai/guidelines/harness-delegation.md:42-44` ("run `git fetch origin <branch>` and `git checkout <branch>`", "Confirm `git rev-parse HEAD` equals the named head SHA", "run `git fetch --unshallow origin`") are reused as the whole reduced setup.

## Implementation steps

1. In `ai/guidelines/harness-delegation.md` "Tell the child how to set up", add a paragraph after the numbered list: a child whose own task forbids installing dependencies or running `prepare-workspace.md`, today `review-pull-request.md` (Forbidden 8), gets the no-install setup; that task's rule wins over this setup; it skips items 1 and 5 and runs only items 2 through 4, since its fresh clone already has the default branch checked out; it never runs `npm install`, `npm rebuild`, or any step of `prepare-workspace.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-complex-feature.md` Step 6 items 1 and 4 and Step 9 item 1, add a clause telling the orchestrator to give the review child the guideline's no-install setup in its `context`, linking to the guideline section. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `ai/tasks/feature/build-a-feature.md` Step 8 item 1, add the same clause. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/pull-request-review.md` "Review cycle after building a feature", extend the delegated-workspace paragraph with a sentence saying a delegated review installs no dependencies, so the reviewed branch's install scripts never run. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes: the edits are to `ai/guidelines/harness-delegation.md`, `ai/tasks/feature/build-a-complex-feature.md`, `ai/tasks/feature/build-a-feature.md`, and `product/specs/pull-request-review.md`, and `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files. Verify by reading them.

## Out of scope

- Changing `review-pull-request.md`.
- Changing the setup for repair, update, test, decomposition, or plan-PR children, whose tasks need dependencies.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/guidelines/harness-delegation.md` "Tell the child how to set up" and confirm the no-install paragraph says the child task's rule wins, lists only items 2 through 4, and forbids any step of `prepare-workspace.md`. Read every `review-pull-request.md` launch in `ai/tasks/feature/build-a-complex-feature.md` (Step 6 items 1 and 4, Step 9 item 1, and the repeats in Step 6 item 5 and Step 9 item 3, which reuse them) and `ai/tasks/feature/build-a-feature.md` (Step 8 item 1 and its repeat in item 3) and confirm each gives the no-install setup. The edit is incomplete if any review launch still reaches `npm install` or `npm rebuild`, or if the guideline's reduced setup still runs a step of `prepare-workspace.md`.
