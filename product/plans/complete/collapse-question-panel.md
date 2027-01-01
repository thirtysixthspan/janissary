# Collapse the question panel to a single bar

**Complexity: 7/10** — ~230 added lines, 10 files, 23 requirements (p=7.34)

## Goal

"The goal of the feature is to allow the user to view content in the tab behind the dialog." A pending question covers the tab it belongs to, so the material needed to answer it is often hidden under the question. A button in the panel's upper right corner rolls the panel up to one bar, in place, and rolls it back down when clicked again.

## Requirements

1. The question panel shows a collapse button in its upper right corner. Source: "add a collapse button to the upper right hand corner of the question dialog".
2. Clicking the button while the panel is expanded collapses it to a single bar. Source: "causes the dialog to roll up to just a single bar".
3. Clicking the button while the panel is collapsed restores the full panel. Source: "causes the single bar to roll back to a dialog when clicked again".
4. While the panel is collapsed, the tab content it covered below the bar is visible and takes pointer input. Source: "allow the user to view content in the tab behind the dialog".
5. Collapsing keeps the panel's top edge and width where they were and changes only its height. Source: settled answer, "the dialog's top edge and width stay put, and only its height shrinks".
6. The collapsed bar shows the question text on one line, cut off with an ellipsis when it does not fit. Source: settled answer, "The question text on one line, cut off with an ellipsis".
7. For a batch, the collapsed bar shows the step title `Question <n> of <total>` and then the current step's question. Source: settled answer, "A batch shows its step title and then the current step's question."
8. Text and selections entered before collapsing are still there after expanding. Source: settled answer, "Back to the control you were using", "for example the text field with your half-typed answer".
9. Returning to a tab whose question is still pending shows the full panel, even if it was collapsed when the user left. Source: settled answer, "The full dialog again".
10. A question that replaces a collapsed one on the same tab opens as a full panel with its normal starting focus. Source: settled answer, "As a full dialog".
11. Escape pressed while keyboard focus is on the collapsed bar cancels the question, or the whole batch. Source: settled answer, "Cancel the question".
12. Double-clicking the collapsed bar restores the full panel. Source: settled answer, "The button, or a double-click on the bar".
13. A single click on the collapsed bar outside the button leaves the panel collapsed. Source: the same answer.
14. Double-clicking the header row of the full panel collapses it. Source: settled answers, "Double-click to roll up" and "The whole row takes the double-click".
15. Collapsing moves keyboard focus to the tab behind the panel: the harness terminal, or the command line on other tabs. Source: settled answer, "To the tab behind it".
16. Expanding moves keyboard focus back to the control that had it before the panel was collapsed. Source: settled answer, "Back to the control you were using".
17. When no panel control had focus before collapsing, or that control can no longer take it, expanding applies the question kind's normal starting focus. Source: the same answer.
18. While a question is collapsed, Shift+Tab section navigation stops on its bar right after the section that holds it. Source: settled answer, "Shift+Tab stops on the bar".
19. Enter or Space on the focused bar button restores the full panel. Source: settled answer, "Enter or Space rolls it down".
20. In a shell tab with a collapsed question, Shift+Tab cycles from the terminal to the command bar, to the collapsed bar, and back to the terminal. Source: settled answer, "Add the bar to the shell's own cycle".
21. In the full panel, the button comes between Cancel and the first control in the Tab and Shift+Tab loop of all five layouts. Source: settled answer, "Between Cancel and the first control".
22. Collapsing and expanding animate the panel's height for about 150 ms. Source: settled answer, "The frame glides and resizes, about 150 ms".
23. When the system asks for reduced motion, collapsing and expanding happen at once. Source: settled answer, "turned off when the system asks for reduced motion".

## Design decisions

