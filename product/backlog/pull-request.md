<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The review can't detect a push made by a reviewer that ran as a subagent and left the shared checkout unchanged.

Severity: 3/10, Risk: 3/10

"Confirm the checkout" in Step 3 of `ai/tasks/feature/review-pull-request.md` compares the pull request's remote head with the recorded `HEAD` only when the reviewers ran as harness children. The completed plan `catch-a-reviewer-push-before-recording.md` limits it that way because "Subagents share the caller's checkout, which the existing comparison covers." That comparison reads only the local branch, the local `HEAD`, and `git status --porcelain`. A subagent can publish a commit without moving any of them, by committing in a separate Git worktree and pushing to the branch by name, or by writing a file through `gh api`. Subagents are the first route the review tries, so this is the usual case. When Step 5's push is then rejected, "Retry a rejected push" in `ai/shared/git.md` runs `git pull --rebase` and pushes again, which takes the commit in, and Step 6 finds that `headRefOid` matches `HEAD`. When the review records nothing, Step 6 compares no heads. "Read only" in `ai/shared/analysis.md` forbids the push, but the plan `split-pull-request-review-into-analysis-tasks.md` names two safeguards, "The rules and the checkout check", and here only the first applies. No automated test covers files under `ai/`.

A subagent reads untrusted text while holding a shell and push access. If it is misled, or its harness gave it a worktree of its own, a commit nobody asked for lands on the pull request and the review reports a normal result. The build workflow then pulls that commit as though the review had published it.
