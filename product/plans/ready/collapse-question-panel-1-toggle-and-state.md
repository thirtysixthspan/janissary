# Collapse the question panel: toggle button and collapsed state

**Complexity: 5/10** — ~75 added lines, 3 files, 6 requirements (p=5.37)

## Goal

Source plan: `./product/plans/complete/collapse-question-panel.md`. This first subplan adds the collapse mechanism itself: a chevron button in the question panel's upper right corner toggles the panel between its full form and a collapsed state in which the form is hidden but kept mounted. It depends on no earlier subplan. The requirements below renumber source requirements 1, 2, 3, 8, 9, and 10 in that order. Later subplans make the collapsed bar fit in place, add double-click and focus behavior, keyboard loops, section navigation, and animation; this subplan leaves the panel's size fit unchanged, so the frame keeps its expanded fitted size, with empty space below the header row, until `collapse-question-panel-2-fit-collapsed-bar.md` lands.

## Requirements

1. The question panel shows a collapse button in its upper right corner. Source: "add a collapse button to the upper right hand corner of the question dialog".
2. Clicking the button while the panel is expanded collapses the panel. Source: "causes the dialog to roll up to just a single bar".
3. Clicking the button while the panel is collapsed restores the full panel. Source: "causes the single bar to roll back to a dialog when clicked again".
4. Text and selections entered before collapsing are still there after expanding. Source: "Back to the control you were using", "for example the text field with your half-typed answer".
5. Returning to a tab whose question is still pending shows the full panel, even if it was collapsed when the user left. Source: "The full dialog again".
6. A question that replaces a collapsed one on the same tab opens as a full panel with its normal starting focus. Source: "As a full dialog".

## Design decisions

- Keep the question form mounted while collapsed, because the forms hold typed text and selections in local state and unmounting would lose them. Hide one new wrapper element around the batch title and the form with conditional inline display, `display: contents` while expanded and `display: none` while collapsed, the way mounted tab bodies are hidden (Existing functionality 2), so title and form hide together and the title and form keep their existing flex layout while expanded. Do not put the `hidden` attribute on `.question-panel-content` itself, because its `display: flex` at `web/src/theme.css:725` would override `hidden`. This carries the source plan's settled design for requirements 2, 3, and 4 above.
- Use one native `type="button"` button that stays mounted in both states and carries `aria-expanded={!collapsed}`, true while full and false while collapsed. Its `aria-label` and its `title` are both set to the same state-dependent text (Existing functionality 3 and 4), so its accessible name is its tooltip text and changes with the state: chevron up, `rollUpIcon`, with text `Roll up question` while full, and chevron down, `rollDownIcon`, with text `Roll down question` while collapsed. The header component is presentational: it receives the collapsed flag, one toggle callback, and a panel-owned button ref, forwards the ref to the native button element, and calls the toggle callback on click, so later subplans can focus the button or place it in a Tab loop without the header owning state; it never takes focus on mount. This carries requirements 1, 2, 3, and 6 above.
- Store the id of the collapsed question in a new hook, `useCollapsedQuestion`, which takes the shown question's id (or `undefined` when none is shown) and returns the collapsed flag with `collapse` and `expand`. Treat the panel as collapsed only while the stored id matches the question shown, and forget the stored id as soon as a different question, or none, is shown, so no later render of the earlier question can revive its collapsed state. Forgetting is needed only on the direct centre switch, where the one panel instance is reused between two tabs that both have questions (Assumptions 5): leaving to a tab with no question unmounts the centre panel (Assumptions 7), and a docked panel unmounts while its tab is not active (Assumptions 6), so those returns already mount a full panel. This carries requirements 5 and 6 above.
- The collapsed state is view-local and lives in the panel, so no protocol type changes.
- Render the header row as the first child of the dialog, above the batch title. `ModalDialog` draws its `title` before its children (Assumptions 4), so `QuestionPanel` stops passing `title` and renders the same `.modal-title` element itself only when `panelTitle` is defined, inside the form wrapper, so title and form hide together and a single question still has no title line. `ModalDialog` and its other callers do not change.
- Add the chevron icons to `web/src/shared/icons.ts` as `rollUpIcon` (from `faChevronUp`) and `rollDownIcon` (from `faChevronDown`) in the central icon registry's solid-icon export, and put all new panel code in `web/src/shared/questions/` per the React code organization guideline, importing the icons by those semantic names rather than from `@fortawesome/*` directly.
- Move the panel's top padding into the header row: beside the other `.question-panel` rules in `web/src/theme.css`, the panel's own top padding becomes `0` and the header row, which does not shrink, carries the former 16px top padding from `.modal` (Assumptions 8) and aligns its button at the right end, so the button sits at the same spot in both states. The button is styled like the flat muted icon buttons of the file navigator's header (`.files-collapse-all`), with the same hover colour, and keeps its own size.

