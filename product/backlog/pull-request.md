<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Release a caller-routed question when its terminal write fails.

Existing Issue: A failed paste or Enter drains the caller write slot while the question stays pending, so the outstanding-work query treats the caller as eligible even though the question was never submitted. Severity: 6/10

Existing Risk: 6/10 - The child waits until cancellation or timeout for an answer the caller has no reason to send, and the caller can badge at its old prompt as though the question had arrived.

Proposal Risk: 2/10 - A PTY can accept Enter and still fail to display the prompt, which remains outside the write callback's visibility.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "release caller-routed questions when terminal submission fails". Pass each question's completion through the shared queue in `src/harness/delegation/caller-writes.ts` from the local adapter in `src/harness/delegation/caller-question.ts` and the remote adapter in `src/remote/serve-delegation.ts`. On failure, release only the matching pending question, restore the live run to running, and return a delivery error. Make the resulting state readable when the write slot clears and the recheck runs. Preserve successful Enter, explicit cancellation, and ordinary event failure handling. Extend `src/harness/delegation/delivery.test.ts` and `src/remote/serve-processes.test.ts` with events-off failures for both paste and delayed Enter, and assert the child receives the error and the live run remains outstanding.


* Badge a delegated Codex or OpenCode child when its usage limit has no schedulable reset.

Existing Issue: The non-Claude continuation mirrors only an existing scheduled resume, so a child at a usage-limit screen with an untrusted reset keeps its running status and its new delegation suppression. Severity: 6/10

Existing Risk: 6/10 - A hidden child at an unschedulable limit can stay quiet until the run times out, even though the harness spec says a limit without a scheduled resume can badge and escalate.

Proposal Risk: 2/10 - New harness screen formats can still evade limit recognition.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "badge delegated children at unschedulable Codex and OpenCode usage limits". In `src/harness/auto-resume.ts` and `src/harness/delegation/continuation.ts`, distinguish a recognized live limit notice from a reset that passes the existing scheduling policy. Record a recognized unscheduled pause without a continuation so `src/harness/delegation/run-outstanding.ts` allows the child's ordinary idle badge while its caller remains quiet. Keep the duration ceiling, parked-resume behavior, and role-attempt handling. Reuse the rejected OpenCode duration fixture from `src/harness/auto-resume.test.ts` and add local and far-host capture coverage for child badging, caller suppression, and an unchanged scheduled-resume case.


* Preserve the local idle deadline when a second delivery makes an already-unread caller eligible.

Existing Issue: After one post-delivery ready commit is suppressed by another run, the local tracker can retain the live unread flag with a false report baseline, and a second successful delivery turns the next eligible commit into an unconditional timer restart. Severity: 5/10

Existing Risk: 5/10 - A series of deliveries delays or repeats the notification for a badge the user has never read, while the remote path preserves the deadline for the same sequence.

Proposal Risk: 2/10 - Applying a conditional decision at the wrong point could preserve a timer even on a later settlement that is meant to renew it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "preserve local unread deadlines across consecutive delegated deliveries". In `src/harness/busy-status.ts`, keep the classifier's report baseline distinct from the live unread flag and apply eligible post-delivery unread decisions conditionally on both local and remote tabs. Preserve the explicit deadline replacement when events-off settlement follows a suppressed commit without another delivery. In `src/harness/busy-status.test.ts`, start with a badged caller, deliver one write under overlapping work, let it commit quiet, then finish the remaining work with a second delivered write. Assert timer identity and the original notification deadline. Cover the same sequence with a badge clear before the second commit and retain the existing final-settlement and remote conditional-report cases.


* Keep the visible Claude request in its badge identity when the heading is clipped.

Existing Issue: The Claude identity falls back to the generic confirmation question and choices when the request heading is absent, even when the requested command or path remains visible above the question. Severity: 5/10

Existing Risk: 5/10 - A different command can inherit the cleared badge of the preceding request and wait without an escalation.

Proposal Risk: 2/10 - A capture can still clip every line that identifies the request.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "keep visible Claude request details when the prompt heading is absent". In `src/harness/claude-permission-gate.ts`, use the live prompt boundaries to retain visible request rows above the confirmation question, including when the heading scrolls off. Keep transcript and task-list redraws out of the comparison. In `src/harness/busy-status.test.ts`, cover a post-delivery replacement with a different visible command beneath a clipped heading and the same menu choices. Also cover an unchanged request whose heading goes out of view.


* Anchor Codex badge identity to the recognized permission overlay.

Existing Issue: The Codex identity selects the last title-like line above the choices, so request body text that resembles another overlay title can hide request details higher in the same overlay. Severity: 4/10

Existing Risk: 4/10 - An already-read request can leave a visibly different command quiet when the changed detail appears before the title-like body row.

Proposal Risk: 2/10 - A capture missing the entire overlay header can still provide incomplete evidence.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "use the recognized Codex overlay to locate request details". In `src/harness/codex-permission-gate.ts`, use the matching overlay family, highlighted option, and footer to select the title for prompt identity. Preserve existing approval decisions. Add a fixture with a command request body that includes a line resembling a different overlay title, then change the visible command text above that line. In `src/harness/busy-status.test.ts`, verify that the hidden caller badges on the first replacement capture after delivery and that a redraw preserves its timer.


* Preserve OpenCode request details when excluding sidebar content from its badge identity.

Existing Issue: The OpenCode identity splits each row at the first stretch of eight spaces, allowing internal request spacing to hide visible command or path details. Severity: 5/10

Existing Risk: 5/10 - Two different requests can share an identity and leave a hidden caller waiting without an unread flag or escalation.

Proposal Risk: 2/10 - Narrow captures can still crop a distinguishing part of the request before it reaches the detector.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "preserve OpenCode request text when excluding sidebar redraws". In `src/harness/opencode-permission-gate.ts`, use the active panel's structure to exclude sidebar content while preserving internal spacing and visible request details. Keep the existing permission and Web Search detection rules. In `src/harness/busy-status.test.ts`, cover a request detail that changes after a run of eight spaces and badges immediately after delivery. Also vary only the sidebar and confirm that an unchanged request keeps its read state and timer.


* Avoid walking every retained run on each harness capture.

Existing Issue: Each capture and delegation recheck calls `isRunOutstanding`, which allocates a copy of all retained run records, scans it for caller work, and may scan the registry again for the child role. Severity: 4/10

Existing Risk: 4/10 - A long-lived delegation session makes unrelated harness captures progressively more expensive as settled records accumulate.

Proposal Risk: 2/10 - A stale incarnation index could give a wrong suppression result if an attach or cleanup path skips its update.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "scope outstanding work lookups to the current incarnation". In `src/harness/delegation/run-registry.ts` and `src/harness/delegation/run-outstanding.ts`, keep the lookup within the registry's caller and child ownership data, and avoid copying or visiting unrelated records on capture. Keep retained run results and the shared caller write lookup intact. Verify launch, role-attempt replacement, child retirement, caller discard, and disposal in `src/harness/delegation/run-outstanding.test.ts`, including a caller that remains outstanding only because a settled run has an undelivered event.
