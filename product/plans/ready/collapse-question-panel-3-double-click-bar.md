# Double-click the question bar and header row to toggle

**Complexity: 2/10** — ~18 added lines, 1 file, 3 requirements (p=4.32)

## Goal

Source plan: `./product/plans/complete/collapse-question-panel.md`. This subplan adds double-click toggling: double-clicking the collapsed bar restores the full panel, double-clicking the header row of the full panel collapses it, and a single click on the bar outside the button does nothing. It depends on `collapse-question-panel-1-toggle-and-state.md` (the header row and toggle) and `collapse-question-panel-2-fit-collapsed-bar.md` (the one-line bar the double-click lands on), both of which must land first.

## Requirements

1. Double-clicking the collapsed bar restores the full panel. Source: settled answer, "The button, or a double-click on the bar".
2. A single click on the collapsed bar outside the button leaves the panel collapsed. Source: the same answer.
3. Double-clicking the header row of the full panel collapses it, and the whole row takes the double-click. Source: settled answers, "Double-click to roll up" and "The whole row takes the double-click".

## Design decisions

- The header row owns the double-click behavior in both states: the row container handles a double-click anywhere on it except the button and calls the same toggle callback the button uses, collapsing the full panel or restoring the collapsed one with no new state and no branching in this subplan (Assumptions 1 and 3). Because the row goes through that same toggle path, the focus rules added later by `collapse-question-panel-4-focus-collapse-expand.md` cover double-click toggles with no double-click-specific focus handling here.
- No click handler is put on the row, so a single click on the row outside the button toggles nothing in either state. This carries requirement 2 above.
- A double-click that lands on the button is ignored by the row handler, because the button's two clicks have already toggled the panel twice. The test for "on the button" is whether the event target is inside a button element, following the pattern at `web/src/shared/questions/BatchQuestionForm.tsx:86`, `event.target.closest('button')`, so a double-click on the chevron icon inside the button counts as on the button, not only a double-click whose target is the button element itself. This relies on the button staying mounted in both states, so the second of its two clicks still lands on it (Assumption 2).
- The row cancels the default action of every mouse press outside the button, so a press there neither selects text nor takes focus from the tab behind the panel, and focus stays where it was; cancelling the press default does not stop the double-click event, which still toggles. The button's own press keeps its default behavior. This carries requirements 1 and 3 above.

## Preserved behavior

None found.

## Assumptions

1. The header row is delivered by `collapse-question-panel-1-toggle-and-state.md` and accepts the collapsed flag, the toggle callback, and a button ref, at `collapse-question-panel-1-toggle-and-state.md:49`, `accepting the collapsed flag, the toggle callback, and a button ref`.
2. The button stays mounted in both states, at `collapse-question-panel-1-toggle-and-state.md:21`, `stays mounted in both states`.
3. The collapsed bar text is rendered by that same header row while collapsed, at `collapse-question-panel-2-fit-collapsed-bar.md:21`, `The header row renders this text at its left while collapsed`.
4. The panel is non-modal, at `web/src/shared/questions/QuestionPanel.tsx:82`, `modal={false}`, so cancelling a press on the row itself cannot trap input meant for controls outside the panel.

## Existing functionality

1. The header row and its toggle callback, in `QuestionPanelHeader.tsx`, `QuestionPanelHeader`, delivered by `collapse-question-panel-1-toggle-and-state.md:49`, `accepting the collapsed flag, the toggle callback, and a button ref`.
2. The collapsed bar text in that row, delivered by `collapse-question-panel-2-fit-collapsed-bar.md:21`, `The header row renders this text at its left while collapsed`.
3. Testing whether a pointer event target is inside a button, including inside its icon, at `web/src/shared/questions/BatchQuestionForm.tsx:86`, `event.target.closest('button')`.
4. Cancelling a mouse press so it neither selects text nor moves focus, at `web/src/shared/model-search/ModelSearchList.tsx:46`, `onMouseDown={(event) => event.preventDefault()}`.

## Implementation steps

1. Extend `QuestionPanelHeader.tsx` so its row container handles double-click in both states through the existing toggle callback: ignore the double-click when its target is inside a button (Existing functionality 3), otherwise call the toggle callback once. Put no click handler on the row, so a single click outside the button toggles nothing. Add a mouse-down handler on the same row container that cancels the default action only when the press target is outside a button, leaving the button's own press untouched (Existing functionality 4). No change to `QuestionPanel.tsx` is needed beyond the toggle callback it already passes, no new module or prop is added, and the header file stays well under the 200-line limit. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The header row of the full panel (empty except the button) and the collapsed bar (question text plus button) both take a double-click over their whole width, in centre and docked panels alike, including while the row stays pinned at the top of a scrolling full panel. A single click on the row outside the button leaves the panel in the state it was in, collapsed or full. Double-clicking the button itself, including on its chevron icon, still toggles through the button's own clicks, twice, ending where it started from either state. A mouse press on the row outside the button does not select the bar text or steal focus from the tab behind. This subplan adds no visual change, cursor, or tooltip text.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`, rendering through `QuestionPanel` with a `userEvent.setup()` instance and asserting state from the toggle button's accessible name and `aria-expanded`: collapse by double-clicking the full panel's header row outside the button (requirement 3); restore by double-clicking the collapsed bar text, targeted inside the header row because the kept-mounted hidden form repeats the question text in the DOM (requirement 1); a single click on the collapsed bar leaving it collapsed and a single click on the full header row leaving it full (requirement 2); a double-click on the toggle button leaving the state unchanged from its two clicks, and a double-click event on the chevron icon inside the button leaving the state unchanged (requirement 3); a mouse press on the row outside the button whose default is prevented, and a mouse press on the button whose default is not prevented (requirements 1 and 3).

## Out of scope

- The button toggle, state, fit, and bar text: `collapse-question-panel-1-toggle-and-state.md` and `collapse-question-panel-2-fit-collapsed-bar.md`.
- Focus movement on collapse and expand, Enter and Space on the focused bar button, Escape, Tab loops, section navigation, and animation: `collapse-question-panel-4-focus-collapse-expand.md`, `collapse-question-panel-5-tab-loop-escape-bar.md`, `collapse-question-panel-6-section-nav-bar-stop.md`, and `collapse-question-panel-7-roll-animation.md`.
- A keyboard shortcut for collapsing.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch instance, double-click the empty header row of a full question panel and confirm it collapses to the bar; single-click the bar text and confirm it stays collapsed; double-click the bar text and confirm the full panel returns; double-click the chevron itself and confirm the panel ends in the state it started in. The change has failed if a double-click on the button leaves the panel in the wrong state or a press on the bar selects text or moves focus. Update the "Question panel" section of `product/specs/agent-questions.md` and `help/question.md` for double-click toggling in the same change.