## Preserved behavior

1. A new question puts keyboard focus where its kind does today, and focus must never start on the collapse button. Pinned by `focuses the text input on render for an ask question` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The panel is non-modal, at `web/src/shared/questions/QuestionPanel.tsx:82`, `modal={false}`.
2. Only a batch has a title, at `web/src/shared/questions/QuestionPanel.tsx:30`, `const panelTitle = question?.kind === 'batch'`.
3. State tied to one question's id already exists in the panel, at `web/src/shared/questions/QuestionPanel.tsx:27`, `reportedStep`.
4. `ModalDialog` draws its title before its children, at `web/src/shared/ModalDialog.tsx:20`, `{title !== undefined && <div className="modal-title">{title}</div>}`.
5. A centre question's panel is one reused instance, at `web/src/MountedViewLayers.tsx:129`, `<QuestionPanel ref={questionPanelRef} question={current.pendingQuestion}`.
6. A docked tab's panel is rendered inside that tab's own body only while that tab is active, at `web/src/plugins/PluginBody.tsx:152`, `dock !== null && active && pendingQuestion`.
7. The centre panel is rendered only while the current tab has a pending question, at `web/src/MountedViewLayers.tsx:128`, `{current?.pendingQuestion && (`.
8. Every dialog, including the question panel, takes its padding from `.modal`, at `web/src/theme.css:699`, `padding: 16px 20px;`.

## Existing functionality

1. The question panel used by both centre tabs and docked plugin tabs, at `web/src/shared/questions/QuestionPanel.tsx:82`, `className="question-panel"`.
2. Hiding a mounted body with inline display, at `web/src/shared/tab/MountedTabBody.tsx:31`, `display: isVisible ? 'flex' : 'none'`.
3. An icon button carrying its collapsed state in ARIA, at `web/src/plugins/diff/FileViewControl.tsx:18`, `aria-expanded={!collapsed}`.
4. An icon button whose accessible name and tooltip are the same text, at `web/src/editor/EditorLines.tsx:28`, `aria-label="Accept" title="Accept"`.
5. The central icon registry, at `web/src/shared/icons.ts:22`, `faCaretDown as expandedIcon`.

## Implementation steps

