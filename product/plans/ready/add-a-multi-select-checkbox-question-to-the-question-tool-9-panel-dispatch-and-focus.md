# Dispatch pick to the form and keep panel focus rules intact

**Complexity: 3/10** — ~15 added lines across 2 production files, 3 requirements, 12 test scenarios (p=4.57)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md (in `ready/` until promoted to `complete/`)
Depends on: add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md, add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md, add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md

## Goal

Wire the `pick` kind into the shared question panel so a submitted set of checked labels is sent as a list, while every existing kind's answer text and focus behavior stays exactly as it is.

## Requirements

1. A submitted set of checked labels returns "a list of selected labels" through `answerQuestion` (requirement 7 of the source plan).
2. A submitted typed alternative is sent as plain trimmed text, not a list (requirement 6, shared with the pure module subplan).
3. Scope extra chosen by the user: a repeatable `--default <label>` starts each named label checked (requirement 26, shared with the parser and form subplans).

## Design decisions

- Add a `pick` branch beside the `choose` branch at `web/src/shared/questions/QuestionPanel.tsx:61` (`question.kind === 'choose' ?`) and render `PickQuestionForm`, created by `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md` at `web/src/shared/questions/PickQuestionForm.tsx`. Pass the question text, `choices`, `defaultOptions`, `max`, and the same submit, cancel, and `onContentKeyDown` callbacks the `choose` branch passes at `:62-68`; the form owns the answer computation, so this subplan adds no selection rule. Widen `respond` at `:38` (`const respond = (value: string | null) => {`) to `string | string[] | null` and forward the value to the existing `answerQuestion` send at `:39-42` unchanged, with no serialization on the client. The widened callback remains assignable to `FreeTextQuestionForm`'s `onSubmit: (answer: string) => void` at `web/src/shared/questions/FreeTextQuestionForm.tsx:6`, so `ask` needs no edit.
- Exempt `pick` alongside `choose` in the condition at `web/src/useFocusOnTabSwitch.ts:36` (`if (pending.kind !== 'choose') questionPanelRef.current?.focusCancel();`), so a tab switch does not force focus to Cancel and the form's own open-focus rule applies. Follow the `choose` precedent in `web/src/useFocusOnTabSwitch.test.ts:93` ("focuses nothing for a pending choose question so its own form sets focus"). A partial selection and typed text are not kept across the switch.
- Leave `ask`, `approve`, and `choose` forms, the approve-only Cancel focus at `web/src/shared/questions/QuestionPanel.tsx:34-36` (`if (question.kind === 'approve') cancelRef.current?.focus();`), and the Escape composition guard at `:45-51` untouched. The new branch is additive and the widened `respond` accepts their existing string and `null` values. These are the only client kind switches: `QuestionPanel.tsx:35`, `:61`, and `:75`, plus `useFocusOnTabSwitch.ts:36`. The panel's other consumers, `web/src/MountedViewLayers.tsx:155` and `web/src/useSectionNav.question.test.tsx:28`, render the same component and need no `pick` case; the form's `data-claims-shift-tab` marker comes from subplan 8.

## Preserved behavior

1. An `approve` panel sends the chosen option label as a string, never a list or a different label. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "renders approve options and sends the chosen label".
2. An `ask` panel sends the typed answer as a string, never wrapped or listed. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "renders a text input and sends the typed answer".
3. A `choose` panel submits the listed label verbatim as a string. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "preselects the default choice, enables Submit, and submits the listed label verbatim".
4. In `ask` and `approve` panels, Tab and ArrowLeft/ArrowRight cycle the answer buttons and wrap, with no focus escape caused by the new form. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "cycles Tab and ArrowLeft/ArrowRight between the answer buttons, wrapping around".
5. In a `choose` panel, Tab from Cancel enters the radio group and Shift+Tab returns to Cancel; the checkbox form's wrap targets must not alter it. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "wraps Tab from Cancel into the radio group and Shift+Tab back to Cancel".
6. Switching to a tab with a pending `ask` or `approve` question focuses its Cancel button. The new `pick` exemption must not suppress that focus for either kind. Test: `web/src/useFocusOnTabSwitch.test.ts:77` "focuses the question dialog Cancel button instead when the active tab has a pending question".

## Assumptions

1. `QuestionPanel` sends every answer through one callback declared at `web/src/shared/questions/QuestionPanel.tsx:38` (`const respond = (value: string | null) => {`), which forwards the value to the `answerQuestion` send at `:39-42`.
2. The kind dispatch has a `choose` form branch at `web/src/shared/questions/QuestionPanel.tsx:61` (`question.kind === 'choose' ?`), an `ask` form branch at `:75` (`question.kind === 'ask' ?`), and an approve fallback at `:83` (`<div className="question-panel-options" data-claims-shift-tab`); a `pick` branch belongs beside the `choose` one.
3. `useFocusOnTabSwitch` exempts `choose` at `web/src/useFocusOnTabSwitch.ts:36` (`if (pending.kind !== 'choose') questionPanelRef.current?.focusCancel();`).
4. `PendingQuestionView` declares `choices?` at `src/protocol/tab.ts:82` (`choices?: QuestionChoice[];`) today; Implementation step 1 of `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md` adds `defaultOptions?: string[]` and `max?: number` there, so the dispatch reads both from the question with no new wire field.
5. The `answerQuestion` decoder at `src/client-params/core.ts:33` (`p.answer === null || isString(p.answer)`) is widened by Implementation step 2 of `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md` to admit a string list through `isStringArray`, so `respond` can pass a list through unchanged.

## Existing functionality

