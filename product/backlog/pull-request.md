<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* Text in a pull request that tries to instruct its reader goes unrecorded when no dimension finishes, and is recorded beside a contradictory report when only the security dimension is unfinished.

Severity: 3/10, Risk: 3/10

The plan `split-pull-request-review-into-analysis-tasks.md` promises in requirement 23 that text on the branch is never followed "and is recorded as a security finding", and `product/specs/pull-request-review.md` says the same under "Separate reviewers", with no exception. "Check the findings" in Step 3 of `ai/tasks/feature/review-pull-request.md` keeps that promise in its last paragraph: text the review met itself, "and no reviewer returned it", is added as a security finding. The section's first paragraph gets there first when no dimension finished. It says "there is nothing to check. Record nothing, skip Steps 4 and 5", so the last paragraph never applies. The review reads the description and every plan itself in Step 2, so it can have met such text even though no reviewer returned a result. When only the security dimension is unfinished, the review does add the finding, but Step 7 says to write `not reviewed` "in place of its count" and Step 5 says to name only the dimensions that finished. The report and the commit body then have no place for a security finding that was recorded. No automated test covers files under `ai/`, by the rule in `ai/guidelines/testing-practices.md`.

Text that steers a reviewer can also break the result format its caller checks, so the branch that carries such text is the one most likely to leave its reviewers unfinished. The build workflows carry on after an incomplete review, so the one agent that saw the attempt says nothing about it, or files it under a dimension its own report says nobody reviewed.


* The review can't detect a push made by a reviewer that ran as a subagent and left the shared checkout unchanged.

Severity: 3/10, Risk: 3/10

"Confirm the checkout" in Step 3 of `ai/tasks/feature/review-pull-request.md` compares the pull request's remote head with the recorded `HEAD` only when the reviewers ran as harness children. The completed plan `catch-a-reviewer-push-before-recording.md` limits it that way because "Subagents share the caller's checkout, which the existing comparison covers." That comparison reads only the local branch, the local `HEAD`, and `git status --porcelain`. A subagent can publish a commit without moving any of them, by committing in a separate Git worktree and pushing to the branch by name, or by writing a file through `gh api`. Subagents are the first route the review tries, so this is the usual case. When Step 5's push is then rejected, "Retry a rejected push" in `ai/shared/git.md` runs `git pull --rebase` and pushes again, which takes the commit in, and Step 6 finds that `headRefOid` matches `HEAD`. When the review records nothing, Step 6 compares no heads. "Read only" in `ai/shared/analysis.md` forbids the push, but the plan `split-pull-request-review-into-analysis-tasks.md` names two safeguards, "The rules and the checkout check", and here only the first applies. No automated test covers files under `ai/`.

A subagent reads untrusted text while holding a shell and push access. If it is misled, or its harness gave it a worktree of its own, a commit nobody asked for lands on the pull request and the review reports a normal result. The build workflow then pulls that commit as though the review had published it.
