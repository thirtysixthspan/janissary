# Render the batch step header and progress above the question text

**Complexity: 2/10** — 2 reordered lines in 1 production file, 4 requirements and 3 test scenarios (p=3.76)

## Goal

A batch step shows its header and `Question <n> of <total>` below the question text, because the step-fields component renders the question text before the fieldset that owns the visible legend carrying them. The spec already states the required order. The fix reorders the two children of the panel body so the fieldset and its visible legend come first, putting the header and progress above the question text without changing any answer, draft, or focus behavior.

## Requirements

1. "Each step shows its header and `Question <n> of <total>` above the question text" — in every batch step the visible legend carrying the step header and the progress count comes before the question text in document order.
2. The legend stays visible: it carries `choice-question-legend` and not `choice-question-legend--sr-only`.
3. "and that kind's controls" — each kind's fieldset keeps rendering the same answer controls and keeps its accessible group name derived from that legend.
4. "This is a DOM-order change only; no answer or draft behaviour moves." — submitted answers, saved drafts, validation, and focus behavior are unchanged.

## Design decisions

- Verify the finding first: `web/src/shared/questions/BatchStepFields.tsx:130` renders `.question-panel-text` ahead of `{controls}` at `:131`, and the fieldset legends at `:59`, `:77`, `:97`, and `:117` carry `step.header` plus the progress span, so the reported inversion is real.
- Follow the finding's risk note — "Reordering two children of the panel body changes only visual and document order" — by swapping those two children. No fieldset component, prop, or legend class changes.
- Keep the single visible legend inside its fieldset. It stays `choice-question-legend`, so the header and progress appear exactly once and the fieldset keeps its accessible name.
- Add a document-order assertion to the existing legend test; querying the progress text more than once would find duplicates, so keeping one legend matters to the existing rendering assertions.
- Add no state, prop, module, protocol call, or answer-assembly change; the fix is presentation order only.
- The requirement is already written at `product/specs/agent-questions.md:47`, so no spec edit is needed. No command, flag, or key binding changes, so no `help/` page is edited.

## Preserved behavior

1. Each kind's fieldset still renders its own answer controls. Negative assertion: no radio, checkbox, custom-answer row, hint, bulk button, or ask input is removed, reordered, or swapped. Test that pins it: `web/src/shared/questions/BatchStepFields.test.tsx` "renders a pick step with the cap hint and both bulk buttons".
2. Each fieldset still exposes an accessible group name taken from the header. Negative assertion: reordering must not leave a fieldset unnamed when queried by its group role. Test that pins it: `web/src/shared/questions/BatchStepFields.test.tsx` "renders one radio per approve option and no typed-answer row".
3. A batch still submits the same id-keyed answer record. Negative assertion: moving the legend must not change any submitted value or saved draft. Test that pins it: `web/src/shared/questions/BatchQuestionForm.test.tsx` "sends one answerQuestion with the full id-keyed record".
4. A step still shows its header, progress, and question text once each. Negative assertion: the reorder must not produce a second visible header or progress count. Test that pins it: `web/src/shared/questions/BatchQuestionForm.test.tsx` "presents one step at a time with its header and progress".

## Assumptions

1. `web/src/shared/questions/BatchStepFields.tsx:130` renders `<div className="question-panel-text">{step.question}</div>` before `{controls}` at `:131`.
2. `web/src/shared/questions/BatchStepFields.tsx:42` builds the shared `legend` ReactNode from `step.header` and `Question {index + 1} of {total}`, and `:48` sets `const legendClassName = 'choice-question-legend';`.
3. `web/src/shared/questions/ChoiceFieldset.tsx:38` and `web/src/shared/questions/PickFieldset.tsx:49` render `<legend className={legendClassName}>{legend}</legend>` as the first child of each fieldset.
4. `web/src/theme.css:708` gives `.question-panel-text` its bottom margin, and `:715` lays the fieldset out as a column; neither rule needs to change for a child reorder.
5. `product/specs/agent-questions.md:47` states "Each step shows its header and `Question <n> of <total>` above the question text and that kind's controls."

## Existing functionality

1. The shared `legend` ReactNode built once per step at `web/src/shared/questions/BatchStepFields.tsx:42` `const legend = (`.
2. The `.question-panel-body` wrapper at `web/src/shared/questions/BatchStepFields.tsx:129` `<div className="question-panel-body">`.
3. The fieldsets' `legendClassName` prop at `web/src/shared/questions/ChoiceFieldset.tsx:11` and `web/src/shared/questions/PickFieldset.tsx:10`.
4. The existing document-order queries in `web/src/shared/questions/BatchStepFields.test.tsx` `screen.getByRole('group', { name: /Deployment/ })`.

## Implementation steps

1. In `web/src/shared/questions/BatchStepFields.tsx`, swap the two children returned inside `.question-panel-body`: render `{controls}` first and `.question-panel-text` second. Leave every fieldset component, prop, legend class, control, and answer-handling code untouched. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. Confirm the spec already states the order and that no help page describes it, so neither is edited. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Surface: the `.question-panel-body` of the current step in a pending batch question panel.
2. Layout: the visible header and `Question <n> of <total>` legend lead the panel body as the first child of the fieldset, followed by that kind's controls and then the question text.
3. States: empty, defaulted, and answered steps use the same order; the count and header text are unchanged.
4. Accessibility: the fieldset keeps its single visible legend naming its group, with no second copy of the header or progress anywhere in the step.
5. Interaction: no new control, key binding, or focus target is introduced.

## Tests

- Update the case "shows the step header and progress in a visible legend followed by the question" in `web/src/shared/questions/BatchStepFields.test.tsx` to add a document-order assertion: the fieldset legend carries `choice-question-legend`, does not carry `choice-question-legend--sr-only`, contains the header and progress span, and precedes the question text via `compareDocumentPosition` (Requirements 1–2).
- The existing control-rendering and group-name cases in `web/src/shared/questions/BatchStepFields.test.tsx`, and the rendering and submit cases in `web/src/shared/questions/BatchQuestionForm.test.tsx`, keep passing unchanged and pin Requirements 3–4 and the four Preserved behavior entries.

## Out of scope

1. No edit to `ChoiceFieldset.tsx`, `PickFieldset.tsx`, `ChoiceQuestionForm.tsx`, or `PickQuestionForm.tsx`.
2. No change to answer assembly, draft saving, validation, focus handling, or keyboard behavior.
3. No spec edit, because `product/specs/agent-questions.md:47` already states the required order; no help edit.
4. No PR description change and no other backlog entry, since this is the only one.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check against the running app: start it with `node bin/janus.mjs --no-open <scratch project dir>` per `ai/tasks/workspace/start-application.md`, open a pending two-step batch, and read the first step — the step header and `Question 1 of 2` must appear above the question text, exactly once, with the answer controls in the same fieldset. Click **Next** and confirm the second step shows `Question 2 of 2` ahead of the question text in the same order. Submit and confirm the answer reaches the agent unchanged. A failure looks like the header or progress sitting below the question text, appearing twice, or existing rendering assertions failing on duplicate progress text.
