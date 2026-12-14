<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a block line that is blank only after URL or number masking so the rest of the block's sentences are still counted.

Existing Issue: The range derivation stops at the first line that is blank in the protected-span-masked text, so a line holding only a bare URL or a version number ends the block even though the segmentation that opened it still includes the lines after it. Severity: 4/10

Existing Risk: 4/10 - Every sentence after such a line in the same block is never counted or reported, so the rule silently under-reports exactly the long blocks it exists to catch.

Proposal Risk: 2/10 - The range would then follow the segmentation's own blank test exactly, but the joined text still comes from a second masking pass, so a future change to either mask must keep the two views in sync.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "derive the sentence range's blank test from the code-masked lines the block segmentation uses". In agent-lint/src/rules/overlong-instruction/sentence-units.ts, blockLastLine decides the block's last line from the lines produced by maskProtectedSpans, and that mask blanks a line holding only a bare URL or only a decimal or version string; agent-lint/src/markdown/segment-blocks.ts, which opened the block, masks only code, so those lines stay inside the block and sentenceUnits is called once with the block's first line and can never return the sentences after them. Compute the code-masked lines with maskCode(text).split('\n') for blockLastLine's blank test, keep maskProtectedSpans for joinRange and the word counts, and leave the existing code-span-only case pinned in agent-lint/src/rules/overlong-instruction/sentence-units.test.ts unchanged because maskCode blanks that line too. Add tests there for a block continuing through a bare-URL-only line and a version-only line, asserting the sentences after each are returned.


* Handle blockquoted continuation lines by stripping their markers before joining so a sentence ending one line still breaks before the next.

Existing Issue: Later lines are joined from their first non-blank character, so a blockquote's `>` marker stays in the joined text and terminal punctuation followed by it is not recognized as a sentence break. Severity: 3/10

Existing Risk: 3/10 - Two sentences on separate lines of a blockquote are counted as one unit, inflating its word count and inviting a false overlong-sentence report on blockquoted instructions.

Proposal Risk: 1/10 - Slicing every line with contentStart matches what segmentBlocks already collects, so the only cost is that a continuation line beginning with a checkbox-like token would be trimmed just as segmentation already trims it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2547 "strip blockquote markers from continuation lines when joining a block's sentence text". In agent-lint/src/rules/overlong-instruction/sentence-units.ts, joinRange slices the opening line at the leading blank count plus contentStart but every later line at the leading blank count alone, so a continuation line such as "> Second sentence." contributes its ">" to the joined text; isBreak then sees ">" where it requires a capital, quote, or digit after the preceding period and refuses to split, while agent-lint/src/markdown/segment-blocks.ts applies contentStart to every line it collects. Use the same lead plus contentStart(rawLine.slice(lead)) slice for every line; masked-span width is preserved because a masked code span at line start has a non-blank raw first character, the backtick, for which contentStart returns zero. Add a test in agent-lint/src/rules/overlong-instruction/sentence-units.test.ts that two sentences on separate blockquote lines produce two units at the expected columns, and keep the existing blockquoted heading and table continuation case passing.
