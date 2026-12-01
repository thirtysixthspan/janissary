# Move pick Select all and Clear all into the footer row

**Complexity: 6/10** — ~50 added lines, 6 files, 10 requirements, 10 scenarios (p=5.88)

## Goal

A pick question, whether asked alone or as a step of a batch, shows **Select all** and **Clear all** in the middle of the panel body, between the typed-alternative row and the footer. The request from the PR backlog is to move them onto the footer's own row, beside **Back**, **Next** or **Submit**, and **Cancel**, floated to the left. The panel stays easier to read when the checkbox list is the only thing in the body, and the bulk controls sit where the other panel actions already live.

## Requirements

1. A standalone pick question renders **Select all** and **Clear all** inside the question panel footer, not inside the scrolling body. Source: the PR backlog entry "they should be on the same line as the Back Submit Cancel buttons but floated left."
2. In a standalone pick question, **Select all** and **Clear all** sit on the same row as **Submit** and **Cancel**, on the left side of that row, and **Submit** and **Cancel** stay on the right.
3. In a batch pick step, **Select all** and **Clear all** sit in the batch footer on the same row as **Back**, **Next** or **Submit**, and **Cancel**, on the left side of that row.
4. A batch step of kind `ask`, `approve`, or `choose` shows neither **Select all** nor **Clear all**.
5. **Select all** is hidden when a cap is set and is below the option count. The rule is the one `isPickSelectAllVisible` already applies, in both the standalone and the batch pick.
6. **Clear all** is always shown on a pick question, standalone or batch, whatever the cap.
7. Activating **Select all** checks every declared label and clears the typed alternative. Activating **Clear all** unchecks every label and clears the typed alternative. Both behave as they do today, now from the footer.
8. In a standalone pick, Tab order runs through the checkboxes, the typed-alternative field, **Select all** when shown, **Clear all**, **Submit** when enabled, and **Cancel**, the same order the spec already states.
9. In a batch pick step, Tab order runs the same way through the step's controls, then **Back** when enabled, then **Next** or **Submit**, then **Cancel**.
10. The checkboxes, descriptions, typed-alternative row, and cap hint stay in the scrolling body and nothing else moves there.

## Design decisions

- The two bulk buttons move into one new shared component, `PickActions`, rendered by the footer of each form that shows a pick. The component owns markup only, and its parents decide visibility and handlers. This matches the rule in [[react-code-organization]] that components render and do not decide.
- `PickFieldset` loses its bulk-button props and its `.modal-actions` block, so it renders only the fieldset. Two consumers already use it, `PickQuestionForm` and `BatchStepFields`, and both stop passing the bulk props. The shared fieldset does not need to know a footer exists.
- Floating left is done with a left-hand group that takes `margin-right: auto` inside the existing flex row, not with CSS `float`. The footer's `.modal-actions` is a flex container, and a float on a flex item has no effect. The visible result is the same: the bulk group sits at the left edge of the row and Submit or Back, Next, and Cancel stay at the right.
- The batch step's bulk-action rules go into `batch-steps.ts` as two plain functions, one for select all and one for clear all, that take the step and its current input and return the next input. `BatchQuestionForm` then only wires them. This keeps decisions out of JSX, and it keeps the batch's pick-state seeding in one module. See assumption 6.
- The question spec in `product/specs/agent-questions.md` is updated in the same change, because the footer layout and the Tab order it describes change. Its help is out of scope, because no `help/` page names these buttons.
- No file under `documentation/user-documentation/` or `documentation/developer-documentation/` changes. The task's rule about those trees applies.

## Preserved behavior