1. `ChoiceQuestionForm` at `web/src/shared/questions/ChoiceQuestionForm.tsx:12` (`export function ChoiceQuestionForm`) is the precedent for a form branch that takes the pending question plus `onSubmit`, `onCancel`, and `onKeyDown` callbacks.
2. `useQuestionPanelFit` is already called by `QuestionPanel` at `web/src/shared/questions/QuestionPanel.tsx:23` (`useQuestionPanelFit({ layerRef, panelRef: dialogRef, questionId: question.id });`), so the new branch inherits fitted sizing and body scroll without a second call.
3. The single `answerQuestion` send at `web/src/shared/questions/QuestionPanel.tsx:39-42` (`method: 'answerQuestion',`) is the only client egress for an answer, so widening `respond` routes a `pick` list through it without a second path.
4. The imperative `focusCancel` handle at `web/src/shared/questions/QuestionPanel.tsx:25` (`useImperativeHandle(ref, () => ({ focusCancel: () => cancelRef.current?.focus() }), [])`) is the seam the tab-switch hook calls; the `pick` exemption changes only that caller, not the handle.

## Implementation steps

Land the two steps in this order in one commit, after `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md`, and `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md` have landed. Each step names `$janissary/scripts/run.mjs check-diff` as both its build command and the check that proves it green, and each must leave the tree green: the form, the pure selection module, the widened wire types, and the RPC decoder all exist before the first edit, so no checkpoint depends on future work. Before this subplan lands, `web/src/shared/questions/PickQuestionForm.tsx` does not exist, which is why the form subplan lands first.

1. In `web/src/shared/questions/QuestionPanel.tsx`, import `PickQuestionForm` directly with an extensionless relative path, as the three form imports at `:5-7` do (`web/` uses bundler resolution; the `.js` rule applies only to `src/`). Add a `pick` branch beside the `choose` branch at `:61` and render the form with the question text, `choices`, `defaultOptions`, `max`, and the same submit, cancel, and `onContentKeyDown` callbacks the `choose` branch passes at `:62-68`. Widen `respond` at `:38` (`const respond = (value: string | null) => {`) to `string | string[] | null` and pass the value through the existing `answerQuestion` send at `:39-42` unchanged. Add the dispatch-level tests named in `Tests`. The file is 98 lines, well under the 200-line `max-lines` limit at `eslint.config.mjs:62` (`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`); extract a subcomponent rather than compacting if that ever changes. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/useFocusOnTabSwitch.ts`, add `pick` to the exemption condition at `:36` so neither `pick` nor `choose` forces Cancel on a tab switch while `ask` and `approve` continue to do so. Add the `pick` case beside the `choose` precedent at `web/src/useFocusOnTabSwitch.test.ts:93` ("focuses nothing for a pending choose question so its own form sets focus"). The file is 42 lines, far below the same limit. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The panel shows the `pick` form only for the `pick` kind; `choose`, `ask`, and `approve` keep their existing branches at `web/src/shared/questions/QuestionPanel.tsx:61` and `:75`, including the approve-only Cancel focus at `:34-36`.
2. On a tab switch to a pending `pick`, the exemption at `web/src/useFocusOnTabSwitch.ts:36` leaves focus to the form's own open-focus rule: Submit when a default is checked, otherwise the first checkbox, per `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md`. Partial selections and typed text are not preserved across the switch; this subplan adds no state-preservation mechanism.
3. Escape still cancels outside an input-method composition through the panel guard at `web/src/shared/questions/QuestionPanel.tsx:45-51` (`if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;`), and the panel remains non-modal with `modal={false}` at `:60`, with no new global key binding. The form's `data-claims-shift-tab` marker comes from subplan 8.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`: render a `pick` pending question carrying `choices`, `defaultOptions`, and `max` (the `chooseQuestion` helper at `:17` is the fixture precedent), assert checkboxes are shown with defaults preselected, and assert the `answerQuestion` send carries the declaration-ordered checked list for a label submission and a trimmed string for the typed alternative (requirements 1 through 3).
- `web/src/shared/questions/QuestionPanel.test.tsx`: the six preserved-behavior cases in `Preserved behavior` must keep passing unchanged, named there with their exact test titles.
- `web/src/useFocusOnTabSwitch.test.ts`: a pending `pick` question is exempt from Cancel focus, following the `choose` case at `:93` ("focuses nothing for a pending choose question so its own form sets focus"); a pending `ask` or `approve` question still focuses Cancel (preserved 6).

## Out of scope

- Changing the answer value or behavior of `ask`, `approve`, or `choose`, which the source plan explicitly excludes.
- Specs, which belong to `add-a-multi-select-checkbox-question-to-the-question-tool-10-specs.md`, and command inventory and in-app help, which belong to `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md`.
- Creating `PickQuestionForm` or `pick-selection.ts`, which belong to subplans 8 and 7; this subplan only consumes them.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual end-to-end check against the running app: start it, open a shell tab, and run `question pick "Which sections?" Intro Conclusion`. The panel must show a checkbox for each of `Intro` and `Conclusion` plus the `Type your own answer` row. Check both and submit; the command output must be exactly `["Intro","Conclusion"]`. Run `question pick "Again" Intro Conclusion` again and type `  other  ` in the custom field; the output must be `other`. Then run `question ask "Port?"`, answer with text, and confirm the output is plain text and that switching tabs to a pending `ask` still puts focus on Cancel. Finally open a `pick` question, switch to another tab and back: focus must land on Submit with no default, or the first checkbox when a default is set, never on Cancel, and a partial selection or typed text from before the switch must be gone. A failure looks like a list for `ask`, a string join for `pick`, Cancel taking focus from a pending `pick`, or a stale partial selection surviving the switch.
