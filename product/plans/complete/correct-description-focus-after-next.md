# Correct the pull request description's focus claim after Next in the batch choose example

**Complexity: 1/10** — 0 production lines, 0 files, 4 requirements, 1 scenario (p=2.97)

## Goal

The pull request description's batch choose example says that after typing `hotfix` into **Type your own answer** and pressing **Next**, the caret sits in that step's typed-answer field. The form does not do that. **Next** saves the draft and moves focus to the next step's first control, so the typed-answer field loses focus. This plan corrects the one result line in the description that makes the false claim. It changes no application behavior, and it matters because a reviewer checking the interaction by hand would expect focus to stay on the step just left.

## Requirements

1. The result line under the choose example's input steps says that **Next** saves the draft carrying `{"release":"hotfix"}` and moves focus to the next step's first control, quoting the work item's Proposal: "pressing Next saves the draft and moves focus to the next step's first control".
2. The corrected result line no longer says the caret sits in the typed-answer field after **Next**.
3. The corrected result line cites the focus rule and the test that pins it, so a reader can check the claim.
4. Every other paragraph, heading, and line of the pull request description stays exactly as it was, and the pull request title is not touched.

## Design decisions

- The form is the source of truth and its behavior does not change. Only the description's claim changes, as the backlog entry's Proposal states ("The form's behaviour does not change; only the description's claim does.").
- The corrected line describes the focus rule as the form implements it, based on the step kind that receives focus, which is the premise the Assumptions section anchors.

## Preserved behavior

1. After **Next** on a choose step with a typed custom answer, the form saves the draft and moves focus to the next step's first control. Negative assertion: focus must not stay on the typed-answer field or on the step just left. Existing test: "follows the next step kind on Next and Back but not while typing" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.

## Assumptions

1. The focus effect runs on each step key change and focuses the control of the step now shown, anchored at `web/src/shared/questions/BatchQuestionForm.tsx:69` with the quoted identifier `focusedForRef` and the `stepKey` dependency.
2. The typed custom answer becomes the step's saved answer, anchored at `web/src/shared/questions/batch-steps.ts:39` with `chooseAnswer`, which returns `input.customText.trim()` when `CUSTOM_ANSWER_LABEL` is selected.
3. **Next** sends `updateQuestionDraft` with the answers and then moves to the following step, anchored at `web/src/shared/questions/BatchQuestionForm.tsx:95` with `advance`.

## Existing functionality

1. The `advance` function in `web/src/shared/questions/BatchQuestionForm.tsx:95` already saves the draft and moves the step, so the description needs no code.
2. The focus test "follows the next step kind on Next and Back but not while typing" in `web/src/shared/questions/BatchQuestionForm.test.tsx:295` already pins where focus lands after **Next**.

## Implementation steps

1. No source, test, spec, or help file changes. The only repository changes are this plan file's promotion and the removal of the resolved entry from `./product/backlog/pull-request.md`, which the task file's Step 7 performs.
2. After the push in Step 8 of the task file, replace the bracketed result line in the description's batch choose example with: `[ Next saves the draft carrying {"release":"hotfix"} and moves focus to the next step's first control, so the caret leaves the typed-answer field ]`. Add two anchor comment lines under the example's existing `#   Anchors:` block that cite `web/src/shared/questions/BatchQuestionForm.tsx:69` to `:84` and the test "follows the next step kind on Next and Back but not while typing". The edit is applied with `gh pr edit 2279 --body-file ./temp/pr-body.md` after the body is read with `gh pr view 2279 --json body`.
3. Run `$janissary/scripts/run.mjs check-diff` once after the change set is staged. It has no code to check, so it is expected to pass with nothing to lint, typecheck, or test.

## User interface

None. The change touches no rendered surface. The pull request description is the only text changed, and it is not part of the application.

## Tests

None. The plan changes no application behavior and introduces no code, so no tests are added. The existing test named under Preserved behavior is the check that the corrected claim matches the code, and it must keep passing unchanged.

## Out of scope

- Any change to `web/src/shared/questions/BatchQuestionForm.tsx`, `web/src/shared/questions/BatchQuestionForm.test.tsx`, or the other batch files. The form's behavior is correct as it stands.
- Any other paragraph of the pull request description, including its title, its "How to verify" steps, and its other examples.
- The other entries in `./product/backlog/pull-request.md`, which stay byte-for-byte unchanged.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, which the task file forbids this repair from editing.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It is expected to pass with no code change, but it proves only that there is no regression, so the manual checks below carry the real proof.

Reading-based check: open `web/src/shared/questions/BatchQuestionForm.tsx` lines 69 to 84 and confirm that the focus effect runs when `stepKey` changes and focuses the first control of the step now shown. Then open `web/src/shared/questions/BatchQuestionForm.test.tsx` lines 295 to 316 and confirm the test expects the `Answer` field of the ask step to have focus after **Next**. A failure would be the test expecting focus to stay on the step just left.

Description check: run `gh pr view 2279 --json body --jq .body` after the edit. The bracketed line under the choose example should read as the Implementation steps state, the two new anchor lines should be present, and no other line should differ from the body read before the edit. A failure would be any remaining sentence saying the caret sits in the typed-answer field after **Next**, or any other paragraph that changed.
