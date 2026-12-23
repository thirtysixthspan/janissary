<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The pull request description never mentions the twelve-minute limit on harness-child reviewers or the new rule that a delegated review reads its task from `master`.

Severity: 2/10, Risk: 2/10

Two behaviors added by repairs on this branch are missing from the description. The "Harness children" route in Step 3 of `ai/tasks/feature/review-pull-request.md` sets `timeoutMs: 720000`, twelve minutes, on every launch and relaunch, and "Use this guideline as a fallback" in `ai/guidelines/harness-delegation.md` requires a shorter deadline from any fallback playbook that can itself run as a delegated child. The description says only that "A reviewer that fails is relaunched at most twice" and that the review uses "harness children when it doesn't" have subagents. The same guideline also gains the paragraph "A review child reads its task from `master`", which changes what every caller puts in a delegated review's `context`. The description credits the guideline with one addition, "a rule that lets a playbook use it as a fallback without adopting all of it". `product/specs/pull-request-review.md` describes both behaviors, and the completed plans `end-hung-reviewers-before-the-review.md` and `run-pull-request-review-from-master.md` record them.

Whoever approves the change from its description doesn't learn that a reviewer still working after twelve minutes is stopped and its partial findings dropped, or that callers of a delegated review have a new duty. When a dimension later shows as `not reviewed`, nothing in the pull request's own account points to the limit.
