<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Clarify when a remote reattach resets idle badge deduplication during delegation.

Existing Issue: The new idle badge rule in the harness spec says finishing delegation without a delivered write preserves the previous badge and escalation, but an intervening attach snapshot resets the reporting baseline and can make the same idle prompt eligible to report unread again. Severity: 3/10

Existing Risk: 3/10 - A maintainer tracing an unread report after reconnect could misclassify the expected report as a duplicate and suppress an update the reattached client needs.

Proposal Risk: 1/10 - An imprecise explanation of the snapshot could imply that attaching directly clears an existing UI badge.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "document the attach snapshot boundary for delegated idle badge deduplication". Qualify the new paragraph in the Busy/ready status section of `product/specs/harness.md` so the rule applies while the prior unread report remains the tracker's baseline. Explain that a remote attach snapshot seeds an unread-false reporting baseline and an existing idle prompt can report unread once it is eligible again. Check the wording against `BusyTracker.snapshot` and `applyBusyTransition` in `src/harness/busy-status.ts` and the snapshot regression in `src/harness/busy-status.test.ts` so the spec distinguishes the reporting baseline from the visible badge.
