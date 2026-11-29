# Add pure state logic for the pick form

**Complexity: 5/10** — ~80 added lines in one new pure module, 15 requirements, 19 test scenarios (p=5.60)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md (in `ready/` until promoted to `complete/`)
Depends on: add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md

## Goal

Own every state transition of the checkbox form in one React-free module, so the component stays thin and the answer rules are testable without a render. This subplan adds only `web/src/shared/questions/pick-selection.ts` and its colocated test. The component that consumes the module arrives in `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md` and its dispatch in `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`.

## Requirements

1. The panel must "accept any number of selections" (source requirement 4).
2. A submitted typed alternative "returns the typed text instead of a list": checking or typing the alternative clears every checked label (source requirement 6).
3. Per the user's answer "Zero allowed", Submit stays enabled while no label is checked and no text is typed (source requirement 8).
4. Per the user's answer "Zero allowed", submitting with nothing checked and no typed text returns an empty list (source requirement 9).
5. Per the user's answer "Option order", a returned list holds the checked labels in the order the caller declared them, regardless of the order they were checked (source requirement 11).
6. Per the user's answer "Sends empty list", submitting with `Type your own answer` checked and blank or whitespace-only text sends an empty list (source requirement 19).
7. A non-blank typed alternative is returned trimmed, matching the `choose` form's trimmed submission (source requirement 20).
8. Scope extra chosen by the user: a `--max <n>` caps how many labels can be submitted (source requirement 27).
9. Per the user's answer "Block Submit", every checkbox stays operable under a `--max` cap, so the human can check more labels than the cap (source requirement 39).
10. Per the user's answer "Block Submit", Submit is disabled while more labels are checked than the cap allows (source requirement 40).
11. Scope extra chosen by the user: the panel offers "Select all" and "Clear all" controls (source requirement 28).
12. Per the user's answer "Hide under cap", "Select all" checks every label and clears the typed alternative (source requirement 43).
13. Per the user's answer "Hide under cap", "Clear all" unchecks every label and clears the typed alternative (source requirement 44).
14. Per the user's answer "Hide under cap", "Select all" is hidden when a `--max` is lower than the option count (source requirement 45).
15. Per the user's answer "Hide under cap", "Clear all" is always shown (source requirement 46).

## Design decisions

- Create `web/src/shared/questions/pick-selection.ts` as a pure module: no React, no DOM, no protocol calls. It imports `CUSTOM_ANSWER_LABEL` from `@shared/shared/question-choice`, as `ChoiceQuestionForm.tsx` does at `web/src/shared/questions/ChoiceQuestionForm.tsx:3` (`import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';`). The `@shared` alias maps to `src/` for typechecking (`web/tsconfig.json:14`, `"@shared/*": ["../src/*"]`), for the production build (`web/vite.config.ts:51`), and for the client tests (`vitest.config.ts:73`), so this runtime constant is importable from `web/src/`.
- Model the state as the checked labels, the typed text, and a custom-answer checked flag; name that state type `PickSelectionState`. Name the transitions `initialPickSelection`, `togglePickLabel`, `setPickCustomText`, `setPickCustomChecked`, `selectAllPickLabels`, and `clearAllPickLabels`, and the selectors `isPickSubmitEnabled`, `isPickSelectAllVisible`, and `pickAnswer`. These names are the contract `PickQuestionForm.tsx` imports in `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md`.
- Toggling a label on adds it to the checked set and clears the custom-answer flag but keeps the typed text, so the field still shows what was typed when a label is checked (source plan UI design 4); toggling a label off removes it. Setting the typed text clears the checked labels and sets the custom-answer flag, as the field's own handler does at `web/src/shared/questions/ChoiceQuestionForm.tsx:102-105`. Clearing the text back to blank clears the labels but does not restore them. Select all checks every declared label and clears the flag and text; Clear all unchecks every label and clears the flag and text.
- Derive the answer from the custom-answer flag: when it is set, the answer is the trimmed typed text if non-blank and `[]` otherwise; when it is unset, the answer is the checked labels filtered from the declared `choices` in declaration order, or `[]` when none are checked. No state yields both a string and a list (requirements 2, 4, 6, 7).
- Keep toggling a label independent of the cap: the cap only disables Submit and hides Select all. This is the "Block Submit" answer, not a "disable boxes" rule. Submit is enabled with zero labels and disabled only while the checked count exceeds `max`; Select all is visible when `max` is absent or at least the option count, and Clear all is always shown (requirements 3, 8, 9, 10, 14, 15).
- Read the declared labels from `question.choices` on `PendingQuestionView` (`src/protocol/tab.ts:74`, `choices?` at `:82`) and the defaults and cap from `defaultOptions` and `max`. Do not import `QuestionChoice` from `@shared/protocol`: it is declared at `src/protocol/tab.ts:69` but is absent from the re-export list at `src/protocol.ts:129-141`.
- Land after `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md` and before the form and dispatch subplans. At this commit the module has no consumer, so `$janissary/scripts/run.mjs check-diff` is green without any component or panel change.

## Preserved behavior

None found

## Assumptions

