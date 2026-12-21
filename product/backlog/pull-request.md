<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Document the conditional unread report and its fallback in the remote protocol spec.

Existing Issue: The remote-server spec describes only busy or unread changes and omits live post-delivery reports that can ask the near side to badge a cleared tab even when the far-side decision repeats. Severity: 3/10

Existing Risk: 4/10 - A maintainer following the spec could deduplicate the conditional report and silently lose the fresh badge and escalation for a hidden remote caller.

Proposal Risk: 1/10 - Mixed-version behavior could still drift if the wire contract changes without a corresponding spec update.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "document conditional unread reports in the remote protocol spec". Update the busy-transition contract in `product/specs/remote-server.md` and its wire comments in `src/remote/protocol.ts` and `src/remote/protocol-frames.ts` to describe the optional `unreadIfClear: true` field on live reports, the near-side badge check and timer preservation, and the `unread` fallback for an older reader. Describe how the attach snapshot resets the report baseline and how detached live reports are discarded. Check the wording against `BusyTracker.report` in `src/harness/busy-status.ts`, `createRemotePtySession` in `src/remote/pty-session.ts`, and the post-delivery and attach tests in `src/remote/serve-processes.test.ts` and `src/remote/serve.test.ts`.


* Make the remote attach regression test detect a snapshot applied after the live idle report.

Existing Issue: The attach regression case uses a ready snapshot with no unread request, so its final badge and timer assertions pass with the snapshot and the conditional idle report in either order. Severity: 3/10

Existing Risk: 4/10 - A future reversal in the attach drain could apply a busy snapshot last and clear a freshly raised badge and its escalation while the regression test still passes.

Proposal Risk: 1/10 - The strengthened case exercises one snapshot and one live report, so other frame sequences still rely on the router's arrival-order coverage.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "make the remote attach regression test detect frame reordering". In `src/remote/pty-session.test.ts`, hold a busy snapshot followed by the live conditional idle report, keep the check that frame application is deferred while the tab is registered, and assert that the final tab is idle with a fresh unread badge and a pending escalation. Use the busy path through `applyBusyTransition` in `src/harness/busy-status.ts` to make the reverse order observable, and confirm the test would fail if the snapshot were applied last. Retain coverage of clearing the previous badge before the deferred callback runs.
