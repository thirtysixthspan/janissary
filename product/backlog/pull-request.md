<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Raise a fresh badge when a different unanswered permission prompt replaces an already-read prompt after a delegated write.

Existing Issue: `BusyTracker` treats any two consecutive unanswered permission prompts as the same prompt, so a visibly different prompt inherits the cleared badge of the previous one after delivery. Severity: 5/10

Existing Risk: 5/10 - A hidden caller can stall at a new permission request without a tab badge or a waiting notification until the user checks the tab.

Proposal Risk: 2/10 - Two distinct requests with indistinguishable rendered prompts can still share a badge baseline when no intervening frame was captured.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "badge a distinct unanswered permission prompt after delegated delivery". In `src/harness/busy-status.ts`, make the post-delivery continuation check compare the identity of the unanswered prompt across captures. Use the stable prompt-line approach in `src/harness/auto-approve.ts` as a starting point and include visible request details that distinguish prompts with the same menu while ignoring unrelated redraws. Keep the change in unread tracking and preserve approval behavior. In `src/harness/busy-status.test.ts`, drive the local handler through a cleared badge and a successful delegated write, then supply a visibly different unanswered prompt as the next capture. Verify it badges immediately, starts a new escalation, and keeps that deadline on repeated captures. Preserve the existing continuing-prompt and intervening-ready cases and clarify the distinction in `product/specs/harness.md`.
