# Build the checkbox-based pick question form

**Complexity: 5/10** — ~110 added lines, 7 requirements, 20 test scenarios, 1 new component (p=5.50)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md
Depends on: add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md, add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md

## Goal

Add a thin React component that renders the `pick` question as native checkboxes with a typed-alternative row, Select all / Clear all controls, a cap hint, and the fixed Submit/Cancel footer, using the pure module added earlier for every decision. The component is created here; it is dispatched and given its tab-switch focus rule in a later subplan.

## Requirements

1. The panel must "render the labels as checkboxes" (requirement 3 of the source plan).
2. The panel must "always offer "Type your own answer" as an alternative" (requirement 5).
3. Scope extra chosen by the user: a `--description <text>` after an option is shown beneath that option's checkbox (requirement 25).
4. Scope extra chosen by the user: the panel offers "Select all" (requirement 28).
5. Scope extra chosen by the user: the panel offers "Clear all" (requirement 28).
6. Per the user's answer "Block Submit", a capped panel shows the hint `Choose up to <n>.` (requirement 41).
7. Scope extra chosen by the user: a repeatable `--default <label>` starts each named label checked (requirement 26, shared with the parser and dispatch subplans).

## Design decisions

- Create `web/src/shared/questions/PickQuestionForm.tsx` as a presentational component over the pure module `web/src/shared/questions/pick-selection.ts` added by `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md`: it renders markup and forwards intents, and keeps no answer rules of its own. Import `initialPickSelection`, `togglePickLabel`, `setPickCustomText`, `setPickCustomChecked`, `selectAllPickLabels`, `clearAllPickLabels`, `isPickSubmitEnabled`, `isPickSelectAllVisible`, and `pickAnswer` by those names, which are the contract in that subplan's Design decisions. Do not re-implement a transition or a selector here.
- Follow `ChoiceQuestionForm.tsx`'s structure, classes, Enter handling, and Cancel-to-first-control Tab wrap, anchored at `web/src/shared/questions/ChoiceQuestionForm.tsx:12` (`export function ChoiceQuestionForm`), `:40` (`const onCancelKeyDown`), and `:34` (`event.key === 'Enter'`), adapted to checkboxes: each checkbox is its own Tab stop, Space toggles it, and arrow keys do nothing, as the source plan's UI design 7 requires.
- Keep an explicit Enter handler that requests submit when Submit is enabled and does nothing otherwise, because browsers disagree on Enter from a focused checkbox. `ChoiceQuestionForm` takes the same route at `web/src/shared/questions/ChoiceQuestionForm.tsx:34-36` (`event.currentTarget.form?.requestSubmit();`).
- Mark the form `data-claims-shift-tab` as `ChoiceQuestionForm` does at `web/src/shared/questions/ChoiceQuestionForm.tsx:52` (`data-claims-shift-tab`); `useSectionNav` at `web/src/useSectionNav.ts:42` (`target.closest('[data-claims-shift-tab]') !== null`) then stands the app-wide section listener down for keys inside the form.
- Rely on `useQuestionPanelFit` for long option lists rather than introducing a layout mechanism; assumptions 4 and 5 anchor the fitted-size and full-body-scroll fallback it already provides.
- Add at most one CSS hint rule to `web/src/theme.css`, using `var(--muted)` like `.choice-question-description` at `web/src/theme.css:722`, and reuse `choice-question-fieldset`, `choice-question-legend--sr-only`, `choice-question-row`, `choice-question-label`, `choice-question-description`, and `choice-question-custom-field` from `web/src/theme.css:715` onward with no new visuals.
- Keep the new component well under the 200-line `max-lines` limit at `eslint.config.mjs:62` (`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`); `ChoiceQuestionForm.tsx` is 118 lines. If the component approaches the limit, extract a subcomponent or its keyboard handling into a hook in the same directory rather than compacting code.

## Preserved behavior

1. The `choose` radio form at `web/src/shared/questions/ChoiceQuestionForm.tsx:12` (`export function ChoiceQuestionForm`) keeps its classes and its Tab wrap between Cancel and the radio group. It must not be edited, and adding `PickQuestionForm.tsx` must not change its wrap targets. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "wraps Tab from Cancel into the radio group and Shift+Tab back to Cancel" must keep passing unchanged.

## Assumptions

