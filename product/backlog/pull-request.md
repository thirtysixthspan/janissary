<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Handle a focused nested-strip child close on a secondary split-pane tab with a pending question so focus stays in that pane instead of jumping to the current tab's Cancel button.

Existing Issue: The nested-close focus return calls the single shared question panel ref for a pending question of any kind on the displayed tab, but that ref belongs to the current tab whose panel is the only centre question panel rendered, so when the displayed tab is the secondary split-pane tab its unseen pending question sends focus to the current tab's Cancel button and skips the secondary tab's terminal. Severity: 3/10

Existing Risk: 3/10 - A keyboard user who closes a child from the secondary pane while both pane tabs await answers can have focus land on the other pane's Cancel button, where a following Space or Enter cancels the wrong tab's question.

Proposal Risk: 1/10 - Guarding the panel call to the current tab and falling through to the displayed tab's terminal leaves only a missing terminal handle able to drop focus to the body, so focus can no longer land in another tab's panel by this path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2536 "return focus to the secondary pane terminal after a focused nested-strip child close on a split-pane tab with a pending question". In web/src/MountedViewLayers.tsx, change the nestedCloseFocus effect so questionPanelRef focusCancel runs only when the displayed tab is the current tab from visibleTabs (compare labels) and has a pending question, and otherwise falls through to the existing harness terminal focus for the displayed tab; keep the kind-agnostic behaviour for the current tab and leave web/src/useFocusOnTabSwitch.ts untouched. Update the nested-close sentence in product/specs/agent-questions.md so the Cancel return is stated for the current tab's panel and a secondary displayed tab returns focus to its terminal. Add a split-pane case in web/src/App.test.tsx using the existing makeHarnessTab and emit helpers with a secondary index: current tab and secondary displayed tab both carry a pending pick question, the secondary tab has a nested child, focus that child's Close button in the secondary body, close it, then emit the tabs without the child and assert the current panel's Cancel button does not hold focus and the terminal focus mock was called. Keep the existing current-tab approve and pick nested-close cases, the focused terminal-return case, and the unfocused-close case passing unchanged, since those pin the behaviour that must not move.
