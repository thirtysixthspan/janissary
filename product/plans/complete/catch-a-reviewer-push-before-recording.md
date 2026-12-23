# Catch a harness-child reviewer's push before recording findings

**Complexity: 2/10** — 5 requirements, 1 edited agent file, ~4 added lines, no test scenarios (p=3.49)

## Goal

"The review's check that its reviewers changed nothing can't detect a harness-child reviewer that pushed to the pull request's branch." The check compares only the caller's own checkout, and a harness child works in its own clone. A commit such a reviewer pushes is pulled in by the review's push retry and reported as a normal result. After this change the review looks at the remote branch too, and stops before it records anything on top of a push it can't account for.

## Requirements

1. After a review on the harness-children route, the review compares the pull request branch's remote head with the head it recorded before the launch ("never compares the remote head with the launch head").
2. The review reads the `Pushed:` line of every envelope its reviewers returned ("never reads the envelope's `Pushed:` or `Head SHA:` lines").
3. When the remote head moved, or an envelope says its child pushed, the review stops without recording, committing, or pulling anything, and reports what it found ("the child's commit is accepted without a word").
4. A delegated review reports that stop as blocked, so the build workflow doesn't pull the commit as though the review had published it.
5. The spec says that the review checks the published branch when its reviewers ran as harness children, and what it does when the branch moved.

## Design decisions

- **The check extends "Confirm the checkout" in Step 3.** That section already guards the rule that reviewers change nothing, and it runs after every reviewer is done and before anything is recorded, including when no dimension finished. No step changes its number or what it owns, as the completed plan `split-pull-request-review-into-analysis-tasks.md` requires.
- **The remote head decides, and the envelope adds to it.** A failed or timed-out child returns no envelope, and a misled one can return a false one, so the envelope alone proves nothing. A `Pushed: yes` still matters when the branch didn't move, because the child may have pushed somewhere else. The envelope's `Head SHA:` line isn't compared. A child that pushed nothing may still name the head it read.
- **Only the harness-children route runs it.** Subagents share the caller's checkout, which the existing comparison covers. The route is taken only when the remote head equals `HEAD`, so the recorded `HEAD` is the right value to compare with. See [Assumptions](#assumptions) 1 and 2.
- **Any move of the remote head stops the review, even one a person may have made.** The review can't reliably tell whose commit it is. Stopping costs a rerun. Going on could publish unreviewed code as part of the review.
- **`ai/shared/git.md` stays as it is.** Other tasks share its retry rule. The check runs only once every reviewer has finished, so the retry in Step 5 is left with the pushes it was written for.

## Preserved behavior

None found

## Assumptions

1. A harness child works in its own clone, so it can't alter the caller's checkout: `ai/guidelines/harness-delegation.md:3` "The child gets its own fresh clone of `origin`, so the step can't touch the caller's working tree".
2. The route needs a remote head equal to the caller's `HEAD`: `ai/tasks/feature/review-pull-request.md:169` "when `git ls-remote origin 'refs/heads/<branch>'` doesn't print your `HEAD`".
3. A child's answer starts with an envelope that says whether it pushed: `ai/guidelines/harness-delegation.md:67` "Pushed: yes | no".
4. The build workflows stop on a blocked review: `ai/tasks/feature/build-a-feature.md:165` "If a review or repair is blocked, preserve the PR and outstanding backlog, report the blocker, and stop without running Step 9."
5. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The checkout check and its stop: `ai/tasks/feature/review-pull-request.md:187` "stop without writing or committing, leave the checkout as it is, and report what changed".
2. The head recorded before the launch: `ai/tasks/feature/review-pull-request.md:164` "the full SHA from `git rev-parse HEAD`".

## Implementation steps

1. **Review task.** In Step 3 of `ai/tasks/feature/review-pull-request.md`, extend "Confirm the checkout" with a second check for the harness-children route. It reads the remote head and the envelopes, and stops the way the existing check does. It also says that nothing is pulled and that a delegated review reports a stop here as blocked. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In `product/specs/pull-request-review.md`, extend the end of the first paragraph of "Separate reviewers" with the same behavior. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, which are repaired separately.
- Sandboxes that would stop a reviewer from pushing. The completed plan `split-pull-request-review-into-analysis-tasks.md` rules them out.
- Undoing a reviewer's push. The review reports it and leaves the branch for a person to judge.
- `ai/shared/git.md`, `ai/guidelines/harness-delegation.md`, and the build workflows.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Then run `npm ci --prefix agent-lint --ignore-scripts` and `npm run lint:agents`, which must report no errors.
2. Follow a review on the harness-children route on paper, with one reviewer that pushes a commit and then returns a clean result. The review must stop in "Confirm the checkout", before Step 4 writes anything and before Step 5's retry can pull the commit. Repeat with a reviewer that pushes and then times out. If either review reaches Step 4, the edit is incomplete.
3. Follow a review on the subagent route. It must run no new command.
