<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the phrase matcher's word segmentation with the generic-instruction qualifier check instead of duplicating and repeating it.

Existing Issue: The qualifier check copies the segmenter, word normalization, and gap scanning already implemented for phrase matching and re-segments the whole masked text for every qualified match, so two copies of the same word and gap rules must be kept in step by hand. Severity: 4/10

Existing Risk: 4/10 - When a word or gap rule changes in the matcher copy only, the qualifier check silently diverges and qualified generic instructions are wrongly spared or wrongly reported in ordinary lint runs, contained to this one rule's warn-level output.

Proposal Risk: 2/10 - Extracting a shared helper touches the matcher that also serves the filler-phrase rule, so a careless signature change could alter filler matches, although the existing matcher, filler, and generic suites pin those behaviors and would expose such a change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2528 "share word segmentation between the phrase matcher and the generic-instruction qualifier check". Export the word-segment list helper (normalized word, index, and end for each word-like segment) from agent-lint/src/markdown/phrase-matches.ts and import it in agent-lint/src/rules/generic-instruction.ts in place of its duplicated segmenter, normalization, and segment collection, deleting the duplicated segment code there. In the generic rule's check, segment the masked text once and pass that segment list into the qualifier check, precomputing each dictionary entry's matched word count once from its phrase instead of re-segmenting the masked text and the match text for every qualified match. Keep every dictionary phrase, qualifier set, the one-intervening-word allowance for handle errors, the punctuation qualifier for follow the style guide, the gap rule of spaces and tabs with at most one line break, all report messages, and the registry and config entries exactly as they are, reusing the matcher's gap validation if the export makes that clean. Verify with the existing suites in agent-lint/src/markdown/phrase-matches.test.ts, agent-lint/src/rules/filler-phrase.test.ts, and agent-lint/src/rules/generic-instruction.test.ts passing unchanged, since they pin the matcher contract, filler reporting through it, and the generic qualifier cases including line-break splits, blank-line rejection, and intervening-word limits, and keep agent-lint/src/rules/generic-instruction.ts within the 200-line limit.


* Fix the generic-instructions spec's gap rule so it no longer contradicts the listed comma phrase.

Existing Issue: The new Generic instructions spec section says any character other than spaces, tabs, or at most one line break between a phrase's words prevents a match, while the listed `write clean, maintainable code` phrase requires a comma between `clean` and `maintainable`, is reported by the rule, and is pinned by a rule test. Severity: 3/10

Existing Risk: 3/10 - An implementer trusting the spec sentence rewrites the matcher to reject comma-separated words, breaking a listed phrase the README and tests already promise.

Proposal Risk: 1/10 - The change is spec wording only and leaves code untouched, so the remaining hazard is a replacement sentence that still misdescribes a gap case, visible on a side-by-side read against the README section named in the proposal.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2528 "correct the generic-instructions spec gap rule for phrase-internal punctuation". In product/specs/agent-lint.md, amend the Generic instructions matching sentence to except punctuation that belongs to the listed phrase itself, mirroring the matching bullet in agent-lint/README.md for generic-instruction: phrase-internal punctuation such as the comma in write clean, maintainable code must appear in the text followed by whitespace, while any other character between phrase words still prevents a match. Change no code, dictionary entries, or tests, because agent-lint/src/rules/generic-instruction.ts already lists that phrase and agent-lint/src/rules/generic-instruction.test.ts already pins it, and the punctuation behavior is also pinned in agent-lint/src/markdown/phrase-matches.test.ts, so those suites are the regression check that the wording now describes the shipped behavior.






