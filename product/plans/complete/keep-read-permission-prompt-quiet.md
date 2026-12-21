# Keep an already-read permission prompt quiet after a delegated write
**Complexity: 2/10** — About eight added production lines in one file and three scenarios (p=3.84).

## Goal

Keep a hidden local caller quiet when a successful delegated write leaves its already-read permission prompt on screen. This resolves the recorded issue in PR #2669.

## Requirements

1. “Keep an already-read permission prompt quiet when a later delegated write leaves it on screen.” Consecutive unanswered-gate captures across delivery leave a cleared badge and its canceled escalation clear.
2. “Preserve … escalation deadlines.” If the same gate stays unread through delivery, keep the badge and its original escalation deadline.
3. “Pin the difference between a newly observed unanswered gate and a gate that remains on screen.” A capture without an unanswered gate ends the consecutive observation, even if that frame only stages an ordinary ready transition.

## Design decisions

- Store whether the previous capture showed an unanswered gate in `BusyTracker`. Delivery resets readiness and preserves that observation. Use the existing `reported` transition to deduplicate a continuing gate.
- Keep delivery reconciliation pending through a continuing gate so a subsequent fresh gate or debounced ready commit can still reconcile the live badge. Reset the ready debounce on each gate capture.

## Preserved behavior

1. A newly observed unanswered gate badges immediately during delegation. “badges an unanswered gate immediately for a delegating %s” guards against suppressing it.
2. A fresh gate after a read ready prompt gets a new escalation. “badges the first unanswered gate after delivery and keeps its escalation deadline” guards against dropping that transition or extending its timer on repeat captures.
3. Ordinary readiness takes two fresh captures after delivery. “keeps idle escalation tied to the live badge after delivery (read: %s)” guards against a premature badge or shifted deadline.
4. An auto-approved gate stays outside the user-input state. “records nothing to answer for a gate auto-approve is clearing” guards against raising it early.
5. A parked caller badges only after becoming eligible again. “arms nothing for a tab parked on a scheduled resume, which the app is recovering itself” guards against escalation while parked.
6. A Claude recap stays exempt from unread. “exempts a claude recap from unread on the ready transition, matching busyStatusHandler” guards against badging the recap.

## Assumptions

1. `src/harness/delegation/local-delivery.ts:45` reads `busy` and `needsInput` from the tab manager and question manager. `src/harness/delegation/delivery.ts:66` permits a write when both are false, including at a captured permission gate.
2. `src/harness/busy-status.ts:60` branches on the capture's gate state. A gate that clears and returns entirely between captures is indistinguishable from a continuing gate.

## Existing functionality

1. `src/harness/busy-status.ts:89` uses `reconcileUnreadAfterDelivery` to allow a new transition after the live badge was read.
2. `src/harness/busy-delegation.ts:14` passes `delivered` to the caller's tracker. `src/harness/busy-status.ts:141` arms the timer only when `markUnread` raises a badge.

## Implementation steps

1. Update `BusyTracker.observe` in `src/harness/busy-status.ts` to record consecutive unanswered-gate captures and reconcile a post-delivery gate only when newly observed. A repeated frame keeps the tab idle and its read badge quiet. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Add the regression cases below and clarify local gate behavior in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## UI design

1. The harness tab strip shows the existing unread badge, and the notification area shows the existing waiting message when escalation runs. A continuing prompt still needs input. Reading it clears the badge through the existing focus and dwell interaction.

## Tests

In `src/harness/busy-status.test.ts`, deliver a caller-routed question through the local queue while the same unanswered permission gate stays on screen. Verify a read badge stays clear through repeated captures and a full escalation interval (requirement 1). Leave it unread in a second case and verify notification at the original deadline (requirement 2). At the tracker layer, observe an unanswered gate, deliver a write, repeat the gate, observe one ordinary ready frame, and return to the gate. Verify that the returning gate reports unread immediately (requirement 3).

## Out of scope

Remote delegation wiring, permission detection and approval, command help, and PR description edits.

## Verification

Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`. In a scratch instance, read a local caller's permission badge, switch away, and deliver a caller-routed question while the prompt stays on screen. After thirty seconds, the tab should still have no unread badge and there should be no new waiting notification. A reappearing badge or new waiting notification indicates a regression.
