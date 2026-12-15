<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bound the bare-URL regex so a long scheme-like token cannot stall a lint run.

Existing Issue: The new bare-URL scanner in agent-lint/src/rules/overlong-instruction/protected-spans.ts uses an unbounded scheme quantifier over the whole masked file text, so a sufficiently long run of scheme characters with no following "://" can make the scan spend quadratic backtracking time instead of skipping the token in linear time. Severity: 4/10

Existing Risk: 4/10 - The root configuration enables this rule over the whole instruction tree, so one linted file carrying a very long token outside a code span stalls every lint:agents run until it times out rather than reporting findings.

Proposal Risk: 1/10 - The scan becomes linear for ordinary tokens and the existing masking tests still pin normal URLs, while only a URL-like token with a scheme longer than the bound changes treatment.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "bound the bare-URL regex scheme scan". In agent-lint/src/rules/overlong-instruction/protected-spans.ts, bound the scheme portion of BARE_URL to the finite shape the codebase already uses for URI schemes in agent-lint/src/markdown/referenced-paths.ts (a first letter plus a bounded scheme-character run) and require the match to start at a token boundary so an over-bound scheme cannot match from its middle, keeping the trailing-punctuation rule in maskBareUrls unchanged. Add a regression case to the masking-spans group in agent-lint/src/rules/overlong-instruction/sentence-units.test.ts showing that a long scheme-character token with no "://" contributes no masked words and causes no sentence split, keep the existing bare-URL and sentence-ending-URL cases passing unchanged, and verify with the agent-lint package's test, typecheck, and lint scripts plus a check-diff run.


* Correct the pull request description's verification steps that name no code or test anchor for the exact-ceiling and hierarchy cases.

Existing Issue: The description's How to verify steps for a unit exactly at its ceiling and for a sub-bullet measured apart from its parent state exact expected output without naming the code line or test that proves it, unlike the anchored behavior examples above them. Severity: 3/10

Existing Risk: 3/10 - A verifier who runs those steps and gets different output cannot tell from the description whether the code or the step is wrong, so the check that should catch a regression instead gets waved through or re-derived expensively.

Proposal Risk: 1/10 - The change is confined to the pull request description with code and tests untouched, so the only risk is an anchor that goes stale when the named test moves.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "anchor the exact-ceiling and hierarchy verification steps in the pull request description". Edit only the pull request body: in How to verify, add an anchor to the exact-ceiling step naming the boundary tests in agent-lint/src/rules/overlong-instruction/rule.test.ts that pin at-ceiling silence for sentences, list items, and paragraphs, and add an anchor to the hierarchy step naming the parent and sub-bullet case in that same test file and, where it helps, the segmentation case in agent-lint/src/markdown/segment-blocks.test.ts. Keep every expected output word for word unchanged, since this review verified those outputs against the message and threshold code in agent-lint/src/rules/overlong-instruction/rule.ts and the sentence walk in agent-lint/src/rules/overlong-instruction/sentence-units.ts, change no code or tests, and re-check each anchor's line against the branch head when applying it.
