<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Raise a fresh idle badge after a delegated write when the caller has already read its previous badge.

Existing Issue: After the last delegated write succeeds, the local busy handler resets readiness but retains the previous unread report, so two fresh ready captures can deduplicate against a badge the user has already cleared. Severity: 5/10

Existing Risk: 5/10 - A hidden caller that stays at its prompt can miss its badge and escalation for a delivered result or unanswered caller-routed question until the harness is observed working again.

Proposal Risk: 2/10 - A change to the local reporting baseline could restart an existing escalation, so cover a caller whose previous badge is still up as well as one whose badge was cleared.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "raise a fresh idle badge after a delegated write when the previous badge was cleared". In `src/harness/busy-status.ts`, have the local delivery recheck account for the live tab's cleared unread state when invalidating the previous ready prompt. Keep the two fresh captures and preserve the outstanding-work gate. Extend `src/harness/busy-status.test.ts` to start with an ordinary unread prompt, clear its badge through the tab API, successfully deliver the final write, then feed two ready captures with no busy capture between them and assert that only the second raises unread and starts the timer. Preserve the existing test that keeps the original timer when an already badged caller settles without a write, and cover an already badged caller whose timer is still running during delivery.
