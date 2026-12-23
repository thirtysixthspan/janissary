# Check the pull request's remote head on every review route

**Complexity: 2/10** — 5 requirements, 1 edited agent file, ~8 added lines, no test scenarios (p=3.61)

## Goal

"The review can't detect a push made by a reviewer that ran as a subagent and left the shared checkout unchanged." The review compares the pull request's remote head with the head it recorded only when its reviewers ran as harness children. A subagent can push from a separate worktree, or write a file through `gh api`, without moving the shared checkout, and the review's own push then takes that commit in and reports a normal result. After this change one check reads the remote head on every route, pull requests from forks included.

## Requirements

1. After the reviewers finish, the review compares the pull request's remote head with the head it recorded before the launch, whichever route they ran on ("compares the pull request's remote head with the recorded `HEAD` only when the reviewers ran as harness children").
2. The comparison works for a pull request from a fork ("a pull request from a fork has no branch on `origin`").
3. Before the launch, the review confirms that the head it records is the pull request's remote head, and stops when it isn't ("make sure that recorded value is known to equal the remote head at that point").
4. On the harness-children route, the review still stops when an envelope says its child pushed ("Keep the harness-child route's reading of the `Pushed:` line").
5. The spec and the pull request description no longer limit the check to harness children ("Update the spec, and the pull request description's sentence about this check").

## Design decisions

- **One check replaces two.** "Confirm the checkout" in Step 3 becomes a single list with a single way to stop. The remote head joins the comparisons every route makes, and the `Pushed:` line is the one item only harness children add. No step changes its number or what it owns, as the completed plan `split-pull-request-review-into-analysis-tasks.md` requires.
- **The remote head comes from `gh pr view <number> --json headRefOid`.** GitHub reports it for a fork's branch as well, where `git ls-remote origin` prints nothing. See [Assumptions](#assumptions) 1.
- **The same read runs just before the launch.** The recorded `HEAD` is a sound value to compare with only when it was the remote head at that point. A mismatch there means that someone pushed after Step 1's pull, or that the checkout holds an unpublished commit. The review stops for either, as it does for a move during the review, because Step 5 would otherwise publish or pull in a commit nobody reviewed.
- **The harness-children route keeps its `git ls-remote` condition.** It answers a different question, which is whether a child could check the branch out from `origin`.
- **This supersedes one decision of the completed fix plan `catch-a-reviewer-push-before-recording.md`.** That plan ran the remote check on the harness-children route only and expected no new command on the subagent route. Its other decisions stand.

## Preserved behavior

None found

## Assumptions

1. The review can run on a pull request from a fork, where only the harness-children route is ruled out: `ai/tasks/feature/review-pull-request.md:169` "as for a pull request from a fork, because a child couldn't check the branch out".
2. Subagents have a shell: `ai/tasks/feature/review-pull-request.md:168` "can run shell commands".
3. A rejected push is retried after a pull, which would take in a reviewer's commit: `ai/shared/git.md:19` "run `git pull --rebase`, resolve any conflicts preserving both sides, and retry the push".
4. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The checkout check, its stop, and the remote check for one route: `ai/tasks/feature/review-pull-request.md:185` "### Confirm the checkout".
2. The head recorded before the launch: `ai/tasks/feature/review-pull-request.md:164` "the full SHA from `git rev-parse HEAD`".
3. The same read of the remote head at the end of the review: `ai/tasks/feature/review-pull-request.md:270` "gh pr view <number> --json state,headRefName,headRefOid,url".

## Implementation steps

1. **Review task.** In Step 3 of `ai/tasks/feature/review-pull-request.md`, extend the first paragraph of "Launch the reviewers" with the comparison before the launch, and rewrite "Confirm the checkout" as the single check. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In `product/specs/pull-request-review.md`, correct the end of the first paragraph of "Separate reviewers". Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Description.** After the push, correct the one sentence in the pull request description that limits the check to harness children. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- Sandboxes or agent definitions that would stop a reviewer from pushing. The completed plan `split-pull-request-review-into-analysis-tasks.md` rules them out.
- Undoing a reviewer's push. The review reports it and leaves the branch for a person to judge.
- A push to some other branch by a subagent, which returns no envelope.
- `ai/shared/git.md`, `ai/guidelines/harness-delegation.md`, and the build workflows.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Then run `npm ci --prefix agent-lint --ignore-scripts` and `npm run lint:agents`, which must report no errors.
2. Follow a review on the subagent route on paper, with one reviewer that pushes from a separate worktree and returns a clean result. The review must stop in "Confirm the checkout", before Step 4 writes anything. If it reaches Step 4, the edit is incomplete.
3. Follow a review of a pull request from a fork on the subagent route, with reviewers that push nothing. Both reads of the remote head must match `HEAD`, and the review must go on. A read that uses `origin` would stop it wrongly.
4. Read the "Separate reviewers" section of the spec and the description's sentence about the check. Neither may limit the remote check to harness children.