1. Select all is hidden when the cap is below the option count. Negative assertion: no cap below the option count may show Select all in either the standalone or the batch pick. Existing test: `hides Select all when the cap is below the option count` in `web/src/shared/questions/PickQuestionForm.test.tsx`.
2. Tab order through the standalone pick walks every control in sequence and wraps from Cancel back to the first checkbox. Negative assertion: no control may be skipped, duplicated, or reordered when the bulk buttons move into the footer. Existing test: `walks every control with Tab and wraps from Cancel to the first checkbox` in `web/src/shared/questions/PickQuestionForm.test.tsx`.
3. Tab and Shift+Tab in a batch wrap through the step and the enabled footer controls. Negative assertion: Tab must not leave the form from the last enabled footer control, and Shift+Tab must not leave it from the first control. Existing test: `wraps Tab and Shift+Tab through the step and the enabled footer controls` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
4. Select all checks every declared label and clears the typed alternative. Negative assertion: Select all must not leave the typed text in place or leave the alternative checked. Existing test: `Select all checks every declared label and clears the alternative` in `web/src/shared/questions/pick-selection.test.ts`.
5. Submit stays disabled over the cap while Clear all stays enabled. Negative assertion: exceeding the cap must not disable Clear all. Existing test: `keeps the hint as plain linked text and disables only Submit over the cap` in `web/src/shared/questions/PickQuestionForm.test.tsx`.

## Assumptions

1. The bulk buttons currently render inside the body fieldset's sibling `.modal-actions` in `web/src/shared/questions/PickFieldset.tsx:92` with the buttons `Select all` and `Clear all` in that block.
2. The footer row is the flex container `.modal-actions` declared as `display: flex; gap: 10px; justify-content: flex-end;` in `web/src/theme.css:684`, so float does not apply to its children.
3. The batch footer renders `Back`, then `Next` or `Submit`, then `Cancel`, in that DOM order, at `web/src/shared/questions/BatchQuestionForm.tsx:139-145`.
4. `formTabStops` in `web/src/shared/questions/form-tab-stops.ts:8` takes the tab stops in DOM order, so moving the buttons into the footer changes the order only if the footer places them differently.
5. A batch pick step's bulk actions use the same rules as the standalone pick, with `pickState` at `web/src/shared/questions/batch-steps.ts:48` supplying the current selection.
6. `pickState` in `web/src/shared/questions/batch-steps.ts:48` is private today, so the new batch helpers can live in that module without re-deriving the selection.

## Existing functionality

1. `selectAllPickLabels` and `clearAllPickLabels` in `web/src/shared/questions/pick-selection.ts:41` and `:45` carry the state transitions for the two buttons, and the component reuses them as they are.
2. `isPickSelectAllVisible` in `web/src/shared/questions/pick-selection.ts:54` decides whether Select all shows, and the component reuses it.
3. The footer classes `.question-panel-footer` and `.modal-actions` in `web/src/theme.css:705` and `:684` hold the footer row, and the new group sits inside the existing `.modal-actions`.
4. `initialPickSelection` in `web/src/shared/questions/pick-selection.ts:16` seeds a standalone pick, and `pickState` in `web/src/shared/questions/batch-steps.ts:48` does the same for a batch step.
5. `formTabStops` in `web/src/shared/questions/form-tab-stops.ts:8` already drives batch Tab wrapping.

## Implementation steps

Land the change in two checkpoints, so each leaves `$janissary/scripts/run.mjs check-diff` green.

Checkpoint one adds the new pieces without removing anything. Create `web/src/shared/questions/PickActions.tsx` as a presentational component. It takes a visibility flag and two callbacks, renders a group with the class `pick-question-actions` holding **Select all** when the flag is set and **Clear all** always, and uses `modal-button` like the surrounding buttons. In `web/src/shared/questions/batch-steps.ts`, export `pickState` unchanged, and add two pure functions: one returns the step input with every declared label checked and the alternative cleared, and one returns the step input cleared. Both take the step and the current input and reuse `pickState`, `selectAllPickLabels`, and `clearAllPickLabels`. Add their tests before anything depends on them.

Checkpoint two moves the buttons. Remove the bulk-button props and their `.modal-actions` block from `PickFieldset.tsx`, so the component renders the fieldset alone. In `PickQuestionForm.tsx`, render `PickActions` inside the existing footer `.modal-actions` before the **Submit** button, so the DOM order is Select all, Clear all, Submit, Cancel. In `BatchStepFields.tsx`, drop the bulk props that the pick case passes. In `BatchQuestionForm.tsx`, when the current step is a pick, render `PickActions` inside the footer `.modal-actions` before **Back**, wired to the batch step functions, with visibility from `isPickSelectAllVisible` on the step converted through `asPickQuestion`. Other kinds render no `PickActions`. In `web/src/theme.css`, add a rule for `.pick-question-actions` that gives it `display: flex`, `gap: 10px`, and `margin-right: auto`, so the group sits at the left of the footer row.