- Keep the question form mounted while collapsed and hide it with `display: none`, the way mounted tab bodies are hidden. The forms hold typed text and selections in local state, so unmounting would lose them, and `display: none` also takes the hidden controls out of the tab order and the accessibility tree. Use a wrapper element around the form, because `.question-panel-content` sets `display: flex` and would override the `hidden` attribute. The wrapper is `display: contents` while expanded so the panel's flex layout is unchanged. Sources: https://react.dev/learn/preserving-and-resetting-state, https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/display, https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/hidden, https://thoughtspile.github.io/2018/12/02/react-keep-mounted
- Use one native button that stays mounted in both states and carries `aria-expanded`. Its accessible name is its tooltip text, so it changes with the state. Source: settled answer, "Use the tooltip text as the name". Supporting sources for the pattern: https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/, https://adrianroselli.com/2020/05/disclosure-widgets.html, https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-expanded
- Never measure the form while it is hidden. The size fit is off while collapsed and runs again in the same layout effect on expand, before the browser paints. Sources: https://react.dev/reference/react/useLayoutEffect, https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/offsetHeight, https://discuss.codemirror.net/t/force-rendering-when-the-editor-is-not-visible/3574
- The size fit pins the panel's top edge with an explicit offset in both states, in place of vertical flex centering. The offset is the one centering gives today, so the full panel does not move. The full panel keeps its pixel width and height, which existing tests pin. On collapse the hook rewrites the width and offset as the same percentages of the layer, so the bar follows a resized tab without an observer.
- Store the id of the collapsed question and treat the panel as collapsed only while that id matches the question shown. Clear it as soon as a different question is shown, because the centre panel instance is reused when the user switches directly between two tabs that both have questions, and the id alone would bring the first one back collapsed. Source: settled answer, "Store the question's id, and forget it when another question shows". Supporting sources: https://react.dev/learn/you-might-not-need-an-effect, https://tkdodo.eu/blog/deriving-client-state-from-server-state, https://kentcdodds.com/blog/dont-sync-state-derive-it
- Keep each form's own Tab handling and add the button to each of them, rather than moving all five layouts to one shared loop. Source: settled answer, "Keep each layout's Tab code and add the button to each".
- The collapsed state is view-local and lives in the panel, so no protocol type changes.
- Animate with the browser's `Element.animate`, not a CSS transition. The size fit sets `height` to `auto` and back many times while it measures, and a transition on `height` would disturb those measurements.
- While collapsed, the panel handle's `focusCancel` focuses the bar's button, because Cancel is hidden and cannot take focus. This covers the one remaining caller that can run while collapsed, closing a nested harness tab from the strip.
- Expanding restores focus once per expand. The restore consumes the armed recording before it focuses the recorded control or the starting-focus fallback, so a later snapshot or batch step change never moves focus back after the user has moved it elsewhere.
- The collapsed bar button intercepts no Tab chord and claims no Shift+Tab while collapsed, leaving forward Tab to normal traversal and Shift+Tab to section navigation. A press or double-click on the button's chevron icon counts as on the button, as the icon is its hit target.
- Section and bar stop advance has one owner, the stop list in `useSectionNav`. When the section holding focus is no longer present, advance lands on the center stop through the production handler. From the collapsed bar, the terminal leg applies only when the question tab's terminal sits inside an element that claims Shift+Tab (a shell tab); a non-claiming terminal is passed over for the following section stop.
- A toggle records the panel's on-screen height for the shown question only, and the layout effect consumes and clears that recording before its question-id guard, so a recording made for one question never animates another and is not replayed when the first question returns. Initial mount, a replacement question, and a batch step change record nothing and do not glide.
- The panel carries `position: relative`, so the fit hook's inline `top` offset governs in both states: pixels while expanded, the same edge as a percentage while collapsed.

## Preserved behavior

1. A new question puts keyboard focus where its kind does today. Focus must never start on the collapse button. Pinned by `focuses the text input on render for an ask question` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. Tab and Shift+Tab stay inside the full panel. Neither key may move focus to another application section from a control in the panel. Pinned by `moves from Cancel to the last option instead of cycling sections` in `web/src/useSectionNav.question.test.tsx`.
3. The full panel grows to fit its content. A scroll bar must never appear at a fitted size. Pinned by `grows a long question panel until its body no longer scrolls` in `web/src/shared/questions/QuestionPanel.test.tsx`.
4. The panel is non-modal. It must never block or trap input meant for other controls. Pinned by `is non-modal and does not trap unrelated input` in `web/src/shared/questions/QuestionPanel.test.tsx`.
5. Escape inside the full panel cancels the question. An Escape that belongs to an input-method composition must never cancel it. Pinned by `Escape during IME composition ($composition) on the ask textbox does not answer` in `web/src/shared/questions/QuestionPanel.test.tsx`.
6. When a question resolves while focus is in the panel, focus returns to that tab's harness terminal. Focus must never be left on the page body. Pinned by `focuses the same harness terminal when its focused question panel goes away` in `web/src/useQuestionFocusReturn.test.tsx`.

## Assumptions

