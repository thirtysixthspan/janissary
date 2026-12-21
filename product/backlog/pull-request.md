<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Clarify when a delegated delivery starts a fresh idle escalation or preserves the existing deadline.

Existing Issue: The new harness spec promises a fresh escalation after a read and deadline preservation while unread, even though a badge cleared after the delivery recheck can stay clear and overlapping work can cause an unread caller's deadline to restart. Severity: 4/10

Existing Risk: 4/10 - Readers and future tests can rely on a badge or notification deadline that the local caller does not deliver for those event orderings.

Proposal Risk: 1/10 - A spec clarification could accidentally imply a change to the ready debounce or outstanding-work gate if it omits those conditions.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "clarify local idle escalation timing after delegated delivery". In `product/specs/harness.md`, qualify the new badge and deadline statements by the delivery recheck and subsequent captures. In `src/harness/busy-status.ts`, `recheck` reads the badge at delivery, so a clear after that recheck can leave the old unread report in place and suppress the next eligible idle report. If the caller remains unread and another run is active through two ordinary ready captures, `observe` can report idle without unread and leave the live badge and timer up, then the final settlement can report unread again and replace the deadline through `applyBusyTransition`. Verify the updated wording against both sequences, `markUnreadTab` in `src/tab/transcript/events.ts`, and the timer replacement in `src/harness/idle-notification.ts`. Keep the two ordinary delivery cases covered by `src/harness/busy-status.test.ts` and the existing debounce and outstanding-work rules.
