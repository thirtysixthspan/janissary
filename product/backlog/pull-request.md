<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Restore immediate badging for an unanswered permission prompt after a delegated delivery.

Existing Issue: When a hidden caller’s prior idle badge has been cleared and its first capture after a successful delegated delivery shows an unanswered permission prompt, the tracker discards the delivery marker and deduplicates the prompt against the stale unread report. Severity: 5/10

Existing Risk: 5/10 - The blocked caller has neither an unread badge nor a pending escalation, so it can wait for approval indefinitely while the user is elsewhere.

Proposal Risk: 2/10 - Reconciling the unread state too broadly could rearm an escalation for repeated captures of the same prompt.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "restore permission prompt badging after delegated delivery". In `src/harness/busy-status.ts`, have `BusyTracker.observe` reconcile a stale unread report with the live badge when an unanswered gate is the first unread-producing decision after delivery, before consuming the delivery marker and deduplicating the gate transition. Keep the existing reconciliation at the ordinary ready commit so a badge read during debounce can still be raised. In `src/harness/busy-status.test.ts`, extend the local delivery fixture to start with an idle badge, clear it before delivery, and make the first post-delivery capture an unanswered gate. Assert that the badge and fresh escalation appear on that capture and that a repeated gate capture preserves the timer. Keep the existing delivery debounce and continuously unread deadline cases passing.
