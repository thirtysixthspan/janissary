<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Preserve idle badge deduplication when a ready capture arrives during delegation.

Existing Issue: After an ordinary prompt has reported unread, an identical ready capture during delegation replaces the reporting baseline with unread false, so the same prompt can report unread again when delegation ends without a delivered write. Severity: 4/10

Existing Risk: 4/10 - A routine capture can make a hidden tab show an already-read prompt as unread again or restart its pending idle escalation without new output.

Proposal Risk: 2/10 - Preserving the baseline for the same ready period could suppress a legitimate badge if a fresh ready period is mistaken for the previous one.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "preserve idle badge deduplication through delegated ready captures". In `src/harness/busy-status.ts`, keep the reported unread decision when delegation is the only change for an ordinary ready prompt that already reported unread. Keep reporting the first ready transition so the busy dot clears during delegation. Preserve existing behavior for busy, permission gate, parked, recap, delivered writes, and attach snapshots. Extend the `BusyTracker` tests in `src/harness/busy-status.test.ts` with an ordinary prompt that earns unread, an identical capture during delegation, and delegation ending without delivery. Verify that neither a recheck nor an identical follow-up capture raises unread again, and retain the existing tests for a prompt that first becomes ready during delegation.
