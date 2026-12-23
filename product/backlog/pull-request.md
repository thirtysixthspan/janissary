<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The review task never switches to its own copy on `master`, so a delegated review of a pull request that edits the review rules follows the edited rules.

Severity: 7/10, Risk: 6/10

The description says "Instructions come from `master`" and that a pull request that edits the review rules "is therefore judged by the version it would replace". `product/specs/pull-request-review.md` promises the same under "Separate reviewers", for "the reviewers and the review". The "Instructions come from `master`" paragraph in `ai/tasks/feature/review-pull-request.md` covers only "every shared file, guideline, and analysis task this task cites", and only "once Step 1 has checked out the branch". It never tells the agent to re-read the review task itself from `origin/master`. Step 8 of `ai/tasks/feature/build-a-feature.md` and Steps 6 and 9 of `ai/tasks/feature/build-a-complex-feature.md` launch `execute ./ai/tasks/feature/review-pull-request.md` with the no-install setup in `ai/guidelines/harness-delegation.md`, whose item 2 checks out the pull request's branch before the task's own steps begin. The `./` path therefore opens the branch's copy. The files the task cites before Step 1, `ai/shared/agents.md`, `ai/shared/git.md`, and `ai/shared/analysis.md`, come from the branch too. The sibling `ai/tasks/analysis/test-quality.md` closes this hole: it says "This file comes first", tells the agent to read its own file with `git show origin/master:<path>` before Step 0, and to follow that text in place of the copy it opened. The five new analysis tasks carry a similar switch for direct runs, and the brief covers them otherwise. Only the review lacks one. No automated test covers files under `ai/`, by the rule in `ai/guidelines/testing-practices.md`.

A branch can rewrite the review task to launch fewer reviewers, accept any result, or report clean, and the delegated review obeys it with push access to the branch. A reader who trusts the description or the spec believes that can't happen. A branch cut before a later rule change is also reviewed under its own old rules, so the same review behaves differently from one pull request to the next.


* The technical-debt analysis judges a project that has no guidelines of its own against Janissary's guidelines.

Severity: 4/10, Risk: 4/10

`ai/tasks/analysis/technical-debt.md` needs "the guidelines under `ai/guidelines/` that govern the changed files, starting with `code-guidelines.md`", and lists "a shape inconsistent with the surrounding code or with `ai/guidelines/`" as a finding. "Where instructions come from" in `ai/shared/analysis.md` tells every analysis task to read each guideline from `origin/master` and, when `master` has no copy, from the installation under `$janissary/`. `review-pull-request.md` puts the same fallback in every reviewer's brief. Neither separates the review's own rules from files that describe a project. `janus init` creates an empty `ai/guidelines/` directory, as `product/specs/cli.md` says, so in such a project the fallback supplies Janissary's own files, including `react-code-organization.md`, `plugins.md`, `imports-and-barrel-files.md`, and the limit in `code-guidelines.md`, which points at Janissary's ESLint configuration. `ai/tasks/analysis/test-quality.md` rules this out for its own dimension: "Only the review's own rules come from the installation, never a file that describes the project", read from `master` alone, and "When `master` has no copy, go on without it." No automated test covers files under `ai/`.

Pull requests in other projects collect findings for breaking conventions those projects never adopted. The build workflows launch a repair for each recorded finding, so the code is then reshaped to match Janissary's structure, and the two kinds of analysis task disagree about which rules apply to the same project.


* A reviewer that hangs on the harness-child route outlives the delegated review that launched it, so the finished reviewers' findings are lost.

Severity: 4/10, Risk: 4/10

The plan's requirement 13 says that when a dimension still has no complete result after its relaunches, "the review records and pushes the findings of the finished dimensions", and requirement 14 says a review with no finished dimension isn't reported as blocked. On the "Harness children" route in Step 3 of `ai/tasks/feature/review-pull-request.md`, the launch fields come from `ai/guidelines/harness-delegation.md`, which sets `timeoutMs: 3600000`, one hour, on every launch. The route changes only `memoryId`. `build-a-feature.md` and `build-a-complex-feature.md` launch the review itself with the same one-hour deadline. `launch` in `src/harness/delegation/run-service.ts` computes each deadline once, from the moment that launch is received, so a reviewer started partway through the review always expires after the review does. The guideline also forbids polling, and "Accept or relaunch each result" says to wait until every reviewer has finished or run out of attempts. A reviewer that hangs therefore settles as `timed_out` only after its caller has already timed out, and the review never reaches its first relaunch, let alone the third failure that marks a dimension unfinished. Step 3 names no shorter deadline for the reviewers and no point at which the review stops waiting.

One stuck reviewer turns a review that should have recorded four dimensions into a failed delegation with nothing pushed. The build workflow relaunches the whole review, and after repeated timeouts it stops as blocked, which is the outcome the `not reviewed` report was added to prevent.


* The verification setup offers a scratch clone with a local bare `origin`, where the pull request review steps can't run.

Severity: 3/10, Risk: 3/10

"How to verify" in the pull request description says to "run these steps once this change is on `master`, or in a scratch clone whose `origin` is a local bare repository with this change on its `master`". Happy paths 2 and 3 then run `execute ./ai/tasks/feature/review-pull-request.md <number>` for an open pull request and expect five reviewers, or three, to start. Step 0 of `ai/tasks/feature/review-pull-request.md` runs `gh pr view '<target>'` and stops when the lookup fails, and Step 1 runs `gh pr checkout <number>`. Given a bare number, `gh` finds the repository through the clone's remotes, and a local bare repository is not a GitHub remote, so the review stops at Step 0 and starts no reviewer. The direct analysis steps, such as 1, 4, and 6, do work in that clone, because `ai/shared/analysis.md` goes on when the pull request lookup fails. The description doesn't say that the scratch clone suits only those.

Someone checking this change before it merges can use only the scratch clone. They follow the setup as written, see the review stop at once, and either report a failure that isn't one or skip the two steps that exercise the main change.
