<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Raise a fresh idle badge after a delegated write when the caller has already read its previous badge.

Existing Issue: After the last delegated write succeeds, the local busy handler resets readiness but retains the previous unread report, so two fresh ready captures can deduplicate against a badge the user has already cleared. Severity: 5/10

Existing Risk: 5/10 - A hidden caller that stays at its prompt can miss its badge and escalation for a delivered result or unanswered caller-routed question until the harness is observed working again.

Proposal Risk: 2/10 - A change to the local reporting baseline could restart an existing escalation, so cover a caller whose previous badge is still up as well as one whose badge was cleared.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "raise a fresh idle badge after a delegated write when the previous badge was cleared". In `src/harness/busy-status.ts`, have the local delivery recheck account for the live tab's cleared unread state when invalidating the previous ready prompt. Keep the two fresh captures and preserve the outstanding-work gate. Extend `src/harness/busy-status.test.ts` to start with an ordinary unread prompt, clear its badge through the tab API, successfully deliver the final write, then feed two ready captures with no busy capture between them and assert that only the second raises unread and starts the timer. Preserve the existing test that keeps the original timer when an already badged caller settles without a write, and cover an already badged caller whose timer is still running during delivery.


* Describe the local delegation exception to idle badging and the shared escalation behavior in the harness spec.

Existing Issue: `product/specs/harness.md` calls a recap the sole exception to ready badging and says remote harness tabs behave identically, while its new delegation paragraphs and local capture wiring establish a local exception. Severity: 2/10

Existing Risk: 3/10 - A reader can expect a remote caller with outstanding work to stay quiet or test an ordinary local idle prompt against the wrong badge rule.

Proposal Risk: 1/10 - The spec could drift again when far-side behavior changes, so tie the distinction to the capture paths and the shared escalation trigger.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "clarify local and remote delegation idle badge rules in the harness spec". In `product/specs/harness.md`, acknowledge delegation alongside the recap exception and describe the identical thirty-second escalation once either path has actually raised a badge. Check current far-side behavior in `src/remote/serve-processes-detect.ts` and local behavior in `src/harness/busy-status.ts` before stating which hosts apply delegation suppression. Verify the two spec sections against both capture paths and `src/harness/idle-notification.ts`.
