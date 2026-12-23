<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The review's check that its reviewers changed nothing can't detect a harness-child reviewer that pushed to the pull request's branch.

Severity: 4/10, Risk: 4/10

"Confirm the checkout" in Step 3 of `ai/tasks/feature/review-pull-request.md` is the guard behind the rule that reviewers change nothing. It compares the local branch, the local `HEAD`, and `git status --porcelain` with what the review recorded before the launch. That works for subagents, which share the checkout. On the "Harness children" route each reviewer works in its own clone of `origin`, as `ai/guidelines/harness-delegation.md` says, so nothing it does can alter the caller's checkout and the check always passes. The only trace such a reviewer can leave is a push to the remote branch, and no step looks for one. The route tells the child "to push nothing", but "Accept or relaunch each result" never reads the envelope's `Pushed:` or `Head SHA:` lines and never compares the remote head with the launch head. When Step 5's own push is then rejected, it follows "Retry a rejected push" in `ai/shared/git.md`, which runs `git pull --rebase` and pushes again, so the child's commit is accepted without a word. Step 6 then finds that `headRefOid` matches `HEAD`. When the review records nothing, Step 6 doesn't compare the heads at all. The completed plan `split-pull-request-review-into-analysis-tasks.md` rules out sandboxes for reviewers because "The rules and the checkout check are the safeguard", and on this route the second half of that safeguard is missing. No automated test covers files under `ai/`, by the rule in `ai/guidelines/testing-practices.md`.

A reviewer reads untrusted text while holding a shell and push access. If one is misled or simply makes a mistake, its commit lands on the pull request, and the review reports a normal result. The build workflow then pulls that commit as though the review had published it, and code nobody asked for or reviewed can reach the merge.


* The pull request description says instructions fall back to the Janissary installation whenever `master` has no copy, which is no longer true for guidelines that describe the project.

Severity: 3/10, Risk: 2/10

The "What" section of the description says "Instructions come from `master`, or from the Janissary installation when `master` has no copy." A later repair on this branch narrowed that rule. "Where instructions come from" in `ai/shared/analysis.md` now says "Only the review's own rules come from the installation, never a guideline that describes a project", and tells a reviewer to go on without such a guideline when `master` lacks it. `ai/tasks/analysis/technical-debt.md`, the "Instructions come from `master`" paragraph and the brief in `ai/tasks/feature/review-pull-request.md`, and "Separate reviewers" in `product/specs/pull-request-review.md` all follow the narrower rule. The completed plan `judge-debt-by-the-projects-own-guidelines.md` records the change as intended, so the description is what is wrong and not the tasks.

A reader who relies on the description believes that a project without guidelines is held to Janissary's file-size limit, structure, and test placement, which is the behavior the repair removed. They may reject the change for it, or later restore the wider fallback as the documented intent.


* The pull request description never mentions the twelve-minute limit on harness-child reviewers or the new rule that a delegated review reads its task from `master`.

Severity: 2/10, Risk: 2/10

Two behaviors added by repairs on this branch are missing from the description. The "Harness children" route in Step 3 of `ai/tasks/feature/review-pull-request.md` sets `timeoutMs: 720000`, twelve minutes, on every launch and relaunch, and "Use this guideline as a fallback" in `ai/guidelines/harness-delegation.md` requires a shorter deadline from any fallback playbook that can itself run as a delegated child. The description says only that "A reviewer that fails is relaunched at most twice" and that the review uses "harness children when it doesn't" have subagents. The same guideline also gains the paragraph "A review child reads its task from `master`", which changes what every caller puts in a delegated review's `context`. The description credits the guideline with one addition, "a rule that lets a playbook use it as a fallback without adopting all of it". `product/specs/pull-request-review.md` describes both behaviors, and the completed plans `end-hung-reviewers-before-the-review.md` and `run-pull-request-review-from-master.md` record them.

Whoever approves the change from its description doesn't learn that a reviewer still working after twelve minutes is stopped and its partial findings dropped, or that callers of a delegated review have a new duty. When a dimension later shows as `not reviewed`, nothing in the pull request's own account points to the limit.