In `product/specs/agent-questions.md`, make three edits in the same checkpoint. The batch footer paragraph at line 52 gains a sentence saying that a pick step adds **Select all** and **Clear all** at the left of the footer row. The pick form paragraph at line 58 moves those two buttons from the body into the footer row, and it keeps the cap rule that hides **Select all**. The Tab-order sentence at line 74 keeps its order but says the two buttons sit in the footer. Keep every file under the 200-line limit, and extract if one would cross it.

## User interface

1. A standalone pick panel shows its checkboxes, descriptions, typed-alternative row, and cap hint in the body, with no buttons among them.
2. Below the body, the footer row reads, from left to right: **Select all** when shown, **Clear all**, and then **Submit** and **Cancel** at the right edge of the row.
3. A batch pick step shows the same two buttons at the left of its footer row, with **Back**, **Next** or **Submit**, and **Cancel** to their right in that order.
4. A batch `ask`, `approve`, or `choose` step's footer is unchanged: **Back**, **Next** or **Submit**, and **Cancel**.
5. Over-cap and capped states keep the existing behavior: the `Choose up to <n>.` hint stays in the body, **Select all** is hidden when the cap is below the option count, and **Clear all** stays enabled.
6. Focus, Enter, and Escape rules are unchanged, and the focus starting points named in the spec still hold.
7. The bulk group uses the existing `modal-button` styling, with the same 10px spacing as the footer.

## Tests

1. `web/src/shared/questions/PickActions.test.tsx` covers requirement 5 and requirement 6 directly: Select all renders when visible and is absent when hidden, Clear all renders in both cases, and each button calls its own callback once.
2. `web/src/shared/questions/batch-steps.test.ts` covers requirement 7 for batch: the select-all step function returns every declared label checked with the alternative cleared, and the clear-all step function returns an empty checked list and a cleared alternative.
3. `web/src/shared/questions/PickQuestionForm.test.tsx`: replace the test `offers Select all and Clear all inside the scrolling body` with one that asserts both buttons sit inside `.question-panel-footer` and outside `.question-panel-body`, covering requirement 1. Replace `pins only Submit and Cancel in the footer` with one that asserts the footer holds Select all, Clear all, Submit, and Cancel in that DOM order with no checkbox or fieldset, covering requirements 2 and 8.
4. `web/src/shared/questions/BatchStepFields.test.tsx`: in `renders a pick step with the cap hint and both bulk buttons`, drop the two bulk-button assertions and assert that neither button is rendered by the step fields, covering requirement 1 for batch.
5. `web/src/shared/questions/BatchQuestionForm.test.tsx`: add tests that a pick step's footer shows both buttons to the left of Back, covering requirement 3 and requirement 9; that an `ask`, `approve`, and `choose` step shows neither button, covering requirement 4; that Select all over a cap below the option count is absent, covering requirement 5; and that Select all and Clear all update the checkboxes, covering requirement 7 in the batch form.
6. The existing tests named under Preserved behavior run unchanged and must pass.

## Out of scope

This change does not alter the labels of the buttons, the cap rules, the draft or submit payloads, the batch focus rules, or the Enter and Escape handling. It adds no bulk buttons to `approve`, `choose`, or `ask` steps. It does not rewrite the footer for other panels, and it does not add wrapping for narrow widths beyond the existing flex row. It does not touch `help/` pages, because no help page names these buttons, and it does not edit `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.

Then perform this manual check against the running app. Start the app, open a tab, and type a standalone pick on its command line: `question pick "Which sections?" --max 2 Intro Body Conclusion`, with each option on the line as its own argument as the spec shows. The panel should show three checkboxes and the typed-alternative row in the body, with no buttons in the body. The footer row should read **Select all** and **Clear all** at the left and **Submit** and **Cancel** at the right, all on one line. Because `--max 2` is below the option count of three, **Select all** should be absent while **Clear all** stays. A failure looks like the bulk buttons appearing above the footer, on a second line under the checkboxes, or at the right of **Submit**. For the batch, type `question batch` with a `pick` step as the middle step and confirm that the footer holds **Select all** and **Clear all** on the left and **Back**, **Next**, and **Cancel** on the right, while an `ask` step shows the familiar three-button footer alone.