1. The panel is non-modal, at `web/src/shared/questions/QuestionPanel.tsx:82`, `modal={false}`.
2. Only a batch has a title, at `web/src/shared/questions/QuestionPanel.tsx:30`, `const panelTitle = question?.kind === 'batch'`.
3. The fit writes the panel's height inline, at `web/src/shared/questions/useQuestionPanelFit.ts:46`, `panel.style.height`.
4. The fit's observer watches the layer and not the panel, at `web/src/shared/questions/useQuestionPanelFit.ts:55`, `observer.observe(layer)`.
5. A centre question's panel is one reused instance, at `web/src/MountedViewLayers.tsx:129`, `<QuestionPanel ref={questionPanelRef} question={current.pendingQuestion}`.
6. A docked tab's panel is rendered inside that tab's own body, at `web/src/plugins/PluginBody.tsx:153`, `<QuestionPanel question={pendingQuestion} client={client} />`.
7. Every centre tab body carries its label in the DOM, at `web/src/shared/tab/MountedTabBody.tsx:25`, `data-tab-label={tab.label}`.
8. Every docked plugin body carries its label in the DOM, at `web/src/plugins/DockedPluginBody.tsx:32`, `data-tab-label={tab.label}`.
9. A shell tab claims Shift+Tab for its whole body, at `web/src/plugins/shell/ShellTab.tsx:164`, `<div className="tab-body shell-tab" data-claims-shift-tab>`.
10. `ModalDialog` draws its title before its children, at `web/src/shared/ModalDialog.tsx:20`, `{title !== undefined && <div className="modal-title">{title}</div>}`.
11. The app's shared input reference cannot focus a shell's command line, because the shell keeps its own, at `web/src/plugins/shell/ShellTab.tsx:38`, `const inputReference = useRef<HTMLTextAreaElement>(null)`.

## Existing functionality

1. The question panel used by both centre tabs and docked plugin tabs, at `web/src/shared/questions/QuestionPanel.tsx:82`, `className="question-panel"`.
2. Hiding a mounted body with inline display, at `web/src/shared/tab/MountedTabBody.tsx:31`, `display: isVisible ? 'flex' : 'none'`.
3. An icon button with a changing tooltip and its state in ARIA, at `web/src/plugins/diff/FileViewControl.tsx:18`, `aria-expanded={!collapsed}`.
4. Finding a form's tab stops in order, including the checked radio of a group, at `web/src/shared/questions/form-tab-stops.ts:8`, `export function formTabStops`.
5. State tied to one question's id, at `web/src/shared/questions/QuestionPanel.tsx:27`, `reportedStep`.
6. Focusing a section through the DOM, at `web/src/useSectionNav.ts:46`, `function focusSection`.
7. The command bar's stable marker, at `web/src/shared/command-bar/CommandBarShell.tsx:63`, `data-command-bar`.
8. Finding the tab that encloses an element, at `web/src/shared/tab-label-lookup.ts:2`, `export function enclosingTabLabel`.
9. The central icon registry, at `web/src/shared/icons.ts:22`, `faCaretDown as expandedIcon`.

## Implementation steps

