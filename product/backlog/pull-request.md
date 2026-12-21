<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep an already-read permission prompt quiet when a later delegated write leaves it on screen.

Existing Issue: A delegated write can finish while the caller remains at a permission prompt, and `BusyTracker` then treats the next capture of the same already-read prompt as a fresh unread transition. Severity: 4/10

Existing Risk: 4/10 - An unchanged prompt can regain its badge and send another waiting notification after the user has already read it.

Proposal Risk: 2/10 - If a gate clears and returns between captures, tracking consecutive gate observations can mistake the new gate for the previous one.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "keep an already-read permission prompt quiet after a delegated write". In `src/harness/busy-status.ts`, keep the previous unanswered gate observation across `BusyTracker.recheck` and use it to distinguish a gate newly observed after delivery from one that was already present. The local caller queue in `src/harness/delegation/local-delivery.ts` uses the busy flag and question manager, so a caller at a detected permission gate can still report a successful write when the gate stays on screen. In `src/harness/busy-status.test.ts`, capture an unanswered gate, clear its unread badge, complete a local delegated write, and capture the same gate again. Verify the badge remains clear and advancing the escalation interval produces no waiting notification. Keep the existing first-gate-after-delivery test and the ordinary ready debounce and escalation tests to cover both fresh badges and preserved deadlines.
