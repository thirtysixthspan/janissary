<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No test checks that the collapse button shows the up chevron when expanded and the down chevron when collapsed.
Severity: 4/10, Risk: 3/10
This misses *Asserts the specific result* and *Rejects a wrong implementation*. In `web/src/shared/questions/QuestionPanel.test.tsx`, the test "rolls the panel up and down with the chevron button" checks the button's accessible name, `aria-expanded`, and `title` attributes, the form wrapper's display style, and the textbox and Submit button's presence, but never the rendered icon. `web/src/shared/questions/QuestionPanelHeader.tsx` chooses `rollDownIcon` while collapsed and `rollUpIcon` while expanded, and `web/src/shared/icons.ts` maps those names to faChevronDown and faChevronUp. Swapping the icons in either place leaves every assertion in the new cases passing, because the label, title, and aria-expanded come from separate expressions, and no other test in that file asserts the chevron icon for this button.
A reversed chevron would ship undetected: the expanded panel would show a down chevron on a button labelled "Roll up question" and the collapsed panel the reverse, contradicting its own label and confusing the affordance until a manual or screenshot review catches it.