1. Collapse and expand. Add the chevron icons to `web/src/shared/icons.ts` as `rollUpIcon` and `rollDownIcon`. Add `web/src/shared/questions/QuestionPanelHeader.tsx`, a presentational header row that renders the button and, while collapsed, the one-line text. It is the first child of the dialog, above the batch title. `ModalDialog` draws its `title` before its children, so `QuestionPanel` stops passing `title` and renders the same `.modal-title` element itself, inside the form wrapper. `ModalDialog` and its other callers do not change. Add `web/src/shared/questions/useCollapsedQuestion.ts`, which owns the collapsed id, clears it when another question is shown, and returns the collapsed flag with `collapse` and `expand`. In `QuestionPanel.tsx`, render the header and put the title and form in the wrapper described above, so both hide together. The bar text for a batch comes from the step the panel title already uses. A double-click that lands on the button, including on its chevron icon, is ignored, because its two clicks have already toggled the panel twice. The row cancels the default action of a mouse press outside the button, so a press there neither selects text nor takes focus from the tab, while a press on the button itself, including its chevron, is left to the button. Extend `useQuestionPanelFit.ts` with a collapsed flag and the top offset. While collapsed the hook writes the last fitted width and offset as percentages, sets the height to fit the bar, clears the overflow class and inline overflow, and attaches no observer. In `web/src/theme.css`, add the header and bar styles beside the other `.question-panel` rules, and move the panel's top padding into the header so the button sits at the same spot in both states. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Focus and keys. Add `web/src/shared/questions/focus-question-tab.ts`, a function that takes a tab label, finds the visible body carrying that `data-tab-label`, and focuses the first match of the command bar's text area, any text area, and any element with a `tabindex`. An xterm terminal is a text area, so this reaches a harness terminal and the command line of a shell tab alike, in the centre and in a sidebar. The lookup skips anything inside a question panel, because a docked tab's panel sits inside that tab's body. The panel records the last control focused inside the form wrapper. Every form focuses its starting control when it opens, so an unused panel already has that control on record, and the header button is never recorded because it is outside the wrapper. `collapse` calls `focus-question-tab`. `expand` focuses the recorded control once the form is shown again, consuming the armed restore so a later snapshot or step change cannot repeat it; when that control is gone or disabled it applies the question kind's normal starting focus (Cancel for a single approve question, the enabled Submit or advance button for a choose or pick question with a valid answer, and otherwise the first of `formTabStops`). Pass the button's ref as an optional prop to the approval row, `FreeTextQuestionForm`, `ChoiceQuestionForm`, `PickQuestionForm`, and `BatchQuestionForm`, and send the wrap at each end of their loops to it. Arrow keys in the free-text and approval layouts keep moving among the answer buttons only. In the free-text layout, Shift+Tab from Submit now goes to the text field, so the loop runs through every control in both directions. On the button, Tab goes to the first of `formTabStops` and Shift+Tab goes to Cancel. The header claims Shift+Tab only while the panel is expanded, intercepts no Tab chord while collapsed, and handles Escape in both states with the panel's existing handler. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Section navigation. In `web/src/useSectionNav.ts`, treat a collapsed bar as a stop that follows the section containing it, found by a `data-collapsed-question` attribute that holds the question's tab label. Landing on the stop focuses the bar's button. From the bar, Shift+Tab goes to the next present section. One stop-list advance owns the cycling and wrapping, and when the section holding focus is no longer present it lands on the center stop. In a tab whose terminal sits inside an element that claims the chord, which today is a shell tab, Shift+Tab from the element marked `data-command-bar` goes to that tab's collapsed bar, and from the bar to the tab's claiming `.xterm-helper-textarea`; a non-claiming terminal is passed over for the following section stop. `enclosingTabLabel` in `web/src/shared/tab-label-lookup.ts` says which tab a key landed in. A split pane's other tab never matches, because only the current tab shows a question. With no collapsed bar every path is the one it is today. Verify with `$janissary/scripts/run.mjs check-diff`.
4. Animation. Add `web/src/shared/questions/roll-animation.ts`, a function that animates the panel's height from one pixel height to another over 150 ms and hides the form's content until an expand finishes, without making it unfocusable. It does nothing when the browser reports `prefers-reduced-motion: reduce` or has no `Element.animate`, as in jsdom. A toggle records the height on screen before the state changes, for the shown question only. The panel's layout effect, which runs after the fit's, consumes and clears that recording, discards one stored for another question instead of replaying it later, and then animates from that height to the new one, so mount, a replacement question, and a batch step change never glide. The fit cancels a running animation before it measures, which covers both a second toggle and a tab resized mid-animation. Scrolling is off while an expand plays, so no scroll bar flashes. The fit's observer skips a callback when the layer still has the size it last fitted, because the observer always fires once when attached and would otherwise measure mid-animation. Verify with `$janissary/scripts/run.mjs check-diff`.
5. Specs and help. Update the "Question panel", "Keyboard focus and navigation", and "Cancellation" sections of `product/specs/agent-questions.md`, the Shift+Tab rows and exceptions in `product/specs/keyboard-navigation.md`, the "Choose where keys go" section of `product/specs/shell-tab.md`, `help/question.md`, and the Shift+Tab, Escape, and Enter/Space rows of `help/keys.md`. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The question panel (`web/src/shared/questions/QuestionPanel.tsx`), on centre tabs and on docked plugin tabs.

```
Full panel                              Collapsed, same top edge and width
+--------------------------------+      +--------------------------------+
|                              ^ |      | Question 2 of 5  Which ch... v |
| Question 2 of 5                |      +--------------------------------+
| Which channel?                 |
| ( ) stable   ( ) beta          |
|           [Back][Next][Cancel] |
+--------------------------------+
```

Layout:

- The full panel starts with a header row that holds only the button, at its right end. The row is otherwise empty for every kind of question. Source: settled answer, "1 but the whole row is always empty except for the button".
- A batch's title keeps its own line below the header row. Source: the same answer, which leaves no title in the row.
- The collapsed bar is the same row with the question text at its left, one line high. Line breaks in the question read as spaces.
- When the full panel fills the tab body and scrolls as a whole, the header row stays pinned at the top while the rest scrolls. Source: settled answer, "Stay pinned at the top while the rest scrolls".
- The button does not move between the two states. Source: settled answer, "The button doesn't move under the pointer".
- The button shows a chevron pointing up with the tooltip `Roll up question` while the panel is full, and a chevron pointing down with the tooltip `Roll down question` while it is collapsed. Source: settled answer, "Chevron up, then chevron down".
- The button matches the flat, muted icon buttons of the file navigator's header (`.files-collapse-all` in `web/src/theme.css`).

