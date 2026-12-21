<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the remote attach regression test detect a snapshot applied after the live idle report.

Existing Issue: The attach regression case uses a ready snapshot with no unread request, so its final badge and timer assertions pass with the snapshot and the conditional idle report in either order. Severity: 3/10

Existing Risk: 4/10 - A future reversal in the attach drain could apply a busy snapshot last and clear a freshly raised badge and its escalation while the regression test still passes.

Proposal Risk: 1/10 - The strengthened case exercises one snapshot and one live report, so other frame sequences still rely on the router's arrival-order coverage.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "make the remote attach regression test detect frame reordering". In `src/remote/pty-session.test.ts`, hold a busy snapshot followed by the live conditional idle report, keep the check that frame application is deferred while the tab is registered, and assert that the final tab is idle with a fresh unread badge and a pending escalation. Use the busy path through `applyBusyTransition` in `src/harness/busy-status.ts` to make the reverse order observable, and confirm the test would fail if the snapshot were applied last. Retain coverage of clearing the previous badge before the deferred callback runs.
