# Restore fresh remote caller badges after delegated terminal writes

**Complexity: 5/10** — ~25 added lines across six production files and nine test scenarios (p=5.34)

## Goal

Restore Requirement 9 parity when a delegated write reaches a remote caller whose previous unread badge was read. The far host detects readiness and permission prompts. The app showing the tab knows whether the badge was read and owns the escalation deadline.

## Requirements

1. “Cover read … remote callers.” After a successful delegated terminal write, two fresh ready captures raise a fresh badge and start a new escalation for an eligible hidden remote caller whose badge was read. The delivery and first capture leave the tab quiet.
2. “Cover … still-unread remote callers.” If the previous badge is still present at the fresh eligible commit, keep its original deadline.
3. “Cover … distinct … permission prompts.” A new unanswered permission request after delivery can raise a fresh badge on its first capture even with identical choices. An existing badge keeps its deadline.
4. “Cover … unchanged permission prompts.” Redraws of the same unanswered request across delivery leave a read badge clear and keep a still-unread badge's deadline.
5. “Keep the wire contract compatible.” Existing status frames retain their behavior, and the new field is optional.
6. “Preserve attach snapshots and detached replay rules.” Apply a live report arriving during attach in order with the snapshot and use the badge state when the session applies the report.

## Design decisions

- Carry the post-delivery unread decision on the existing busy transition. The optional field asks the receiver to badge only if the current badge is clear. Keep the original unread value for a changed status and send it clear on a repeated status so older receivers keep the existing deadline.
- Use the tracker's existing delivery debounce and prompt identity to identify the live report. Consume the delivery decision at the same capture boundaries as local tracking.
- Check the badge in the session callback that applies the frame. Leave ordinary transition handling on the shared badge and escalation path.

## Preserved behavior

1. Ordinary busy to idle transitions report after two ready captures. “commits ready through the settle re-read when the harness goes quiet at its prompt” guards against reporting on the first capture.
2. An attach snapshot carries the current busy state and resets the tracker baseline. “uses the attach snapshot as the next idle report baseline” guards against deduplicating a live report against the pre-attach state.
3. Detached busy transitions are dropped. “drops a busy-transition frame emitted while detached rather than queuing it” guards against returning stale unread decisions on reattach.
4. A new eligible transition after a suppressed commit can replace an existing deadline. “replaces the pending idle deadline when the last run settles after a suppressed delivery commit” pins the local behavior.

## Assumptions

1. `src/harness/busy-status.ts:103` reconciles against `hasUnread` only after delivery. The far detector cannot read the tab badge.
2. `src/tab/transcript/events.ts:111` tests visibility in `markUnreadTab`. It returns success even for a tab already unread, so applying a repeat report unconditionally replaces its deadline.

## Existing functionality

1. `src/remote/serve-processes-delegating.ts:25` calls `detection.recheck(delivered)` for the same live detector.
2. `src/remote/serve-processes-detect.ts:84` sends `busy-transition` through the existing live and attach routing.
3. `src/remote/pty-session.ts:94` routes `onBusyTransition` through `deliver` to `applyBusyTransition`.

## Implementation steps

1. Extend `BusyTracker`, the remote detection builder, the status frame decoder and router, and `createRemotePtySession` to carry and consume a live post-delivery unread decision. Document the optional field on the wire type. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Run the capture and receive regressions, including attach ordering and detached frame discard. Update the remote caller behavior in `product/specs/harness.md`. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing harness tab unread badge and thirty-second waiting notification carry the resumed signal. Visibility, focus dwell, permission choices, and notification placement use the existing tab and notification rules.

## Tests

- `src/remote/serve-processes.test.ts` covers the fresh ready debounce, quiet ordinary redraws, unchanged and distinct permission prompts, and a snapshot during debounce (Requirements 1–4 and 6).
- `src/remote/pty-session.test.ts` uses encoded frames and fake timers to check read and still-unread badge deadlines, ordinary frames, and the badge state when an attach-held live report is applied (Requirements 1–3, 5 and 6).
- `src/remote/serve.test.ts` checks that a marked status frame emitted while detached is dropped (Requirement 6).

## Out of scope

Readiness fixtures for remote MCP, delegation queue changes, and ordinary badge or escalation policy changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. With a scratch app and remote harness, read a caller's previous badge, switch away, and let a delegated child's last event reach the caller. The badge should return once the caller is ready, or immediately for a distinct unanswered permission prompt. A missing badge, a badge before readiness, or a delayed deadline for a caller that stayed unread indicates a regression.
