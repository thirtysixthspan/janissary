# Share the batch step input guards with the batch form

**Complexity: 4/10** — ~10 added lines, 3 files, 9 requirements, 5 test scenarios, 0 new units (p=4.98)

## Goal

The batch form and the batch steps module both decide whether a choose or pick step input holds a real selection, and today the form re-derives that test inline while the steps module keeps the guard private. This plan exports the existing guards from the batch steps module and has the form and the batch step fields call them, so the shape of a step input is written in one place. Behavior does not change. The point is that a later change to a step input's shape updates the enable gate, the focus rule, and the rendering together.

## Requirements

1. The batch steps module exports the choose-input guard `isChooseInput` and the pick-input guard `isPickInput`, both currently private in `web/src/shared/questions/batch-steps.ts`.
2. The batch steps module exports `asPickQuestion`, the helper that turns a batch step into the pick question shape, currently private in the same file.
3. The selected-answer check in the batch form (`hasSelectedAnswer` in `web/src/shared/questions/BatchQuestionForm.tsx`) reports a choose step as having a selection only when its input is a choose input and its selection is not empty.
4. The same check reports a pick step as having a selection only when its input is a pick input with at least one checked label or a checked custom state.
5. The batch form contains no inline test of a step input's shape, so the `'selection' in input` and `'checked' in input` checks live only in the batch steps module.
6. The batch step fields module (`web/src/shared/questions/BatchStepFields.tsx`) builds its pick question with `asPickQuestion(step)` instead of spreading the question object with `tab: ''`.
7. A pick step that arrives with a checked label and an enabled Submit moves keyboard focus to Submit, as the focus rule in `product/specs/agent-questions.md` already states.
8. A choose step that arrives with no selection moves keyboard focus to its first radio, as the same focus rule states.
9. Every existing focus, enablement, rendering, and draft outcome is unchanged for every input the batch form can hold.

## Design decisions

- The guards stay in `batch-steps.ts` and are exported from there. That module already owns step-input logic, is 105 lines, and is the only place the input shapes are defined, so a new module would split one concern for no gain.
- `hasSelectedAnswer` stays in `BatchQuestionForm.tsx` because it is a focus-rule concern of the form. Only its predicates move to the shared guards. Moving the whole helper would mix focus policy into the step module.
- The enable gate (`isStepSubmitEnabled`) and the focus rule keep their current structure. The change is that the focus rule's shape test is the same function the gate's shape test already uses inside the module.
- Direct named imports from `./batch-steps` are used. No barrel file is added, per `ai/guidelines/imports-and-barrel-files.md`.
- The batch step fields module keeps its inline choose and pick ternaries that pick a fallback when the input is a plain string. The proposal names only the `asPickQuestion` reuse for that module, so the fallback ternaries are left as they are and noted in Out of scope.

## Preserved behavior

1. A choose step that has a selection set moves focus to Next (or Submit on the last step) and not to its first radio. Must not: focus the first radio of a choose step whose selection is already set. Pinned by the test "follows the next step kind on Next and Back but not while typing" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
2. A choose step whose custom answer is blank keeps focus on its first radio, and its Next or Submit stays disabled. Must not: move focus to the disabled advance button. Pinned by the test "focuses the first radio when a choose step arrives with an empty custom answer" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
3. A pick step over its cap keeps focus on its first checkbox, and its Submit stays disabled. Must not: move focus to the disabled Submit. Pinned by the test "focuses the first checkbox when a pick step arrives over its cap" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.

## Assumptions

1. `web/src/shared/questions/batch-steps.ts:23` declares `function isChooseInput(input: StepInput): input is ChooseInput` without an export, and `web/src/shared/questions/batch-steps.ts:27` declares `function isPickInput(input: StepInput): input is PickSelectionState` without an export.
2. `web/src/shared/questions/batch-steps.ts:19` declares `function asPickQuestion(step: PendingBatchQuestionView): PendingQuestionView` without an export.
3. `web/src/shared/questions/BatchQuestionForm.tsx:38` declares `hasSelectedAnswer`, which tests `typeof input !== 'string' && 'selection' in input && input.selection !== ''` for choose steps and `typeof input !== 'string' && 'checked' in input` with `input.checked.length > 0 || input.customChecked` for pick steps. These are the inline re-derivations the guards replace.
4. `web/src/shared/questions/BatchStepFields.tsx` contains `const pending: PendingQuestionView = { ...step, tab: '' };` in its pick case, which is the question-object spread `asPickQuestion` replaces.
5. `product/specs/agent-questions.md:76` describes the batch focus rule per step kind, and that rule is what this refactor must keep.
6. `web/src/shared/questions/BatchQuestionForm.test.tsx` has no test that focuses Submit on arrival for a pick step with a checked label, and no test that focuses the first radio on a choose step with no selection. Requirements 7 and 8 close that gap so the guard's pick and choose branches are each pinned by a focus outcome.

