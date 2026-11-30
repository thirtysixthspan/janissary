# Render each batch step's question text above its controls

**Complexity: 3/10** — ~11 added production lines, 3 files, 5 requirements, 6 scenarios (p=4.69)

## Goal

A batch step currently renders its question text after its fieldset, so the question sits beneath the radio rows, checkboxes, or answer field it asks about. The plan's UI design and the spec both place the header and progress first, then the question text, then that kind's controls. This fix moves the question text between the step's legend and its first control, so the human reads the question before choosing an answer. Answers, drafts, validation, and focus do not change.

## Requirements

1. In every batch step the visible legend carrying the step header and `Question <n> of <total>` precedes the question text in document order (spec: "Each step shows its header and `Question <n> of <total>` above the question text").
2. In every batch step the question text precedes the first answer control in document order, where the first control is the first radio of an `approve` or `choose` step, the first checkbox of a `pick` step, or the answer field of an `ask` step (spec: "and the question text above that kind's controls").
3. The question text sits inside the step's fieldset directly after its legend, so the fieldset keeps its header as its accessible name.
4. The **Select all** and **Clear all** buttons of a `pick` step still follow the checkboxes in document order.
5. The single `choose` and `pick` forms keep the question text outside and before their fieldsets, with no question text inside the fieldset.

## Design decisions

- The order is header and progress, then question text, then controls. The source is the spec sentence at `product/specs/agent-questions.md:52`, read as the sequence it lists, and the plan's UI design layout item at `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:158` ("then the question text and that kind's controls"). The single forms already order it this way: `web/src/shared/questions/ChoiceQuestionForm.tsx:61` renders the question text before its fieldset at `:62`.
- The earlier repair in commit `14721c896` placed each step's fieldset, with its controls, ahead of the question text, relying on the design decision at `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:77`. That placement satisfied only the part of the spec that puts the header above the question text, and it contradicted the same plan's UI design. This fix keeps the header-first part and corrects the position of the question text. The plan's statement at line 77 and implementation note at line 148 are corrected to match.
- The question text goes into each fieldset as an optional leading slot, rendered after the legend and before the first option. A fieldset is named by its first `legend` child, so the legend cannot be separated from the fieldset. Placing the question text between the legend and the fieldset would split the group, so the slot is the smallest change that keeps the group name.
- The slot is optional and undefined for the single forms, so `ChoiceQuestionForm` and `PickQuestionForm` render unchanged.
- The `ask` step places its question text in the same position, between its legend and its answer field.
- No answer, draft, validation, focus, or keyboard behavior changes. No CSS is edited.
- This is the only backlog entry resolved here, so no other entry changes.

## Preserved behavior

1. Each batch step still renders its own answer controls. Negative assertion: no radio, checkbox, custom-answer row, hint, bulk button, or answer field is removed, reordered among the controls, or swapped for another kind's control. Test that pins it: `web/src/shared/questions/BatchStepFields.test.tsx` "renders a pick step with the cap hint and both bulk buttons".
2. Each fieldset still takes its accessible group name from the step header. Negative assertion: the legend must not stop being the fieldset's first child, and no fieldset may become unnamed when queried by its group role. Test that pins it: `web/src/shared/questions/BatchStepFields.test.tsx` "renders one radio per approve option and no typed-answer row".
3. A batch still submits the same id-keyed answer record. Negative assertion: the reorder must not change any submitted value or saved draft. Test that pins it: `web/src/shared/questions/BatchQuestionForm.test.tsx` "sends one answerQuestion with the full id-keyed record".
4. A step still shows its header, progress, and question text once each. Negative assertion: the question text must not appear twice in a step, and the progress count must not be duplicated. Test that pins it: `web/src/shared/questions/BatchQuestionForm.test.tsx` "presents one step at a time with its header and progress".
5. The single `pick` form still renders one checkbox per declared label and the custom alternative. Negative assertion: no leading question text is inserted into its fieldset and no checkbox is removed. Test that pins it: `web/src/shared/questions/PickQuestionForm.test.tsx` "renders one checkbox per declared label plus the custom alternative".

## Assumptions

1. `web/src/shared/questions/BatchStepFields.tsx:42` builds the shared `legend` ReactNode from `step.header` and `Question {index + 1} of {total}`, and `:48` sets `const legendClassName = 'choice-question-legend';`.
2. Before this fix, `web/src/shared/questions/BatchStepFields.tsx:130` returned `{controls}` ahead of `<div className="question-panel-text">{step.question}</div>` at `:131`, so the question text followed the controls.
3. `web/src/shared/questions/ChoiceFieldset.tsx:38` and `web/src/shared/questions/PickFieldset.tsx:49` render `<legend className={legendClassName}>{legend}</legend>` as the first child of each fieldset.
4. `web/src/theme.css:708` gives `.question-panel-text` a bottom margin of 14px, and `web/src/theme.css:715` lays `.choice-question-fieldset` out as a column with an 8px gap. The question text now takes part in that column, so the spacing above the first control changes by the gap plus the margin; this is accepted and checked visually in Verification.
5. `product/specs/agent-questions.md:52` is the binding statement of step order, and the plan's UI design at `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md:158` agrees with it.

## Existing functionality

