<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the technical debt of re-masking the whole file for every block in the sentence check.

Existing Issue: The sentence check calls sentenceUnits with the full file text once per segmented block, and each call splits the text and runs the code and protected-span masking over the whole file again, so lint cost grows with blocks times file size instead of with file size plus block sizes. Severity: 4/10

Existing Risk: 4/10 - Linting a large instruction file with hundreds of blocks repeats whole-file masking hundreds of times, plausibly adding seconds to a repo-wide run and encouraging the rule to be disabled or timed out on the files it most needs to check.

Proposal Risk: 2/10 - The masked lines are still produced by the same masking functions and the per-block ranges and reporting order are unchanged, so the remaining hazard is a seam mistake in the shared precomputed lines that shifts a sentence position, which the existing position-pinning tests are there to catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "stop re-masking the whole file for every block in the overlong-instruction sentence check". In agent-lint/src/rules/overlong-instruction/rule.ts keep reading sentence_max_words once and keep walking each block after its block report in the same order, but compute the raw lines, code-masked lines and protected-span masked lines for file.text once per check instead of letting each sentenceUnits call recompute them; in agent-lint/src/rules/overlong-instruction/sentence-units.ts add an internal path that takes those precomputed line arrays, keeping the exported sentenceUnits signature and behavior for its existing direct tests, so blockLastLine and joinRange read the shared arrays and only scan the lines of the block being walked each time; agent-lint/src/rules/overlong-instruction/protected-spans.ts and agent-lint/src/markdown/mask-code.ts need no behavior change, with maskProtectedSpans still run once per file. Do not gate the walk on the block having reported, since a sentence over its ceiling inside an under-ceiling paragraph must still report. Verify with the agent-lint/src/rules/overlong-instruction/rule.test.ts and agent-lint/src/rules/overlong-instruction/sentence-units.test.ts suites unchanged and passing, including the fixture run whose paragraph-then-sentence order and columns must be byte-identical, and include a large multi-block fixture or benchmark note in the change description showing the masking passes no longer scale with block count.

