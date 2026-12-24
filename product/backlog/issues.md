# issues

<!-- Accepts Problem Items and Change Items. Format: ai/guidelines/backlog.md -->

## ready

* The EditorTab test "shows the existing prompt when a first save reports a create collision, and Cancel refocuses the dirty buffer" fails intermittently in CI.
Severity: 3/10, Risk: 5/10
The tests check on PR #2726 failed on this one test in web/src/editor/EditorTab.test.tsx, although that PR changed nothing under web/. The same check passed on PR #2725 just before it and on PR #2727 just after it. The failing assertion is the test's last line, which expects the textarea to have focus immediately after the Cancel click; focus was on the document body instead. Cancel calls refocusBuffer synchronously in web/src/editor/EditorTab.tsx, so the cause is not yet known: it could be timing in the test or a real case where Cancel loses focus.
If it is left, unrelated PRs keep failing the tests check at random, which hides real regressions because the merge workflow does not wait for checks. If the cause is in the editor rather than the test, a user who cancels the overwrite prompt can lose keyboard focus, and a fix that only adds a wait to the test would hide that.


## deferred

## declined
