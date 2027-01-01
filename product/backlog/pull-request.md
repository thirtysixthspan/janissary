<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No case presses Tab or Shift+Tab on the collapsed bar button, so the collapsed bar's no-intercept behavior is unpinned.
Severity: 4/10, Risk: 3/10
This misses *Rejects a wrong implementation*. In `web/src/shared/questions/QuestionPanelHeader.tsx`, `onButtonKeyDown` returns early when collapsed and the header row spreads `data-claims-shift-tab` only while not collapsed, but every new Tab case in `web/src/shared/questions/QuestionPanel.test.tsx` and `web/src/useSectionNav.question.test.tsx` presses Tab chords only on the expanded "Roll up question" button and the expanded forms, while the collapsed-button cases use clicks, double-clicks, Escape, and programmatic focus. Deleting the collapsed check would let the header handler intercept Tab on the collapsed button and try to focus a hidden wrapper stop or Cancel, and rendering the claims attribute unconditionally would make section navigation stand down on Shift+Tab from it — both pass all the new cases.
A keyboard user who reaches the collapsed bar button could then have Tab swallowed with focus left on the button or lost to hidden controls, or Shift+Tab fail to cycle sections, instead of the bar button intercepting no Tab chord while collapsed.