States:

- A narrow pane or sidebar cuts the bar's text sooner, and the button keeps its size.
- On collapse the form's controls disappear at once and the empty frame shrinks into the bar. On expand the frame grows first and the controls appear at the end. Source: settled answer, "The controls disappear at once".
- A question that is answered, cancelled, or withdrawn while collapsed removes the bar.

Keys:

- Tab and Shift+Tab, Enter, Space, and Escape behave as Requirements 11 and 18 to 21 state. No new chord is added.

Client placement follows `ai/guidelines/react-code-organization.md`: everything new sits in `web/src/shared/questions/`, and the section stop stays in the app shell's `useSectionNav`.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`: the button's name, chevron direction (up while expanded, down while collapsed, up again on expand), and `aria-expanded` in each state, collapse and expand by button and by double-click, a single click on the bar, a double-click on the button and on its chevron icon, and a press on the chevron icon in both states whose default is not prevented (Requirements 1 to 3, 12 to 14). The bar text for a single question, for a seeded second batch step, and for a batch advanced inside the panel to its current step (6, 7). Typed text and a selection that survive (8). A direct switch from a collapsed question to another and back, and a replacement question with its starting focus (9, 10). Escape on the bar for a single question and a batch, including the IME-composition guard (11). Focus back to the control in use, and the starting focus when there was none (16, 17). Expanded pixel top offsets at both layer sizes, width and top unchanged on collapse in a fitted panel and in the full-body fallback, no measurement while collapsed, and the theme pin that `.question-panel` is relatively positioned (5).
- `web/src/shared/questions/QuestionPanel.test.tsx`, existing cases updated: `cycles Tab from Cancel through the collapse button to the options, and wraps arrows between the answer buttons`, `moves from Submit to Cancel with one Tab after tabbing out of the answer field, then through the collapse button back to the field`, and `wraps Tab from Cancel through the collapse button into the radio group and Shift+Tab back through the button to Cancel` now pass through the button (21), with panel-level pick and batch walks doing the same.
- `web/src/shared/questions/BatchQuestionForm.test.tsx`, `PickQuestionForm.test.tsx`, and `useAnswerButtons.test.ts`: the loop passes through the button when its ref is given (21). The existing cases render without it and keep passing.
- `web/src/shared/questions/focus-question-tab.test.ts`: a harness body, a shell body where the command bar wins over the terminal, a body with neither, a docked body that also holds the question panel, and a missing body (15); the starting-focus fallback by kind; and expand restoration only once, for the recorded control, for a later call reporting a different batch step, and for the starting-focus fallback, with a mounted-panel snapshot rerender leaving moved focus in place (16, 17).
- `web/src/useSectionNav.question.test.tsx`: the stop after the centre and after a sidebar, the shell cycle, no stop while expanded, a non-claiming terminal passed over for the sidebar stop, the other split pane never routing to this tab's bar, and the collapsed button claiming no Tab chord standalone or with section navigation mounted (18, 20). Updated `wraps from the first option through the collapse button back to Cancel`, `moves from the Answer field through the collapse button to Cancel, staying inside the panel`, and `keeps Shift+Tab on a choice radio inside the panel instead of cycling sections` for the button (21). `web/src/useSectionNav.test.ts` pins the absent-section fallback to centre through the production handler, the stop-list advance being the sole cyclic advance.
- `web/src/shared/questions/roll-animation.test.ts`: the heights and 150 ms duration passed to a stubbed `animate`, opacity hiding and overflow restore on finish and cancel, no call under reduced motion or without `animate`/`matchMedia` (22, 23), and the hook's recorded-height behaviour: no glide on mount, replacement, or a no-toggle rerender, record-then-toggle glides in both directions, one consumption only, and a recording for one question discarded rather than replayed for another.

## Out of scope

- A keyboard shortcut for collapsing the panel. It was offered and not chosen.
- A waiting marker on the collapsed bar. It was offered and not chosen.
- Remembering the collapsed state across tab switches or page reloads.
- One shared Tab loop for the five layouts. It was offered and not chosen.
- Moving or resizing the panel by dragging.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch instance, run `question choose "Which release channel should this build use?" stable beta` in a shell tab, select `beta`, and click the chevron. The panel shrinks to a bar in the same place showing the question, the terminal output below it is readable, and typing goes to the command bar. Press Shift+Tab, then Enter. The full panel returns with `beta` still selected. The change has failed if the bar jumps to another position, the selection is lost, or an empty full-size box stays over the terminal.
