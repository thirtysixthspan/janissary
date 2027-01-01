<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No case presses the chevron icon itself, so the header row's press guard is never checked on the button's actual hit target.
Severity: 4/10, Risk: 3/10
This misses *Rejects a wrong implementation*. In `web/src/shared/questions/QuestionPanel.test.tsx`, the case "ignores a double-click event on the chevron icon inside the button" fires a double-click on the button's svg, but the case "prevents the default on a press on the row outside the button but not on the button" fires `mouseDown` only on the header row, the bar text, and the button elements themselves. The button in `web/src/shared/questions/QuestionPanelHeader.tsx` contains only the Font Awesome chevron svg, so a real press on it lands on that svg or its path, and `onRowMouseDown` and `onRowDoubleClick` carry separate copies of the `closest('button')` guard. A wrong guard in the mouse-down copy alone — checking the target is the button element itself instead of any descendant — passes every new case, because the icon double-click exercises only the other copy.
Pressing the chevron would then have its default prevented, so the toggle button would not take keyboard focus on a press that is meant to leave button behaviour untouched, while every test still passes.
