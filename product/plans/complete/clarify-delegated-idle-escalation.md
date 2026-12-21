# Clarify when delegated delivery starts a fresh idle escalation

**Complexity: 2/10** — One production file, four requirements, and four timing scenarios (p=4.20)

## Goal

Keep a hidden local caller eligible for a fresh idle badge when the previous badge is read during the delivery debounce, and describe when an existing escalation deadline is kept or replaced.

## Requirements

1. Successful delivery still requires “two fresh consecutive ready captures” for ordinary idle badging (`product/specs/harness.md` § Busy/ready status).
2. An eligible caller whose badge was cleared before the fresh idle commit badges at that commit and gets a new thirty-second deadline. This includes a caller that “never reacts” to the delivery (canonical feature plan, Design decisions).
3. If the caller stays unread and no intervening idle decision suppresses badging, the delivery and fresh idle commit preserve the running deadline (recorded review issue, “deadline preservation while unread”).
4. If outstanding work suppresses the fresh idle commit while the existing badge is still up, the badge and its pending timer survive that commit. The last settlement can reassert unread and replace the deadline (recorded review proposal, “overlapping work can cause an unread caller's deadline to restart”).

## Design decisions

- Read the local caller's live unread state for the first ordinary ready commit after delivery. Delivery continues to invalidate readiness at once. Limit reconciliation to that fresh commit so normal steady-idle captures retain their deduplication.
- Keep the existing behavior when another run remains outstanding through the fresh idle commit. The tracker reports idle without requesting unread. `applyBusyTransition` retains the live badge and timer on that report. A later eligible unread report can rearm the timer because `markUnreadTab` returns true for eligible tabs that already carry the badge.

## Preserved behavior

1. A busy capture discards staged readiness. Keep “restarts the fresh debounce if a busy capture follows the first ready capture after delivery” in `src/harness/busy-status.test.ts` passing so an earlier ready capture cannot trigger a premature badge.
2. Ordinary idle captures during delegation keep an ineligible caller quiet. Keep “waits for a caller-question write and two fresh captures (other run: %s)” passing so the badge is still gated on the last outstanding work.
3. An unanswered gate can badge immediately during delegation. Keep “badges an unanswered gate immediately for a delegating %s” passing so the delivery debounce cannot delay a permission prompt.
4. An ordinary local idle report clears its badge on renewed activity. Keep “cancels when the harness goes back to work” passing so an old deadline cannot fire during work.

## Assumptions

1. `src/harness/busy-delegation.ts:13` passes `delivered === true` only to the live caller. That delivery signal resets readiness before fresh captures are processed.
2. `src/tab/transcript/events.ts:112` assigns `tab.hasUnread = true` for an eligible tab even if the badge is already up. `src/harness/idle-notification.ts:38` uses `release(tab)` to replace any pending deadline.

## Existing functionality

1. `src/harness/busy-status.ts:78` uses `recheck` to invalidate readiness on delivery and reevaluate ordinary idle when work settles.
2. `src/harness/busy-status.ts:100` uses `report` to deduplicate decisions. `src/harness/busy-status.ts:128` uses `applyBusyTransition` to update the local badge and arm escalation.
3. `src/harness/busy-status.test.ts:950` already drives real delegated-question delivery, captures, the live badge, and the notification clock for the read-before-delivery and continuously unread cases.

## Implementation steps

1. In `src/harness/busy-status.ts`, have delivery invalidate readiness and mark the next ordinary ready commit for reconciliation. Feed live unread into `BusyTracker.observe` from `busyStatusHandler`. At that commit, drop a stale unread report if the live badge is clear, then apply the usual outstanding-work and ready rules. Consume the marker at the commit and reset it on busy, parked, or gate captures. Run `$janissary/scripts/run.mjs check-diff`.
2. Extend the local handler regression cases in `src/harness/busy-status.test.ts` to cover a read between the first and second fresh capture and an overlapping run that settles after both captures. Verify badge state, timer identity, and notification deadlines. Run `$janissary/scripts/run.mjs check-diff`.
3. Clarify both event orderings in `product/specs/harness.md`, including how a later settlement can replace a pending deadline while the badge is already up. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing tab-strip unread flag can reappear on the second fresh ready capture after a read, while the hidden caller stays at its prompt. The existing idle notification names and links to the caller thirty seconds after the newly armed deadline starts. Presentation and interactions use the current badge and notification surfaces.

## Tests

- In `src/harness/busy-status.test.ts`, keep the read-before-delivery and continuously unread variants of “keeps idle escalation tied to the live badge after delivery.” Add a variant clearing the badge after delivery and the first ready capture. It must stay clear until the second capture, then badge and notify at the fresh deadline.
- In the same suite, deliver a question while another run stays active. Assert that two ready captures keep the badge and original timer, then settle the last run and assert the notification fires at the replacement deadline.

## Out of scope

- Remote delegation wiring belongs to `suppress-idle-badge-during-delegation-4-remote-tabs.md`.
- Delivery queues, badge visibility rules, notification policy, help text, and PR description edits.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the local handler suite. In a scratch instance, deliver a caller-routed question while the caller stays idle. Clear its existing badge between the two fresh ready captures and leave the tab hidden by the second capture. The second capture should raise the badge and start a thirty-second deadline. Repeat with the badge up and a second run active through both captures. Its original deadline should remain pending until the last run settles and starts a fresh deadline. A missing badge after the second capture or a notification at the old deadline after settlement indicates a regression.