1. `CUSTOM_ANSWER_LABEL` is declared at `src/shared/question-choice.ts:5` as `export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`.
2. The `@shared` alias maps to `src/` for typechecking at `web/tsconfig.json:14` (`"@shared/*": ["../src/*"]`), for the production build at `web/vite.config.ts:51` (`resolve: { alias: { '@shared': ... } }`), and for the client tests at `vitest.config.ts:73`.
3. `QuestionChoice` is the ordered `{ label, description? }` option shape at `src/protocol/tab.ts:69` (`export type QuestionChoice = {`), with `description?: string;` at `:71`.
4. `PendingQuestionView` at `src/protocol/tab.ts:74` (`export type PendingQuestionView = {`) currently declares `choices?` at `:82` and `defaultOption?` at `:84`, but no `defaultOptions` or `max`.
5. Per Implementation step 1 of `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md`, `defaultOptions?: string[]` and `max?: number` are added to `PendingQuestionView` at `src/protocol/tab.ts:74` before this subplan lands, so the module reads both from the pending view without a new wire type.

## Existing functionality

1. `CUSTOM_ANSWER_LABEL` is imported on the client at `web/src/shared/questions/ChoiceQuestionForm.tsx:3` (`import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';`), the same import the new module uses.
2. `QuestionChoice` at `src/protocol/tab.ts:69` (`export type QuestionChoice = {`, `description?: string;` at `:71`) is the shape of the `choices?` list on `PendingQuestionView` at `:82`, from which the module reads labels.
3. `ChoiceQuestionForm` at `web/src/shared/questions/ChoiceQuestionForm.tsx:12` (`export function ChoiceQuestionForm`) is the precedent for the trimmed typed answer at `:21` (`const answer = selection === CUSTOM_ANSWER_LABEL ? customText.trim() : selection;`).
4. The custom field handler at `web/src/shared/questions/ChoiceQuestionForm.tsx:102-105` sets the typed text and the custom selection together, the behavior the `setPickCustomText` transition mirrors.
5. `web/src/shared/questions/` already holds a pure module beside its colocated test: `panel-fit.ts:4` (`export function fitPanelPercent(`) with `panel-fit.test.ts`. The new module and test go in that directory, with no new directory and no barrel.

## Implementation steps

Land the two steps in this order in one commit; each step names `$janissary/scripts/run.mjs check-diff` as its build command and the check that proves it green, and each must leave the tree green. This subplan adds no component, panel, or focus change.

1. Create `web/src/shared/questions/pick-selection.ts` with the `PickSelectionState` type and the six pure transitions named in `Design decisions`: initial state from the declared `choices` and `defaultOptions`, toggle a label, set the typed alternative, set the custom-answer checked flag, Select all, and Clear all. Each transition takes the current state and returns the next state; none mutates its input. No code imports the module at this checkpoint. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. Add the three selectors named in `Design decisions` — `isPickSubmitEnabled`, `isPickSelectAllVisible`, and `pickAnswer` — with the behavior stated in `Design decisions` and `Requirements`. Create the colocated test `web/src/shared/questions/pick-selection.test.ts` covering the scenarios in `Tests`, using plain function calls and no render. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. This subplan supplies the state rules behind the form; it adds no markup and changes no user-visible surface. There is no running-app interaction to exercise until the form lands in `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md` and is dispatched in `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`.
2. The cap never disables a checkbox and never changes colour or announces a live region; it only affects Submit and Select all visibility. The hint, keyboard behavior, and focus rules belong to the form subplan and are not implemented here.

## Tests

All cases are plain function calls in `web/src/shared/questions/pick-selection.test.ts`, a `web/src/**/*.test.ts` file picked up by the `client` vitest project (`vitest.config.ts:78`), with no React render.

- `web/src/shared/questions/pick-selection.test.ts`: initial state checks exactly the labels named in `defaultOptions` with the custom-answer flag unset (source requirement 26, shared with the form subplan); toggling a label clears the alternative flag but keeps the typed text and checking or typing the alternative clears the labels (requirements 1 and 2).
- `web/src/shared/questions/pick-selection.test.ts`: Select all checks every label and clears the alternative, and Clear all unchecks every label and clears the alternative (requirements 12 and 13); Select all is hidden when the cap is below the option count and visible when there is no cap or the cap equals the option count, while Clear all is always shown (requirements 11, 14, and 15).
- `web/src/shared/questions/pick-selection.test.ts`: Submit is enabled with nothing checked, disabled over the cap, and the cap bounds the submitted count (requirements 3, 9, and 10); boxes remain toggleable over the cap (requirement 8).
- `web/src/shared/questions/pick-selection.test.ts`: nothing checked with no typed text yields `[]` (requirement 4); a checked alternative with blank or whitespace-only text yields `[]` (requirement 6); non-blank text is trimmed (requirement 7); labels come out in declaration order despite check order (requirement 5).
- `web/src/shared/questions/pick-selection.test.ts`: every transition returns a new state and leaves its input unchanged, pinning the render-free, non-mutating contract.

## Out of scope

- React components, key handling, focus rules, CSS, and the panel dispatch, which are later subplans. `ChoiceQuestionForm.tsx`, `QuestionPanel.tsx`, and `useFocusOnTabSwitch.ts` are not edited here.
- Server-side answer validation and serialization, and command parsing, which are earlier or separate subplans.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual check: this subplan adds no consumer, so there is no running-app surface to exercise. Read `web/src/shared/questions/pick-selection.ts` and `web/src/shared/questions/pick-selection.test.ts` side by side and confirm that no function imports React or touches the DOM; that toggling a label after typing text clears the custom-answer flag but keeps the text while setting text clears the labels; that a cap equal to the option count still shows Select all while a lower cap hides it; that blank text, with or without the alternative checked, yields `[]`; and that selecting `Conclusion` before `Intro` still yields `["Intro","Conclusion"]`. A missing transition or selector shows up as a failing case in `pick-selection.test.ts`.
