<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The pull request description never mentions that the review's report now names text that tries to instruct its reader, or that the review stops before launching reviewers when its checkout isn't at the pull request's published head.

Severity: 2/10, Risk: 2/10

Two repairs on this branch added behavior that the description leaves out. The completed plan `product/plans/complete/always-report-text-that-instructs-the-reader.md` made Step 7 of `ai/tasks/feature/review-pull-request.md` end the report's `Findings:` line with where such text is and whether its finding was `recorded`, `already on file`, or `not recorded`. It also made Step 5 close the commit body with a sentence about findings the review added itself. The completed plan `product/plans/complete/check-the-remote-head-on-every-review-route.md` made "Launch the reviewers" in Step 3 of the same task compare `HEAD` with `gh pr view <number> --json headRefOid` before the launch, and stop when they differ. The "What" section of the description covers the `not reviewed` count and the `nothing recorded — review incomplete` value, but not the note on the `Findings:` line. It says the review stops "if the pull request's remote branch has moved since the launch", but not that it can stop before the launch. Its only mention of such text is step 6 under "How to verify", which covers a direct security analysis and not the review's report. `product/specs/pull-request-review.md` describes both behaviors under "Separate reviewers" and "Unreviewed dimensions", so only the description is behind. No automated test covers files under `ai/`.

Someone who approves the change from its description doesn't learn that the report's `Findings:` line has a new ending, which anything that reads that line has to allow for. They also have no explanation for a review that reports itself as blocked before any reviewer started.


* The review's report has no value for text that tries to instruct its reader when the run stops early or a later commit has already removed that text.

Severity: 2/10, Risk: 2/10

Step 7 of `ai/tasks/feature/review-pull-request.md` says to end the `Findings:` line with what became of the finding: "`recorded`, `already on file`, or `not recorded`, which is for a review where no dimension finished or the scope holds no changes." Two other cases record nothing and fit none of the three. The first is a review that stops at "Launch the reviewers" or "Confirm the checkout" in Step 3, which writes nothing. The opening rule of the same file still requires its report to say where the text was met "even when nothing is recorded or the run stops early". The second is a `commit` or `range` review whose scope adds such text to a file and whose branch removes it in a later commit. Drop rule 4 in `ai/shared/analysis.md` drops that finding, both for the security reviewer and in "Check the findings", yet Step 7 says such text "is named every time". `product/specs/pull-request-review.md` has the same gap under "Separate reviewers". It says the text is recorded as a security finding "except when no dimension finishes or the scope has no changes", which leaves out both cases. The goal of the completed plan `product/plans/complete/always-report-text-that-instructs-the-reader.md` is that the report "always says where the text was met and what became of the finding". No automated test covers files under `ai/`.

An agent in either case has to pick a value the text rules out, or leave the note off. A reader of the report could then believe the finding is in the backlog when it isn't, or never hear that the branch carried such text.
