<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Fix the generic-instructions spec's gap rule so it no longer contradicts the listed comma phrase.

Existing Issue: The new Generic instructions spec section says any character other than spaces, tabs, or at most one line break between a phrase's words prevents a match, while the listed `write clean, maintainable code` phrase requires a comma between `clean` and `maintainable`, is reported by the rule, and is pinned by a rule test. Severity: 3/10

Existing Risk: 3/10 - An implementer trusting the spec sentence rewrites the matcher to reject comma-separated words, breaking a listed phrase the README and tests already promise.

Proposal Risk: 1/10 - The change is spec wording only and leaves code untouched, so the remaining hazard is a replacement sentence that still misdescribes a gap case, visible on a side-by-side read against the README section named in the proposal.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2528 "correct the generic-instructions spec gap rule for phrase-internal punctuation". In product/specs/agent-lint.md, amend the Generic instructions matching sentence to except punctuation that belongs to the listed phrase itself, mirroring the matching bullet in agent-lint/README.md for generic-instruction: phrase-internal punctuation such as the comma in write clean, maintainable code must appear in the text followed by whitespace, while any other character between phrase words still prevents a match. Change no code, dictionary entries, or tests, because agent-lint/src/rules/generic-instruction.ts already lists that phrase and agent-lint/src/rules/generic-instruction.test.ts already pins it, and the punctuation behavior is also pinned in agent-lint/src/markdown/phrase-matches.test.ts, so those suites are the regression check that the wording now describes the shipped behavior.






