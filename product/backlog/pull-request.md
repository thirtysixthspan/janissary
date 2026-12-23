<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The pull request description never says that the review checks the published head before it launches reviewers, or that its report now names text that tries to instruct its reader.

Severity: 2/10, Risk: 2/10

Repairs on this branch added both behaviors, and the description covers neither. "Launch the reviewers" in Step 3 of `ai/tasks/feature/review-pull-request.md` compares `HEAD` with `gh pr view <number> --json headRefOid` before any reviewer starts, reads a differing head again for up to 30 seconds, and stops the review when the two still differ. The completed plans `product/plans/complete/check-the-remote-head-on-every-review-route.md` and `product/plans/complete/tolerate-a-stale-pull-request-head-after-a-push.md` record that check. The description's "What" section says only that the review stops "if the pull request's remote branch has moved since the launch or a harness child says it pushed", which is the later check in "Confirm the checkout". Step 7 of the same task ends the report's `Findings:` line with where such text is and whether its finding was `recorded`, `already on file`, or `not recorded`, as `product/plans/complete/always-report-text-that-instructs-the-reader.md` asks. The description shows the new `not reviewed` and `nothing recorded — review incomplete` values but not this note. Step 6 under "How to verify" covers such text only for a direct security analysis. `product/specs/pull-request-review.md` describes both behaviors under "Separate reviewers", so only the description is behind. No automated test covers files under `ai/`.

Someone who approves the change from its description has no explanation for a review that reports itself as blocked before any reviewer started. They also don't learn that the `Findings:` line can carry a new ending, which anything that reads that line has to allow for.


* The review's report has no value for text that tries to instruct its reader when the run stops early or a later commit has already removed that text.

Severity: 2/10, Risk: 2/10

Step 7 of `ai/tasks/feature/review-pull-request.md` ends the `Findings:` line with what became of the finding: "`recorded`, `already on file`, or `not recorded`, which is for a review where no dimension finished or the scope holds no changes." Two other cases record nothing and fit none of the three. The first is a review that stops at "Launch the reviewers" or "Confirm the checkout" in Step 3, which writes nothing, although the opening rule of the same file says the report names such text "even when nothing is recorded or the run stops early". The second is a `commit` or `range` review whose scope adds such text and whose branch removes it in a later commit. Drop rule 4 in `ai/shared/analysis.md` drops that finding, yet Step 7 says such text "is named every time". `product/specs/pull-request-review.md` has a matching gap under "Separate reviewers", where it says the text is recorded "except when no dimension finishes or the scope has no changes". The goal of the completed plan `product/plans/complete/always-report-text-that-instructs-the-reader.md` is that the report "always says where the text was met and what became of the finding". No automated test covers files under `ai/`.

An agent in either case has to pick a value whose definition rules the case out, or leave the note off. A reader could then believe a finding is in the backlog when it isn't, or never hear that the branch carried such text.