1. `ChoiceQuestionForm` at `web/src/shared/questions/ChoiceQuestionForm.tsx:12` (`export function ChoiceQuestionForm`) is the closest precedent for form structure and focus wrapping.
2. The shared choice CSS starts at `web/src/theme.css:715` with `.choice-question-fieldset` (`.choice-question-fieldset { border: 0;`).
3. The description rule at `web/src/theme.css:722` (`.choice-question-description { padding-left: 20px; color: var(--muted);`) supplies the muted style a hint can reuse.
4. `useQuestionPanelFit` at `web/src/shared/questions/useQuestionPanelFit.ts:11` (`export function useQuestionPanelFit({`) measures `.question-panel-body` scroll overflow at `:35` (`const bodyOverflow = Math.max(0, (body?.scrollHeight ?? 0) - (body?.clientHeight ?? 0));`).
5. Its fallback at `web/src/shared/questions/useQuestionPanelFit.ts:44` (`const appliedPercent = overflow ? 100 : percent;`) sizes the whole panel to fill the layer and scroll when the content cannot fit.
6. `CUSTOM_ANSWER_LABEL` at `src/shared/question-choice.ts:5` (`export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`) is the reserved alternative label.
7. The client imports that constant through `@shared/shared/question-choice` at `web/src/shared/questions/ChoiceQuestionForm.tsx:3` (`import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';`), and the alias resolves for typechecking at `web/tsconfig.json:14` (`"@shared/*": ["../src/*"]`), the build at `web/vite.config.ts:51`, and the client tests at `vitest.config.ts:73`.

## Existing functionality

1. `ChoiceQuestionForm` at `web/src/shared/questions/ChoiceQuestionForm.tsx:12` (`export function ChoiceQuestionForm`) is the structure precedent for a pending-question form.
2. The fieldset at `web/src/shared/questions/ChoiceQuestionForm.tsx:61` (`<fieldset className="choice-question-fieldset">`) groups the controls.
3. The screen-reader-only legend at `web/src/shared/questions/ChoiceQuestionForm.tsx:62` (`<legend className="choice-question-legend choice-question-legend--sr-only">`) names the group by the question without a visible second copy.
4. The custom field at `web/src/shared/questions/ChoiceQuestionForm.tsx:97` (`className="choice-question-custom-field"`) is the typed-alternative input precedent, with its accessible name at `:100` (`aria-label={CUSTOM_ANSWER_LABEL}`).
5. The pinned footer at `web/src/shared/questions/ChoiceQuestionForm.tsx:110` (`<div className="question-panel-footer">`) keeps Submit and Cancel out of the scrolling body.
6. The `modal-button` class at `web/src/theme.css:685` (`.modal-button {`) styles Select all, Clear all, Submit, and Cancel.
7. `useQuestionPanelFit` at `web/src/shared/questions/useQuestionPanelFit.ts:11` (`export function useQuestionPanelFit({`) handles overflow through body scroll with no new mechanism.
8. The pure module `web/src/shared/questions/pick-selection.ts` added by `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md` owns every state transition and selector named in that plan's Design decisions (`initialPickSelection` through `pickAnswer`); import them rather than rebuilding them.

## Implementation steps

Land the three steps in this order in one commit; each step names `$janissary/scripts/run.mjs check-diff` as both its build command and the check that proves it green, and each must leave the tree green. Land after `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md`, which supplies the pure module, and before `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`. At this commit the form has no consumer: do not edit `web/src/shared/questions/QuestionPanel.tsx` or `web/src/useFocusOnTabSwitch.ts`, and do not add a `pick` branch to the kind dispatch, so check-diff is green on its own.

1. Create `web/src/shared/questions/PickQuestionForm.tsx`. Its props are the pending question's text, the ordered choices, the optional default labels, the optional cap, and the submit and cancel callbacks. Initialize state through `initialPickSelection`, forward each toggle and control to its named transition, and read submit enablement, Select all visibility, and the submitted answer from the named selectors. Render one checkbox per declared label with its description beneath, the custom checkbox plus text field, the cap hint when a cap is present, and Select all / Clear all as `modal-button`s inside the scrolling body. Keep Submit and Cancel in the pinned footer. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. Implement the form's keyboard and focus behavior: Tab moves through each label checkbox, the custom checkbox, its text field, Select all when shown, Clear all, Submit when enabled, and Cancel; Tab from Cancel wraps to the first checkbox and Shift+Tab from the first wraps to Cancel. Space toggles a checkbox; Space or a pointer click on the custom checkbox moves focus to its field. Enter submits only when enabled; Escape cancels outside an input-method composition. Follow `ChoiceQuestionForm`'s question-id-keyed focus-on-open pattern at `web/src/shared/questions/ChoiceQuestionForm.tsx:19` (`focusedForRef`) and `:23-28` so focus starts on Submit when a default is checked and on the first checkbox otherwise. Add `data-claims-shift-tab` to the form. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. Add at most one hint rule to `web/src/theme.css` using `var(--muted)`, and reuse the existing choice classes for rows, labels, descriptions, and the custom field. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The form extends the pending question panel but is not dispatched here; `QuestionPanel` dispatches `pick` in `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`, so this subplan leaves `web/src/shared/questions/QuestionPanel.tsx` and `web/src/useFocusOnTabSwitch.ts` untouched.
2. Layout: the scrolling body holds the question text, one checkbox row per option with its description beneath, the `Type your own answer` row, the `Choose up to <n>.` hint only on capped panels, and the Select all / Clear all buttons as plain `modal-button`s. The pinned `.question-panel-footer` holds only Submit and Cancel, as in `choose` (`web/src/shared/questions/ChoiceQuestionForm.tsx:110`).
3. Custom row: `Type your own answer` is a checkbox with its text field. Checking it or typing in the field unchecks every label; checking a label unchecks it while typed text stays in the field. Space or a pointer click on that checkbox moves focus to the field, as `ChoiceQuestionForm` does at `web/src/shared/questions/ChoiceQuestionForm.tsx:84` and `:93`.
4. Focus on open: focus starts on Submit when any default is checked, and on the first checkbox otherwise, using the question-id-keyed effect in `web/src/shared/questions/ChoiceQuestionForm.tsx:23-28`.
5. Keyboard: Tab walks the controls in the order given in Implementation step 2 and wraps from Cancel to the first checkbox; Shift+Tab from the first wraps to Cancel. Space toggles. Arrow keys add no behavior. Enter submits when enabled and does nothing otherwise. Escape cancels outside a composition, the same `onKeyDown` rule `QuestionPanel` passes to `ChoiceQuestionForm` at `web/src/shared/questions/QuestionPanel.tsx:45-51`.
6. Over-cap state: the hint stays normal text linked to the checkbox group with `aria-describedby`; over the cap the only change is that Submit is disabled. No colour change and no live announcement.
7. Accessibility: the checkbox group is named by the question through the screen-reader-only legend without a second copy; the custom field's accessible name is `Type your own answer`; each checkbox is named by its label, following `web/src/shared/questions/ChoiceQuestionForm.tsx:62` and `:100`.
8. Overflow: long option lists and long labels use the fitted-size and full-body-scroll fallback in `web/src/shared/questions/useQuestionPanelFit.ts:44` (`const appliedPercent = overflow ? 100 : percent;`); Submit and Cancel remain pinned.
9. The form adds no new global key binding, so nothing in `help/keys.md` collides.

