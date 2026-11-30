# Hand focus to the typed-answer field when a batch custom answer is chosen

**Complexity: 3/10** — ~16 added lines across 2 production files, 4 focus requirements and 4 test scenarios (p=4.39)

## Goal

A batch `choose` or `pick` step renders the same typed-answer row as the standalone choice and pick forms, but selecting or Space-toggling `Type your own answer` leaves focus on the radio or checkbox instead of moving it to the typed-answer field. The fix forwards the existing custom-field ref and click/key-up handlers through the batch step fields, so a pointer click or Space on the custom answer in either kind of step lands focus in that field, matching the standalone forms.

## Requirements

1. "Give batch choose and pick steps the same custom-answer focus handoff as the single-question forms." A pointer click on `Type your own answer` in a batch `choose` step moves focus to that step's typed-answer field.
2. "Space-toggling `Type your own answer`" with the keyboard in a batch `choose` step moves focus to that step's typed-answer field.
3. A pointer click on `Type your own answer` in a batch `pick` step moves focus to that step's typed-answer field.
4. Space-toggling `Type your own answer` with the keyboard in a batch `pick` step moves focus to that step's typed-answer field.

## Design decisions

- Reuse the standalone forms' handler rule exactly, so focus moves only for a real pointer click (`event.detail > 0`) or the Space key (`event.key === ' '`), not for an arrow-key or programmatic selection: `web/src/shared/questions/ChoiceQuestionForm.tsx:76` and `:77`, `web/src/shared/questions/PickQuestionForm.tsx:100` and `:101`.
- Keep the fieldsets presentational. Both already declare the three props: `web/src/shared/questions/ChoiceFieldset.tsx:13`, `:16`–`:18` and `web/src/shared/questions/PickFieldset.tsx:14`, `:21`–`:22`. Neither fieldset changes.
- `web/src/shared/questions/BatchStepFields.tsx` becomes a pass-through for those props, and `web/src/shared/questions/BatchQuestionForm.tsx` owns the ref and the handlers, the way the standalone forms do.
- Add no state, module, protocol call, or answer-assembly change: "these handlers only move focus and leave answer values unchanged".
- Leave `approve`, `ask`, and the default fieldset branch alone; `approve` passes `showCustom={false}` and has no typed-answer row.
- The spec describes the click/Space handoff for the standalone forms at `product/specs/agent-questions.md:67` and `:69`, while the batch focus paragraph at `:71` does not mention the custom row; extend that paragraph so the batch behavior is documented. No help page describes the changed interaction, so no `help/` edit.

## Preserved behavior

1. The standalone choice form keeps moving focus to its typed-answer field on a pointer click and on Space. Negative assertion: selecting the custom radio by arrow keys must not steal focus from the radio group. Test that pins it: `web/src/shared/questions/QuestionPanel.test.tsx` "moves focus to the custom field on a pointer click on its radio".
2. The standalone pick form keeps moving focus to its typed-answer field on a pointer click and on Space. Negative assertion: toggling a labelled checkbox must not move focus to the typed-answer field. Test that pins it: `web/src/shared/questions/PickQuestionForm.test.tsx` "moves focus to the custom field on Space over the custom checkbox".
3. A batch submit still sends the same id-keyed answer record. Negative assertion: choosing the custom answer and moving focus must not change any answer value or the saved draft. Test that pins it: `web/src/shared/questions/BatchQuestionForm.test.tsx` "sends one answerQuestion with the full id-keyed record".
4. A batch step still takes its kind-based focus on open and after Next/Back. Negative assertion: adding the custom-row handlers must not change which control is focused on mount or on step change. Test that pins it: `web/src/shared/questions/BatchQuestionForm.test.tsx` "focuses the first control of a $kind step on mount".

## Assumptions

1. The batch step fields declare no custom-field ref or focus handlers today: `web/src/shared/questions/BatchStepFields.tsx:19` `type Properties = {` ends at `onInputChange`.
2. The choice fieldset already accepts the ref: `web/src/shared/questions/ChoiceFieldset.tsx:13` `customFieldRef?: React.Ref<HTMLInputElement>;`.
3. The pick fieldset already accepts the key-up handler: `web/src/shared/questions/PickFieldset.tsx:22` `onCustomKeyUp?: React.KeyboardEventHandler<HTMLInputElement>;`.
4. The standalone choice form's click rule is `web/src/shared/questions/ChoiceQuestionForm.tsx:76` `onCustomLabelClick={(event) => { if (event.detail > 0) customFieldRef.current?.focus(); }}`.
5. The standalone pick form's Space rule is `web/src/shared/questions/PickQuestionForm.tsx:101` `onCustomKeyUp={(event) => { if (event.key === ' ') customFieldRef.current?.focus(); }}`.
6. The batch form keeps its refs together: `web/src/shared/questions/BatchQuestionForm.tsx:49` `const seededIdRef = useRef(batch.id);`.

