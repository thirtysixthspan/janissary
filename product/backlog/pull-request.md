<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Address technical debt by pinning the new invisible-unicode exemption boundaries with negative tests for incomplete tag sequences and one-sided joiners and selectors.

Existing Issue: The narrowed exemption logic has no colocated tests for an incomplete tag sequence after the black flag, a zero-width joiner with an extended pictographic character on only one side, or a presentation selector after a keycap base with no following keycap mark, so those negative branches can regress silently. Severity: 3/10

Existing Risk: 3/10 - A later refactor of the exemption helpers could quietly reopen a hidden-payload path beside an emoji while the current suite stays green, because no test pins those boundaries.

Proposal Risk: 1/10 - The new tests pin only the boundaries named here, so other exemption paths could still regress unnoticed until they too are pinned.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "pin invisible-unicode exemption boundaries with negative tests". In agent-lint/src/rules/invisible-unicode.test.ts, add direct runRuleDirectly cases using unicode escapes only: a black flag followed by tag characters with no cancel tag reported once as a run at the first tag character listing those code points; a black flag immediately followed by the cancel tag reported on its own; an extended pictographic character, a zero-width joiner, and a letter with the joiner reported at its own column as U+200D; and a digit followed by U+FE0F with no keycap mark reported as U+FE0F. Leave every existing expectation, including the family, check-mark, keycap, general-emoji tag, regional-indicator tag, variation-supplement, letter-attached, run-breaking, column, fence, BOM, and registry cases, unchanged, and verify through the agent-lint package test run that the new cases produce exactly the stated columns and messages.






