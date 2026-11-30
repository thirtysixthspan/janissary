# Select the custom radio when typing a batch choose answer

**Complexity: 2/10** — ~2 added lines in 1 production file, 3 requirements, 2 test scenarios (p=3.50)

## Goal

A batch `choose` step renders the same typed-answer field as a single choice question, but typing into it currently leaves the radio selection unchanged, so the typed answer is ignored when the step is submitted. The fix makes the batch handler select the reserved custom alternative on typing, matching the single-question form, so the typed text is what the step submits.

## Requirements

1. "Make typing a custom answer select the custom radio in batch choose steps." Typing into the batch step's typed-answer field sets the step input's `selection` to `CUSTOM_ANSWER_LABEL`.
2. "change the onCustomTextChange callback passed to ChoiceFieldset so it sets both selection: CUSTOM_ANSWER_LABEL ... and the new customText, instead of spreading only customText." The same change keeps the typed text in the step input's `customText`.
3. "assert that stepAnswer from web/src/shared/questions/batch-steps.ts returns the typed text for that input." The answer assembled for that step is the typed text.

## Design decisions

- Mirror the single choice form's handler rather than inventing a new rule: `web/src/shared/questions/ChoiceQuestionForm.tsx:71` already sets both the text and the reserved selection on `onCustomTextChange`.
- Import `CUSTOM_ANSWER_LABEL` from `@shared/shared/question-choice`, the same source `ChoiceQuestionForm.tsx:3` and `ChoiceFieldset.tsx:3` use; never hard-code the label.
- Leave `ChoiceFieldset` presentational: it keeps forwarding text changes through `onCustomTextChange`, and the batch component owns the mapping from that text to the step input.
- Leave `web/src/shared/questions/batch-steps.ts` unchanged: `chooseAnswer` at `:36` already returns the trimmed `customText` whenever `selection` is the reserved label, so no answer-assembly change is needed.
- Keep the change inside the presentational component; no new state, module, or protocol call.

## Preserved behavior

1. The single choice form keeps selecting the custom alternative when its text field is typed into and keeps Submit enabled. Negative assertion: typing must not leave a previously selected radio checked or disable Submit. Test that pins it: `web/src/shared/questions/QuestionPanel.test.tsx` "selects the custom alternative when its text field is typed into".
2. A batch choose step keeps rendering its radios, descriptions, and typed-answer row. Negative assertion: the fix must not remove the row, hard-code the label, or move selection state into the fieldset. Test that pins it: `web/src/shared/questions/BatchStepFields.test.tsx` "renders a choose step with descriptions and the typed-answer row".

## Assumptions

1. The batch choose handler currently updates only the typed text: `web/src/shared/questions/BatchStepFields.tsx:67` `onCustomTextChange={(text) => { onInputChange({ ...choose, customText: text }); }}`.
2. The single form already selects on typing: `web/src/shared/questions/ChoiceQuestionForm.tsx:71` `onCustomTextChange={(text) => { setCustomText(text); setSelection(CUSTOM_ANSWER_LABEL); }}`.
3. The reserved label is shared, not a local literal: `src/shared/question-choice.ts:7` `export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`.
4. The pure answer helper keys off the reserved selection: `web/src/shared/questions/batch-steps.ts:37` `input.selection === CUSTOM_ANSWER_LABEL ? input.customText.trim() : input.selection`.
5. The fieldset forwards text without deciding selection: `web/src/shared/questions/ChoiceFieldset.tsx:76` `onChange={(event) => { onCustomTextChange?.(event.target.value); }}`.

## Existing functionality

1. The single-form custom-text handler that sets both state pieces: `web/src/shared/questions/ChoiceQuestionForm.tsx:71` `onCustomTextChange`.
2. The shared reserved typed-answer label: `src/shared/question-choice.ts:7` `export const CUSTOM_ANSWER_LABEL`.
3. The presentational choice fieldset and its text callback: `web/src/shared/questions/ChoiceFieldset.tsx:15` `onCustomTextChange?: (text: string) => void;`.
4. The pure choose-answer helper that turns the reserved selection into typed text: `web/src/shared/questions/batch-steps.ts:36` `chooseAnswer`.
5. The colocated batch-step component test harness: `web/src/shared/questions/BatchStepFields.test.tsx:22` `renderFields`.