1. The shared `legend` ReactNode built once per step at `web/src/shared/questions/BatchStepFields.tsx:42` `const legend = (`.
2. The fieldsets' `legendClassName` and `legend` props at `web/src/shared/questions/ChoiceFieldset.tsx:26` and `web/src/shared/questions/PickFieldset.tsx:28`, which already place the legend as the first child.
3. The `.question-panel-text` element pattern at `web/src/shared/questions/ChoiceQuestionForm.tsx:61`, reused as the slot content so the batch and single forms share one element shape.
4. The existing group-name queries `screen.getByRole('group', { name: /Deploy/ })` in `web/src/shared/questions/BatchStepFields.test.tsx`, which pin the legend as the group name.

## Implementation steps

1. In `web/src/shared/questions/ChoiceFieldset.tsx` and `web/src/shared/questions/PickFieldset.tsx`, add an optional `leading` node prop and render it directly after the legend and before the first option row. Leave every other prop and element unchanged, so the single forms, which pass no `leading`, render the same markup. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchStepFields.tsx`, build the question text element once beside the `legend`, pass it as `leading` to the `approve`, `choose`, and `pick` fieldsets, and render it between the legend and the answer field in the `ask` fieldset. Return only the controls inside `.question-panel-body`, so no question text follows the controls. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/shared/questions/BatchStepFields.test.tsx`, extend the case "shows the step header and progress in a visible legend followed by the question" with a document-order assertion that the question text precedes the `ask` answer field, and add a table case that asserts the question text precedes the first radio of `approve` and `choose` steps and the first checkbox of a `pick` step. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
4. Clarify the spec sentence at `product/specs/agent-questions.md:52` so it names the question text's position relative to the controls, and correct `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md` at its line 77 and at the implementation note at line 148 so both state the new order. The commit `14721c896` plan is left as recorded history. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. Surface: the `.question-panel-body` of the current step in a pending batch question panel.
2. Layout: the header and `Question <n> of <total>` legend lead, the question text follows directly beneath it inside the step's fieldset, and that kind's controls come last.
3. States: empty, defaulted, answered, and invalid steps all use the same order; the header, progress, and question text are unchanged.
4. Accessibility: the fieldset keeps one visible legend naming its group, with no second copy of the header, progress, or question text in the step.
5. Focus: the question text is not focusable, so focus order, Tab wrap, and the per-kind focus rule are unchanged.
6. Pick steps: **Select all** and **Clear all** stay below the checkboxes, as they are now.

## Tests

- `web/src/shared/questions/BatchStepFields.test.tsx`, the case "shows the step header and progress in a visible legend followed by the question": asserts that the legend precedes the question text and the question text precedes the `ask` answer field (Requirements 1, 2, 3).
- `web/src/shared/questions/BatchStepFields.test.tsx`, a new table case "places the question text before the first control of a <kind> step" over `approve`, `choose`, and `pick`: asserts the question text precedes the first radio or checkbox (Requirement 2).
- The case "renders one radio per approve option and no typed-answer row" and "renders a pick step with the cap hint and both bulk buttons" in the same file keep passing unchanged and pin Preserved behavior 1 and 2.
- `web/src/shared/questions/BatchQuestionForm.test.tsx` "sends one answerQuestion with the full id-keyed record" and "presents one step at a time with its header and progress" keep passing unchanged (Preserved behavior 3 and 4).
- `web/src/shared/questions/PickQuestionForm.test.tsx` "renders one checkbox per declared label plus the custom alternative" keeps passing unchanged (Preserved behavior 5, Requirement 5).
- Requirement 4 has no new automated test; it is confirmed by reading `PickFieldset.tsx` in Verification, because the buttons are siblings after the fieldset and the existing `PickQuestionForm.test.tsx` case "offers Select all and Clear all inside the scrolling body" pins their presence and not their position.

## Out of scope

1. No change to answer assembly, drafts, validation, focus handling, Tab wrap, or keyboard behavior.
2. No CSS change, including the spacing rules in `web/src/theme.css`.
3. No edit to `ChoiceQuestionForm.tsx` or `PickQuestionForm.tsx`, and no change to the single forms' markup.
4. No help page changes, because no command, flag, or key binding changes.
5. No edit to the commit `14721c896` plan, which stays as recorded history.
6. No edit to `documentation/`; user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan.

## Verification

1. `$janissary/scripts/run.mjs check-diff` is green, including the new order assertions in `web/src/shared/questions/BatchStepFields.test.tsx`.
2. Reading check: open `web/src/shared/questions/BatchStepFields.tsx` and confirm that `leading={questionText}` is passed in the `approve`, `choose`, and `pick` branches, that the `ask` branch renders `{questionText}` between its legend and its input, and that `.question-panel-body` returns only `{controls}`. Open `web/src/shared/questions/PickFieldset.tsx` and confirm that the `div.modal-actions` holding **Select all** and **Clear all** comes after the `fieldset` element. A failure looks like question text rendered after the `fieldset` closing tag, or the bulk buttons rendered inside the fieldset ahead of the checkboxes.
3. End-to-end check against the running app: start it per `ai/tasks/workspace/start-application.md`, type `question batch --id release --header Release choose "Release?" stable beta --id notes --header Notes pick "Which?" a b --id notes2 --header Notes ask "Notes?"` in a shell tab, and read the first step. The `Release` legend and `Question 1 of 3` appear first, then `Release?`, then the radio rows, with the header and progress shown once. Expect the panel's vertical spacing between the question text and the first radio to look like the single choice panel. A failure looks like `Release?` appearing beneath the radio rows, or the header and question text repeated.
