# Press the chevron icon itself in the question panel header test

**Complexity: 1/10** — 0 production lines, 0 production files, 3 requirements, 2 scenarios (p=2.96)

## Goal

Pin the header row's press guard on the collapse button's actual hit target. A real press on the button lands on its chevron icon, not on the button element itself, so the mouse-down guard must be checked with the icon as the event target in both the expanded and collapsed states.

## Requirements

1. While the panel is expanded, a press on the chevron icon inside the button is not prevented. Source: the backlog entry "No case presses the chevron icon itself, so the header row's press guard is never checked on the button's actual hit target."
2. While the panel is collapsed, a press on the chevron icon inside the button is not prevented. Source: the same backlog entry, which names the button's actual hit target without limiting it to one state.
3. The question panel spec states that a press on the button itself, including its chevron, is left to the button. Source: the same backlog entry, whose evidence names the unchecked press on the icon as the missed behavior.

## Design decisions

- Extend the existing press case in `web/src/shared/questions/QuestionPanel.test.tsx` instead of adding a separate case, so the icon presses sit beside the row, bar-text, and button presses that already check both sides of the guard in both states.
- Fire `mouseDown` on the button's rendered `svg`, following the neighboring double-click icon case, because a real press on the button lands on that svg or its path and the header guard accepts any descendant of the button.
- Change no production code: the mouse-down handler already accepts any descendant of the button, so the gap is coverage of that branch rather than behavior.
- State the button press in prose in the "Question panel" section of `product/specs/agent-questions.md`, with no file paths or code details.

## Preserved behavior

1. A press on the header row outside the button, and on the collapsed bar text, still has its default prevented so it neither selects text nor takes focus from the tab. Pinned by `prevents the default on a press on the row outside the button but not on the button or its chevron icon` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. A press on the button element itself still is not prevented. Pinned by the same press case in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. A double-click on the chevron icon inside the button still does not toggle the panel. Pinned by `ignores a double-click event on the chevron icon inside the button` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The mouse-down guard accepts any element inside the button, at `web/src/shared/questions/QuestionPanelHeader.tsx:19`, `event.target.closest('button')`.
2. The button contains only the chevron icon, at `web/src/shared/questions/QuestionPanelHeader.tsx:34`, `<FontAwesomeIcon icon={collapsed ? rollDownIcon : rollUpIcon} />`.
3. The existing press case fires `mouseDown` only on the header row, the bar text, and the button elements, at `web/src/shared/questions/QuestionPanel.test.tsx:1493`, `prevents the default on a press on the row outside the button but not on the button`.
4. The spec already states the outside-button press behavior, at `product/specs/agent-questions.md:60`, `A press on the row outside the button does not select the bar text`.

## Existing functionality

1. The header row's separate press and double-click handlers, at `web/src/shared/questions/QuestionPanelHeader.tsx:14`, `onRowDoubleClick`, and at `web/src/shared/questions/QuestionPanelHeader.tsx:18`, `onRowMouseDown`.
2. The existing press case that renders the real panel and checks both states, at `web/src/shared/questions/QuestionPanel.test.tsx:1493`, `prevents the default on a press on the row outside the button but not on the button`.
3. The existing icon double-click case that selects the rendered svg inside the button, at `web/src/shared/questions/QuestionPanel.test.tsx:1486`, `querySelector('svg')`.

## Implementation steps

1. Extend the press case in `web/src/shared/questions/QuestionPanel.test.tsx`: while expanded, fire `mouseDown` on the svg inside the "Roll up question" button and expect it not to be prevented; after collapsing, fire `mouseDown` on the svg inside the "Roll down question" button and expect it not to be prevented. Rename the case title to name the icon, and leave every existing assertion unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
2. In the "Question panel" section of `product/specs/agent-questions.md`, clarify that a press on the button itself, including its chevron, is left to the button, beside the existing sentence about a press outside the button. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`, the press case: expanded icon press not prevented (Requirement 1) and collapsed icon press not prevented (Requirement 2). Each assertion fires on the svg descendant of the button, so a mouse-down guard that accepts only the button element itself would prevent the default and fail the case (*Rejects a wrong implementation*, *Covers boundaries*).

## Out of scope

- Any change to the header handlers or the collapse behavior itself.
- The double-click guard, which the existing icon double-click case already covers on the svg.
- User or developer documentation under `documentation/`, and help pages, which describe no press behavior that changes here.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm the new assertions reject a wrong mouse-down guard by temporarily narrowing the guard in `onRowMouseDown` to accept only the button element itself, rerunning `$janissary/scripts/run.mjs check-diff`, and observing the press case fail on the icon assertions, then restoring the guard and rerunning until it passes. The change has failed if the icon press is fired on the button element instead of its svg, or if either state asserts only that some svg is present.
