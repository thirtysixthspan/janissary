# Correct the how-to-verify anchor for the description-attachment test

**Complexity: 1/10** — documentation-only repair; no production lines, files, requirements, scenarios, or new units (p=1.578)

## Goal

Correct one citation in the pull request body so that the "How to verify" step that quotes the description-attachment test points at the parser test file where that test actually lives, rather than at parser source code that contains no such test. A reader following the anchor should land on the named test.

## Requirements

1. "In the pull request body, How to verify, step 1, change the anchor that cites src/question-command.ts for the quoted \"attaches a description to the option immediately before it\" test to the parser test file where that test actually lives."
2. "Leave the quoted test name, the behavior claim, the other anchor in that step, and every other section untouched."
3. "Verify by opening the corrected reference and confirming the named test is present there."

## Design decisions

- The replacement anchor is `src/question-command.test.ts:53`, the location of the `it('attaches a description to the option immediately before it', …)` declaration, replacing `src/question-command.ts:53`.
- Only the citation string changes; the quoted test name, the behavior claim, the sibling `web/src/shared/questions/QuestionPanel.test.tsx:407` anchor, and all other paragraphs stay byte-for-byte identical.
- The description correction is applied after the commit is pushed, per the workflow's Step 8 item 5, so the live description never describes unpushed work.
- No application behavior changes, so no source, test, spec, or help file is edited and no tests are introduced.

## Preserved behavior

None found — this plan changes no application behavior.

## Assumptions

1. The test `attaches a description to the option immediately before it` is declared at `src/question-command.test.ts:53` — confirmed by the `it('attaches a description to the option immediately before it', …)` declaration in `src/question-command.test.ts`.
2. The current body cites `src/question-command.ts:53` for that test — confirmed by the "How to verify" step 1 anchors in the body of PR #2257.
3. The sibling anchor `web/src/shared/questions/QuestionPanel.test.tsx:407` is correct and must remain, per the Proposal's "the other anchor in that step" clause.

## Existing functionality

None found — the repair edits only the live pull request description artifact and the branch's plan/backlog bookkeeping; no production mechanism is consumed.

## Implementation steps

1. Read the current body of the recorded PR with `gh pr view <reference> --json body` and copy it verbatim into `./temp/pr-body.md`. In the "How to verify" section, "Happy paths", step 1 ("Submit a defaulted choice"), replace only the anchor `src/question-command.ts:53` with `src/question-command.test.ts:53`, leaving the quoted test name, the behavior claim, the sibling `web/src/shared/questions/QuestionPanel.test.tsx:407` anchor, and every other paragraph unchanged. Apply it with `gh pr edit <reference> --body-file ./temp/pr-body.md`, leaving the title untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `./product/backlog/pull-request.md`, leaving every other entry byte-for-byte unchanged, and promote this plan from `./product/plans/ready/` to `./product/plans/complete/`. Commit the plan and backlog changes and push to the existing head branch. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None — this plan changes no user interface of the application; it corrects a citation in the pull request description.

## Tests

This plan changes no application behavior and introduces no code, so no tests are added. The existing `attaches a description to the option immediately before it` test at `src/question-command.test.ts:53` already covers the behavior the corrected citation points at and keeps passing unchanged.

## Out of scope

- Any change to `src/question-command.ts`, `src/question-command.test.ts`, or any other source or test file.
- Any change to functional specs under `product/specs/` or help under `help/`.
- Any other anchor in the pull request body, any other section, or the pull request title.
- Merging or closing the pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm no lint, typecheck, or test regressions. Then, as a reading-based manual check, open the edited pull request body and confirm that "How to verify" step 1 cites `src/question-command.test.ts:53` for the quoted "attaches a description to the option immediately before it" test; open `src/question-command.test.ts` at line 53 and confirm the named test is declared there; and compare the rest of the body with the original to confirm the quoted test name, the behavior claim, the sibling `web/src/shared/questions/QuestionPanel.test.tsx:407` anchor, and every other paragraph are unchanged.
