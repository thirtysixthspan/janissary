<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Restore fresh unread badges for remote callers after delegation delivers a terminal write.

Existing Issue: When a remote caller's previous idle or permission badge has been read, the far-side detector can deduplicate the next eligible post-delivery idle commit or distinct unanswered permission prompt against its earlier unread report. Severity: 6/10

Existing Risk: 6/10 - A hidden remote caller can wait silently at a new prompt after delegation because the near side receives no transition to raise the badge and start the idle escalation.

Proposal Risk: 3/10 - A delayed report across reconnect can still race a near-side read, so the near-side handler needs focused coverage of attach and detach ordering.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "restore fresh remote caller badges after delegation delivery". Trace `BusyTracker.reconcileUnreadAfterDelivery` in `src/harness/busy-status.ts`, where local captures can see a cleared badge, and its far-side caller in `src/remote/serve-processes-detect.ts`, where the last unread report can suppress a fresh eligible decision. Carry a fresh post-delivery decision to the near-side session through the remote status path and let `src/remote/pty-session.ts` check the current tab badge before raising it and arming escalation. Preserve the existing deadline when the tab is still unread and the same unanswered prompt across redraws. Keep the attach snapshot baseline and avoid replaying detached transitions. Cover a read remote badge followed by two ready captures or a distinct unanswered permission prompt, plus a still-unread badge and an unchanged permission prompt, in `src/remote/serve-processes.test.ts` and `src/remote/pty-session.test.ts`. Update the remote behavior in `product/specs/harness.md` to match the resulting contract.


* Preserve detector identity in remote MCP readiness tests so delegation rechecks run in the fixtures.

Existing Issue: `mockTerminalBusy` returns a new detector on each lookup, so `subscribeProcessDelegation` drops all rechecks for the affected fixtures at its identity guard. Severity: 4/10

Existing Risk: 4/10 - Far-host delivery and question tests exercise a process table that silently skips live delegation rechecks, masking ordering or integration regressions that can occur with real detectors.

Proposal Risk: 1/10 - A fixture that applies its readiness override to the wrong process would show up in the existing test that toggles child readiness independently from caller readiness.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "preserve detector identity in remote MCP readiness fixtures". Change `mockTerminalBusy` in `src/remote/serve-mcp.test.ts` to override `currentBusy` while preserving the identity of each live detector returned by `RemoteProcesses.detectionFor`. Keep the per-process dynamic readiness callback and allow a replaced detector to have its own identity. Verify a delegation signal reaches the same detector's `recheck` with the readiness override installed, and preserve the production identity guard in `src/remote/serve-processes-delegating.ts` and the removed and replaced detector cases in `src/remote/serve-processes.test.ts`.