## Existing functionality

1. The choice fieldset's ref and focus-hook props: `web/src/shared/questions/ChoiceFieldset.tsx:13` `customFieldRef`, `:16` `onRadioKeyDown`, `:17` `onCustomLabelClick`, `:18` `onCustomKeyUp`.
2. The pick fieldset's equivalent props: `web/src/shared/questions/PickFieldset.tsx:14` `customFieldRef`, `:21` `onCustomLabelClick`, `:22` `onCustomKeyUp`.
3. The standing click-and-Space focus handlers in the single forms: `web/src/shared/questions/ChoiceQuestionForm.tsx:76` and `web/src/shared/questions/PickQuestionForm.tsx:100`.
4. The batch form's `useRef` pattern and render site: `web/src/shared/questions/BatchQuestionForm.tsx:51` `advanceRef` and `:156` `<BatchStepFields`.
5. The batch form's colocated test harness: `web/src/shared/questions/BatchQuestionForm.test.tsx:23` `renderForm`.

## Implementation steps

1. In `web/src/shared/questions/BatchStepFields.tsx`, extend `Properties` with optional `customFieldRef`, `onCustomLabelClick`, and `onCustomKeyUp` props typed exactly as the fieldsets declare them, and destructure them in `BatchStepFields`. Forward all three to the `ChoiceFieldset` in the `choose` branch and to the `PickFieldset` in the `pick` branch; leave the `approve` and default branches unchanged. Relative imports inside `web/src/` stay extensionless. Build command and green check: `$janissary/scripts/run.mjs check-diff`; every existing question test stays green.
2. In `web/src/shared/questions/BatchQuestionForm.tsx`, declare a `customFieldRef` next to the existing refs, and pass it plus the two focus handlers to `BatchStepFields`. The label-click handler calls `focus()` on the ref only when `event.detail > 0`, and the key-up handler calls it only when `event.key === ' '`, matching the standalone forms. Change nothing in answer assembly, draft saving, or the step focus effect. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. Update the batch focus paragraph of `product/specs/agent-questions.md` to state that a pointer click or Space on `Type your own answer` in a batch `choose` or `pick` step moves focus to that step's typed-answer field. No command, flag, or key binding that `help/` describes changes, so no help page is edited. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Surface: the `Type your own answer` row and its typed-answer field in a batch `choose` or `pick` step inside the shared question panel.
2. Interaction: a pointer click on the custom radio or checkbox, or Space while it has focus, now places the caret in the typed-answer field; arrow-key selection still leaves focus in the control group.
3. State: selection and typed text continue to come from the step input; only DOM focus changes, so the step's enabled state and its draft are unaffected.
4. Accessibility: the field keeps its `aria-label` of `CUSTOM_ANSWER_LABEL`; no new control, style, key binding, or live region is added.

## Tests

- Four new cases in `web/src/shared/questions/BatchQuestionForm.test.tsx`, using the existing `renderForm` helper, tied to Requirements 1–4: pointer-clicking the custom radio in a `choose` step focuses the custom-labelled textbox; pressing Space on it focuses the textbox; the same two interactions on the custom checkbox in a `pick` step focus the textbox. Mirror the `userEvent`/`fireEvent.keyUp` style of `PickQuestionForm.test.tsx`. Import `CUSTOM_ANSWER_LABEL` from `@shared/shared/question-choice` for the accessible names.
- Existing `web/src/shared/questions/QuestionPanel.test.tsx` "moves focus to the custom field on a pointer click on its radio" and `web/src/shared/questions/PickQuestionForm.test.tsx` "moves focus to the custom field on Space over the custom checkbox" keep passing unchanged, pinning Preserved behavior 1 and 2. The draft, submit, and focus cases in `BatchQuestionForm.test.tsx` keep passing, pinning Preserved behavior 3 and 4.

## Out of scope

1. No edit to `ChoiceFieldset.tsx`, `PickFieldset.tsx`, `ChoiceQuestionForm.tsx`, or `PickQuestionForm.tsx`.
2. No change to answer assembly, draft saving, validation, or the step-open focus effect.
3. No new component, state, module, or protocol call, and no key binding or help change.
4. No PR description change and no edit to the second backlog entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check against the running app: start it with `node bin/janus.mjs --no-open <scratch project dir>` per `ai/tasks/workspace/start-application.md`, open a pending batch with a `choose` step and a `pick` step (created through the `question` tool described in `product/specs/agent-questions.md`), then pointer-click `Type your own answer` in the `choose` step and type immediately — the text must land in the typed-answer field. Repeat on the `pick` step using Space on the custom checkbox, and finally confirm Tab still reaches the field after an arrow-key selection. A failure looks like focus staying on the radio or checkbox, or typed characters going nowhere; confirm also that the submitted batch answer is unchanged.
