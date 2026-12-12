<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Close the remaining security bypass beside the black flag by exempting only recognised subdivision flags instead of any complete tag sequence.

Existing Issue: The rule exempts every tag character in any structurally complete tag sequence after the black flag, so an arbitrary hidden message spelled with tag characters and closed by the cancel tag passes unreported even though only specific subdivision flags are recognised emoji sequences. Severity: 5/10

Existing Risk: 5/10 - A checked instruction file can hide a full sentence after a black flag where a reviewer sees only a flag glyph, so a raw-text consumer receives invisible content that the error-severity rule is relied on to keep out.

Proposal Risk: 2/10 - A legitimate subdivision flag outside the recognised set would be reported as invisible text, a visible lint error on a clean file until that exact sequence is recognised.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "close the black-flag tag-sequence invisible-content bypass". In agent-lint/src/rules/invisible-unicode.ts, change completeTagSequenceExemptions so the tag characters after U+1F3F4 are exempt only when they decode, by subtracting U+E0000 from each tag code point, to a recognised subdivision identifier (gbeng, gbsct, or gbwls) and are contiguously followed by the cancel tag U+E007F, keeping the at-least-one-tag requirement, the per-grapheme-cluster scope, the leading-BOM handling, and the run grouping in invisibleUnicode unchanged. Every other tag sequence after the black flag, complete or not and whatever text it spells, is then reported like tag characters after any other base. In agent-lint/src/rules/invisible-unicode.test.ts keep the existing gbeng black-flag expectation passing, and add direct checks that a terminated tag sequence spelling an ordinary word after the black flag is reported once as a run at the first tag character with its code points listed, and that a recognised identifier with one extra tag character appended is likewise reported. Update the exemption wording in product/specs/agent-lint.md and agent-lint/README.md from any complete tag sequence to the recognised subdivision flags, and confirm the family ZWJ, presentation-selector, keycap, letter-attached, run-grouping, column, fence, BOM, and registry NDJSON expectations still pass unchanged through the agent-lint package test, typecheck, and lint runs.


* Address technical debt by pinning the new invisible-unicode exemption boundaries with negative tests for incomplete tag sequences and one-sided joiners and selectors.

Existing Issue: The narrowed exemption logic has no colocated tests for an incomplete tag sequence after the black flag, a zero-width joiner with an extended pictographic character on only one side, or a presentation selector after a keycap base with no following keycap mark, so those negative branches can regress silently. Severity: 3/10

Existing Risk: 3/10 - A later refactor of the exemption helpers could quietly reopen a hidden-payload path beside an emoji while the current suite stays green, because no test pins those boundaries.

Proposal Risk: 1/10 - The new tests pin only the boundaries named here, so other exemption paths could still regress unnoticed until they too are pinned.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "pin invisible-unicode exemption boundaries with negative tests". In agent-lint/src/rules/invisible-unicode.test.ts, add direct runRuleDirectly cases using unicode escapes only: a black flag followed by tag characters with no cancel tag reported once as a run at the first tag character listing those code points; a black flag immediately followed by the cancel tag reported on its own; an extended pictographic character, a zero-width joiner, and a letter with the joiner reported at its own column as U+200D; and a digit followed by U+FE0F with no keycap mark reported as U+FE0F. Leave every existing expectation, including the family, check-mark, keycap, general-emoji tag, regional-indicator tag, variation-supplement, letter-attached, run-breaking, column, fence, BOM, and registry cases, unchanged, and verify through the agent-lint package test run that the new cases produce exactly the stated columns and messages.