## Tests

Tests render `PickQuestionForm` directly, so they land and stay green without a dispatch. They go in `web/src/shared/questions/PickQuestionForm.test.tsx`, a `web/src/**/*.test.tsx` file picked up by the `client` vitest project (`vitest.config.ts:78`, `include: ['web/src/**/*.test.{ts,tsx}']`), following the testing-library and userEvent conventions of `web/src/shared/questions/QuestionPanel.test.tsx`.

- `web/src/shared/questions/PickQuestionForm.test.tsx`: a `pick` form renders one checkbox per declared label (requirement 1), each description beneath its row (requirement 3), the custom checkbox and text field named `Type your own answer` (requirement 2), Select all and Clear all buttons (requirements 4 and 5), and every labelled default checked (requirement 7). The hint `Choose up to <n>.` appears only when a cap is passed (requirement 6).
- `web/src/shared/questions/PickQuestionForm.test.tsx`: focus starts on the first checkbox with no defaults and on Submit with a default; Tab walks the controls in Implementation step 2 order and wraps Cancel→first checkbox and Shift+Tab first checkbox→Cancel; Space toggles a checkbox; arrow keys do nothing; Enter submits only when enabled and is inert otherwise; Escape cancels outside a composition. Space or a pointer click on the custom checkbox focuses its field, checking or typing the alternative clears the labels, and checking a label clears the alternative while typed text stays (UI design 3, 4, and 5).
- `web/src/shared/questions/PickQuestionForm.test.tsx`: over the cap the hint stays plain text linked by `aria-describedby` and Submit alone is disabled, with no colour or live-region change; Select all is hidden when the cap is below the option count (UI design 6, and the `isPickSelectAllVisible` selector).
- The state rules are already pinned by `web/src/shared/questions/pick-selection.test.ts` from `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md`; do not duplicate them here. The dispatch-level case in `web/src/shared/questions/QuestionPanel.test.tsx` belongs to `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`; leave that file unchanged here.

## Out of scope

- Dispatching `pick` from `QuestionPanel`, widening `respond`, and the `useFocusOnTabSwitch` exemption, which belong to `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`.
- Server-side validation, serialization, and request parsing, which belong to the earlier subplans `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md` and `add-a-multi-select-checkbox-question-to-the-question-tool-3-pick-answer-validation.md`.
- Arrow-key roving, live-region announcements, new global key bindings, and any change to `ask`, `approve`, or `choose`, all excluded by the source plan.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual check, performable at this commit because the form has no dispatch yet: read `web/src/shared/questions/PickQuestionForm.tsx` beside `web/src/shared/questions/ChoiceQuestionForm.tsx` and `web/src/shared/questions/pick-selection.ts` from `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md`. Confirm the form imports every state decision from that module and declares no answer rule of its own; it renders native checkboxes, not radios, with each description under its row, a custom checkbox and text field named `Type your own answer`, the `Choose up to <n>.` hint only when a cap is passed, and Select all / Clear all as `modal-button`s; Submit and Cancel stay inside `.question-panel-footer`; `data-claims-shift-tab` is present; and `web/src/shared/questions/QuestionPanel.tsx` and `web/src/useFocusOnTabSwitch.ts` are unchanged. A failure looks like a copied answer rule in the component, radios instead of checkboxes, a visible hint with no cap, or footer buttons moved into the scrolling body. The running-app end-to-end check belongs to `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`, once the form is dispatched.