## Existing functionality

1. `web/src/shared/questions/batch-steps.ts` `function isChooseInput` and `function isPickInput` are the guards to export and reuse.
2. `web/src/shared/questions/batch-steps.ts` `function asPickQuestion` is the pick-question helper to export and reuse.
3. `web/src/shared/questions/pick-selection.ts` `export type PickSelectionState` is the pick input type the pick guard narrows to, already imported by the steps module.
4. `web/src/shared/questions/BatchQuestionForm.tsx` `hasSelectedAnswer` already calls the focus-rule logic, so only its predicates change.

## Implementation steps

1. In `web/src/shared/questions/batch-steps.ts`, add `export` to `asPickQuestion`, `isChooseInput`, and `isPickInput`. No other change to this module. Run `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchQuestionForm.tsx`, import `isChooseInput` and `isPickInput` from `./batch-steps` alongside the existing imports from that module. Rewrite the two branches of `hasSelectedAnswer` to return `isChooseInput(input) && input.selection !== ''` for choose steps and `isPickInput(input) && (input.checked.length > 0 || input.customChecked)` for pick steps. Keep the `ask` and `approve` branch returning false. Run `check-diff`.
3. In `web/src/shared/questions/BatchStepFields.tsx`, import `asPickQuestion` from `./batch-steps` and replace the `const pending: PendingQuestionView = { ...step, tab: '' };` line with `const pending = asPickQuestion(step);`. Remove the now-unused `PendingQuestionView` type from that file's import. Run `check-diff`.
4. Add the two focus tests listed under Tests to `web/src/shared/questions/BatchQuestionForm.test.tsx` inside the "BatchQuestionForm keyboard and focus" block. Run `check-diff`.
5. Leave `web/src/shared/questions/batch-steps.test.ts`, `web/src/shared/questions/BatchStepFields.test.tsx`, and the existing tests in `BatchQuestionForm.test.tsx` unchanged, and confirm they still pass.

## User interface

1. A batch step's rendering is unchanged: each approve, choose, and pick step shows the same controls, the same checked states, and the same cap hint.
2. Focus after the form opens and after each Next or Back is unchanged for every step kind and answer state, as `product/specs/agent-questions.md:76` describes.
3. Enter, Tab, and Shift+Tab behavior is unchanged, because the enable gate is untouched.
4. No new visible state, control, message, or key binding is added.

## Tests

1. Add "focuses Submit on arrival when a pick step has a checked label" to `web/src/shared/questions/BatchQuestionForm.test.tsx`. Single-step batch whose pick step has choices One and Two and `defaultOptions: ['One']`. Expect the Submit button to have focus on mount. Ties to Requirement 7.
2. Add "focuses the first radio when a choose step has no selection" to the same file. Single-step batch whose choose step has choices One and Two and no default. Expect the radio One to have focus on mount, with Submit disabled. Ties to Requirement 8.
3. No test is added for `asPickQuestion`, `isChooseInput`, or `isPickInput` directly, because the change does not call for one. The existing focus tests and the existing `batch-steps.test.ts` enablement tests pin their outcomes.
4. `web/src/shared/questions/batch-steps.test.ts` and `web/src/shared/questions/BatchStepFields.test.tsx` must pass without edits.

## Out of scope

1. The inline choose and pick ternaries in `BatchStepFields.tsx` that fall back to an empty selection or an initial pick state for string inputs remain as they are. They are a candidate follow-up, not part of this proposal.
2. `isStepSubmitEnabled`, `stepAnswer`, `seedStepFromDraft`, and the pick-selection module are unchanged.
3. No spec change. `product/specs/agent-questions.md:76` already states the focus behavior this refactor preserves, so no sentence there would change.
4. No help or documentation change. `help/` and `documentation/` are untouched.
5. The pick cap guard in `pick-selection.ts` is already shared and is not modified.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related web tests pass with the two new focus tests included.
2. Read `web/src/shared/questions/BatchQuestionForm.tsx` and confirm `hasSelectedAnswer` calls `isChooseInput` and `isPickInput` and contains no `'selection' in input` or `'checked' in input` text.
3. Read `web/src/shared/questions/BatchStepFields.tsx` and confirm its pick case uses `asPickQuestion(step)` and no `tab: ''` spread remains there.
4. Read `web/src/shared/questions/batch-steps.ts` and confirm `isChooseInput`, `isPickInput`, and `asPickQuestion` each carry the `export` keyword and nothing else in the module changed.
5. A failure looks like any of the three focus tests in `BatchQuestionForm.test.tsx` failing, or a grep hit for `'selection' in input` left in the form.
