<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Close a security bypass in the invisible-unicode rule by reporting hidden tag and variation-selector payloads attached to an emoji instead of exempting the whole grapheme cluster.

Existing Issue: The rule skips every invisible code point in a grapheme cluster containing an extended pictographic character, a regional indicator, or a keycap mark, so Unicode tag characters and variation-supplement selectors appended to any emoji pass unreported even though valid emoji sequences need only specific code points in specific positions. Severity: 6/10

Existing Risk: 5/10 - A file offered for review can hide tag-encoded text immediately after an emoji and pass the error-severity lint cleanly, so a reader or agent consuming the raw instruction file can receive invisible content that the rule exists to keep out while reviewers see no violation.

Proposal Risk: 2/10 - Narrowing the exemption could flag a legitimate but unanticipated emoji sequence as invisible text, producing a visible lint error on a clean file until that sequence is added to the exemption list.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "close the emoji-cluster invisible-content bypass". In agent-lint/src/rules/invisible-unicode.ts, replace the cluster-wide skip in hasEmoji and reportableHits with a per-code-point exemption decision inside reportableHits that keeps the leading-BOM handling and the run grouping in invisibleUnicode unchanged: exempt a presentation selector only when it immediately follows an extended pictographic character in the same cluster or sits between a keycap base and its combining keycap mark, exempt a zero-width joiner only when an extended pictographic character precedes it in the cluster and another follows it, exempt tag characters only as a complete tag sequence following the black flag character and ending with the cancel tag, and exempt the combining keycap mark only after a digit, number sign, or asterisk with an optional presentation selector between them, so other extended-pictographic-adjacent invisible code points such as tag letters after a general emoji or regional indicator and variation-supplement selectors after an emoji are reported as hits. In agent-lint/src/rules/invisible-unicode.test.ts, keep the existing family ZWJ sequence, check-mark presentation selector, keycap, letter-attached joiner and selector, run grouping, fence, column, BOM, and registry NDJSON expectations passing, replace the regional-indicator tag expectation with a black-flag tag-sequence flag expectation, and add direct checks that tag characters after a general emoji and after a regional indicator and a variation-supplement selector after an emoji are each reported once as a run at the first such character. Update the invisible-unicode exemption paragraphs in product/specs/agent-lint.md and agent-lint/README.md to describe the narrowed sequences rather than any cluster containing an emoji-like character, and verify with the agent-lint package test, typecheck, and lint runs that every currently passing emoji example in the test file still passes or is deliberately changed by those new expectations.