## Implementation steps

1. In `web/src/shared/questions/BatchStepFields.tsx`, add an import of `CUSTOM_ANSWER_LABEL` from `@shared/shared/question-choice` alongside the existing imports, matching `ChoiceQuestionForm.tsx:3`. In the `choose` case, change the `onCustomTextChange` callback so the input passed to `onInputChange` sets `selection` to `CUSTOM_ANSWER_LABEL` together with the new `customText`, preserving the other fields of the current `choose` input through the existing spread. Change nothing in `ChoiceFieldset.tsx` or `ChoiceQuestionForm.tsx`. Relative imports inside `web/src/` stay extensionless. Build command and green check: `$janissary/scripts/run.mjs check-diff`; every existing question test stays green.
2. Add one case to `web/src/shared/questions/BatchStepFields.test.tsx` using the existing `renderFields` helper: render a choose step, fire a change on the textbox labelled by `CUSTOM_ANSWER_LABEL`, assert the callback receives an input whose selection is `CUSTOM_ANSWER_LABEL` and whose `customText` is the typed text, then assert `stepAnswer` from `web/src/shared/questions/batch-steps.ts` returns that typed text for the same input. Mirror the file's existing `fireEvent`/`vi.fn` style. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/agent-questions.md` in the Question panel section to state that in a batch `choose` step typing into the typed-answer field selects the custom alternative, so the typed text is submitted. No help page describes a changed command, flag, or key binding, so no `help/` edit. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Surface: the typed-answer row of a batch `choose` step inside the shared question panel.
2. Interaction: typing into `Type your own answer` now selects the custom radio; on re-render the radio is checked and the field keeps the typed text.
3. State: the step input carries `selection: CUSTOM_ANSWER_LABEL` with the typed `customText`, so the step is enabled and submits the typed text rather than a previous label.
4. Accessibility: the text field keeps its `aria-label` of `CUSTOM_ANSWER_LABEL` from `ChoiceFieldset`; no new control, key binding, or live region is added.

## Tests

- New case in `web/src/shared/questions/BatchStepFields.test.tsx`, tied to Requirements 1, 2, and 3: a change on the custom-labelled textbox produces a callback input with the reserved selection and the typed text, and `stepAnswer` returns that text for the input.
- Existing `web/src/shared/questions/QuestionPanel.test.tsx` "selects the custom alternative when its text field is typed into" and `web/src/shared/questions/BatchStepFields.test.tsx` "renders a choose step with descriptions and the typed-answer row" keep passing unchanged, pinning Preserved behavior 1 and 2. `web/src/shared/questions/batch-steps.test.ts` and `web/src/shared/questions/PickQuestionForm.test.tsx` also stay green untouched.

## Out of scope

1. No change to `ChoiceFieldset.tsx` or `ChoiceQuestionForm.tsx`, and no new component.
2. No change to the pure helpers in `batch-steps.ts` or to any validation rule.
3. No footer control, focus, key binding, or PR description change.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Reading-based check (the batch step component has no production consumer on this branch, so there is no running-app surface to exercise yet): read the `choose` branch of `web/src/shared/questions/BatchStepFields.tsx` and confirm its `onCustomTextChange` callback sets both `selection: CUSTOM_ANSWER_LABEL` and the typed `customText` while spreading the rest of the input; read the new case in `BatchStepFields.test.tsx` and confirm it changes the custom-labelled textbox and asserts both the callback's input and `stepAnswer`'s output. Confirm `batch-steps.ts`, `ChoiceFieldset.tsx`, `ChoiceQuestionForm.tsx`, `batch-steps.test.ts`, and `PickQuestionForm.test.tsx` are unchanged. A failure looks like a handler that still spreads only `customText`, a hard-coded label, or a test that checks only the text and not the submitted answer.
