# Qualify the pull request description's focus claim after Next by step kind and answer state

**Complexity: 1/10** — 0 production lines, 0 files, 4 requirements, 2 scenarios (p=3.12)

## Goal

The pull request description says in two places that **Next** moves focus to the next step's first control. The focus rule in the batch form does something narrower: a `choose` or `pick` step that already has a selection receives focus on **Next** (or **Submit** on the last step) when that button is enabled, and only otherwise does focus go to the step's first radio or checkbox. This plan qualifies the description's sentence so a reviewer who checks the typed-answer example by hand finds the same focus the form moves to. It changes no application behavior. It matters because the unqualified sentence makes the example look unverified when focus lands on **Next** in a step that has a saved answer.

## Requirements

1. The bracketed result line under the batch choose example's custom-answer input states that **Next** moves focus to the next step's first control, or to **Next** (**Submit** on the last step) when that step already has a selection, quoting the work item: "Next moves focus to the next step's first control, or to Next when that step already has an answer".
2. The qualified sentence names the enabled condition, so a reader does not expect focus on a disabled **Next** button.
3. Every other paragraph, heading, line, and example of the pull request description stays exactly as the author wrote it, and the pull request title is not touched.
4. The specification `product/specs/agent-questions.md` already states the qualified rule at its focus sentence, so it is left unchanged, and no source, test, or help file changes.

## Design decisions

- The focus effect in `web/src/shared/questions/BatchQuestionForm.tsx` is the source of truth and does not change. Only the description's sentence changes, as the backlog entry's Proposal states.
- The qualified sentence describes the rule on the step kind and selection state the form implements, using the same premise as the existing spec sentence, so the description and the spec agree.

## Preserved behavior

1. After **Next** onto a `choose` step with no selection, focus lands on the step's first radio and **Next** stays disabled. Negative assertion: focus must not land on the disabled **Next** button. Existing test: "focuses the first radio when a choose step has no selection" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
2. After **Next** onto a `choose` step whose default is selected, focus lands on **Next**, and after **Next** onto an `ask` step focus lands on its text field. Negative assertion: focus must not stay on the step just left and must not land on the first radio of a step that has a selection. Existing test: "follows the next step kind on Next and Back but not while typing" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.

## Assumptions

1. The focus effect runs once per step key and picks the control of the step now shown, with the selection branch at `web/src/shared/questions/BatchQuestionForm.tsx:74` testing the quoted expression `hasSelection && enabled`.
2. The `choose` and `pick` branches fall back to the first radio or the first checkbox at `web/src/shared/questions/BatchQuestionForm.tsx:77` through the quoted selector `input[type="radio"]` or `input[type="checkbox"]`, when the selection branch does not apply.
3. The spec sentence at `product/specs/agent-questions.md:76` already reads "when a default or saved answer is selected and that button is enabled, and its first option otherwise", matching the focus effect at `web/src/shared/questions/BatchQuestionForm.tsx:74`.

## Existing functionality

1. The focus effect in `web/src/shared/questions/BatchQuestionForm.tsx:65` already moves focus to the step's control on each step change, so the description needs no code.
2. The `hasSelectedAnswer` helper in `web/src/shared/questions/BatchQuestionForm.tsx:40` already decides whether a step has a selection, so the description can name that condition without new logic.
3. The spec sentence `product/specs/agent-questions.md:76` already states the qualified rule.

## Implementation steps

1. No source, test, spec, or help file changes. The repository changes are this plan file's promotion and the removal of the resolved entry from `./product/backlog/pull-request.md`, which leaves the file at its comment-and-heading skeleton.
2. After the push in Step 8 of the task file, read the current body with `gh pr view 2279 --json body`, then replace the bracketed result line under the batch choose example, and only that line, with a qualified version: `[ Next saves the draft carrying {"release":"hotfix"} and moves focus to the next step's first control, or to Next or Submit when that step already has a selection and the button is enabled, so the caret leaves the typed-answer field ]`. Write the full revised body to `./temp/pr-body.md` and apply it with `gh pr edit 2279 --body-file ./temp/pr-body.md`.
3. Run `$janissary/scripts/run.mjs check-diff` once the change set is staged. It has no code to check, so it is expected to report nothing to lint, typecheck, or test.

## User interface

None. The change touches no rendered surface. The pull request description is the only text changed, and it is not part of the application.

## Tests

None. The plan changes no application behavior and introduces no code, so no tests are added. The two existing tests named under Preserved behavior are the check that the qualified claim matches the code, and they must keep passing unchanged.

## Out of scope

- Any change to `web/src/shared/questions/BatchQuestionForm.tsx`, its tests, or the other batch files. The form's behavior is correct as it stands.
- The "Focus after Next" anchor line in the description, which points at the focus effect and test by path and does not claim that focus moves to the first control. Its line range is not corrected here.
- Any other paragraph of the pull request description, including its title, its "How to verify" steps, and its other examples.
- The other entries in `./product/backlog/pull-request.md`. This entry is the only one in the file, so no other entry is touched.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, which the task file forbids this repair from editing.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It is expected to pass with no code change, but it proves only that there is no regression, so the reading and description checks below carry the real proof.

Reading-based check: open `web/src/shared/questions/BatchQuestionForm.tsx` lines 65 to 80 and confirm that the focus effect focuses the Answer field for `ask`, the first radio for `approve`, Next or Submit only when `hasSelection && enabled`, and otherwise the first radio or checkbox. Then open `web/src/shared/questions/BatchQuestionForm.test.tsx` around the test "focuses the first radio when a choose step has no selection" and confirm it expects the first radio and a disabled Next. A failure would be the code focusing Next on a step with no selection, or the sentence still stating focus always lands on the next step's first control.

Description check: run `gh pr view 2279 --json body --jq .body` after the edit. The bracketed line under the choose example should name both cases and the enabled condition, and no other line should differ from the body read before the edit. A failure would be the unqualified sentence still present, or any other paragraph that changed.
