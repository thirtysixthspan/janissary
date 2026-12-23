<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The verification setup offers a scratch clone with a local bare `origin`, where the pull request review steps can't run.

Severity: 3/10, Risk: 3/10

"How to verify" in the pull request description says to "run these steps once this change is on `master`, or in a scratch clone whose `origin` is a local bare repository with this change on its `master`". Happy paths 2 and 3 then run `execute ./ai/tasks/feature/review-pull-request.md <number>` for an open pull request and expect five reviewers, or three, to start. Step 0 of `ai/tasks/feature/review-pull-request.md` runs `gh pr view '<target>'` and stops when the lookup fails, and Step 1 runs `gh pr checkout <number>`. Given a bare number, `gh` finds the repository through the clone's remotes, and a local bare repository is not a GitHub remote, so the review stops at Step 0 and starts no reviewer. The direct analysis steps, such as 1, 4, and 6, do work in that clone, because `ai/shared/analysis.md` goes on when the pull request lookup fails. The description doesn't say that the scratch clone suits only those.

Someone checking this change before it merges can use only the scratch clone. They follow the setup as written, see the review stop at once, and either report a failure that isn't one or skip the two steps that exercise the main change.