1. Add `rollUpIcon` (`faChevronUp`) and `rollDownIcon` (`faChevronDown`) to the solid-icon export in `web/src/shared/icons.ts`. Add `web/src/shared/questions/useCollapsedQuestion.ts` exporting `useCollapsedQuestion`, which owns the collapsed question id, forgets it when the shown id changes to a different question or to none, and returns the collapsed flag with `collapse` and `expand`; `collapse` stores the currently shown id and `expand` clears it. Add `web/src/shared/questions/QuestionPanelHeader.tsx` exporting the presentational `QuestionPanelHeader`, which renders only the button at its right end in both states (the collapsed bar text is added by `collapse-question-panel-2-fit-collapsed-bar.md`), takes the collapsed flag, one toggle callback, and the panel-owned button ref, forwards that ref to its native button, chooses `rollUpIcon` and `Roll up question` while expanded and `rollDownIcon` and `Roll down question` while collapsed for both the icon and the `aria-label`/`title` text, and calls the toggle callback on click. In `web/src/shared/questions/QuestionPanel.tsx`, call the hook and create the button ref before the `if (!question) return null` early return, passing `question?.id`, derive the toggle callback as `collapse` while expanded and `expand` while collapsed, render the header as the first child of the dialog, stop passing `title` to `ModalDialog`, and render the `.modal-title` element only when `panelTitle` is defined, inside a new wrapper element (class `question-panel-form-wrapper`) around the title and the form as rendered today, with inline `display: contents` while expanded and `display: none` while collapsed. In `web/src/theme.css`, beside the other `.question-panel` rules, set the panel's top padding to `0`, give the non-shrinking header row the former 16px top padding and right-aligned button, and style the button like `.files-collapse-all` including its hover colour; the wrapper itself gets no `display` rule in the stylesheet, since its inline style controls it. The size fit in `useQuestionPanelFit.ts` does not change in this subplan. Update the "Question panel" section of `product/specs/agent-questions.md` and `help/question.md` for the collapse button in the same change. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The question panel (`web/src/shared/questions/QuestionPanel.tsx`) on centre tabs and on docked plugin tabs. The full panel starts with a header row that holds only the button at its right end; the row is otherwise empty for every kind of question, and a batch's title keeps its own line below the row. The button does not move between the two states. It shows a chevron pointing up with tooltip `Roll up question` while full and a chevron pointing down with tooltip `Roll down question` while collapsed, and its accessible name is that tooltip text with `aria-expanded` true while full and false while collapsed. While collapsed the batch title and the form controls disappear at once, leaving only the header row in the still full-size frame; the shrinking of the frame to a single bar, with bar text, is delivered by `collapse-question-panel-2-fit-collapsed-bar.md`. A question that is answered, cancelled, or withdrawn while collapsed removes the panel as it does today.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`, new cases: the button starts named `Roll up question` with `aria-expanded` true; clicking it collapses to named `Roll down question` with `aria-expanded` false, the form wrapper at `display: none` and the form controls out of the accessibility queries, and clicking again expands back to the first name and state (requirements 1 to 3). A half-typed answer in an `ask` field and a radio selection in a `choose` form each survive a collapse and expand through the kept-mounted form (requirement 4). By rerendering one mounted panel with a different question object, without unmounting: a collapsed question replaced by another question shows the new one full with its normal starting focus, not on the button (requirement 6, Preserved behavior 1), and switching back to the first question also shows it full (requirement 5). A batch's `.modal-title` sits inside the wrapper, hidden while collapsed and shown again on expand, in addition to the existing batch-title cases in the same file, which keep passing unchanged (a single question still has no `.modal-title`).
- `web/src/shared/questions/QuestionPanel.test.tsx`, existing case kept passing: the preserved starting-focus test named in Preserved behavior 1.

## Out of scope

- Fitting the collapsed panel to a single bar in place, and the collapsed bar's text: `collapse-question-panel-2-fit-collapsed-bar.md`.
- Double-clicking the bar or the header row: `collapse-question-panel-3-double-click-bar.md`.
- Moving focus on collapse or expand, including the panel handle's `focusCancel` while collapsed, Escape while the button or bar has focus, and the button's place in Tab loops: `collapse-question-panel-4-focus-collapse-expand.md` and `collapse-question-panel-5-tab-loop-escape-bar.md`.
- Section navigation stops, animation, and reduced motion: `collapse-question-panel-6-section-nav-bar-stop.md` and `collapse-question-panel-7-roll-animation.md`.
- A keyboard shortcut for collapsing, a waiting marker on the bar, remembering the collapsed state across tab switches or page reloads, one shared Tab loop for the five layouts, and moving or resizing the panel by dragging.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch instance, ask a question in a tab, type a half-answer, click the chevron in the panel's upper right corner, and confirm the form hides and the button's tooltip and `aria-expanded` change; click again and confirm the half-answer is still in the field. Switch to another tab and back and confirm the full panel returns. The change has failed if the typed answer is lost, the panel stays collapsed after switching tabs, or focus lands on the new button for a fresh question. Update the "Question panel" section of `product/specs/agent-questions.md` and `help/question.md` for the collapse button in the same change.
