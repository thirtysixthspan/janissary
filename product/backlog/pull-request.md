<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Specify the unread value and duplicate-suppression baseline of an attach snapshot.

Existing Issue: The protocol spec limits its `unread: false` example to ordinary idle prompts, and the protocol history says a conditional live report can repeat the attach baseline even though attach always resets that baseline to `unread: false` and a conditional report requires an unread classifier decision. Severity: 3/10

Existing Risk: 4/10 - A maintainer could carry an unanswered permission prompt's unread decision into the attach snapshot, which would change badge behavior and the fallback sent to an older reader on the next eligible live report.

Proposal Risk: 1/10 - Future changes to the snapshot encoder could still leave its documented field values stale.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "specify the unread baseline of remote attach snapshots". In `product/specs/remote-server.md`, `src/remote/protocol.ts`, and `src/remote/protocol-frames.ts`, state that attach snapshots always carry the current `busy` value and `unread: false`, including when an unanswered permission prompt is on screen. Explain that a ready snapshot can preserve an existing near-side badge and that a busy snapshot clears it through `applyBusyTransition` in `src/harness/busy-status.ts`. Distinguish the attach reset from the rolling classifier baseline in `BusyTracker.report`: a conditional idle report can repeat an unread decision after a live report establishes it, and the legacy wire value can differ from that classifier decision. Verify the wording against `BusyTracker.snapshot`, `buildHarnessDetection` in `src/remote/serve-processes-detect.ts`, and the `reports one fresh idle decision after delivery` cases in `src/remote/serve-processes.test.ts`.
