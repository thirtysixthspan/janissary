# Raise a fresh idle badge after a delegated write
**Complexity: 2/10** — About six added production lines in one file and two delivery scenarios (p=3.48).

## Goal

A hidden local caller can get another idle badge for a delivered result or question after the user has read the previous one. This resolves the recorded issue in PR #2669.

## Requirements

1. “Raise a fresh idle badge after a delegated write when the caller has already read its previous badge.” Once the final write succeeds, an eligible hidden caller raises unread and starts a fresh escalation on the second consecutive ready capture.
2. “Cover an already badged caller whose timer is still running during delivery.” Verify that a successful write and two ready captures preserve the existing badge and its original escalation deadline.

## Design decisions

- Read unread from the current tab during the local recheck and reconcile the tracker's previously reported unread bit only on successful delivery. Keep the observation and escalation paths shared.

## Preserved behavior

1. A successful question write still requires two fresh ready captures, and another outstanding run still suppresses unread. “waits for a caller-question write and two fresh captures (other run: %s)” pins both.
2. A settlement without a write keeps an existing badge and its deadline. “keeps the original escalation when a previously badged caller starts and settles a run” pins that timer.
3. A dropped write can make an existing prompt eligible. “holds a terminal event through delivery or a failed paste (fails: %s)” covers that path.

## Assumptions

1. In `src/tab/transcript/events.ts:134`, `clearUnreadTab` clears the live badge and emits `unread-cleared`. The tracker keeps its reporting baseline independently.
2. In `src/harness/busy-status.ts:77`, `recheck` resets staged and committed readiness for a successful write.

## Existing functionality

1. In `src/harness/busy-status.ts:118`, `applyBusyTransition` raises unread and arms escalation through the existing tab API.
2. In `src/harness/busy-delegation.ts:13`, the subscriber passes `delivered` to the caller and uses the live incarnation.

## Implementation steps

1. Extend `BusyTracker.recheck` in `src/harness/busy-status.ts` with the optional live unread state from the local handler. After resetting readiness for a successful delivery, clear the reported unread bit if the live badge is clear. For a caller who has read the badge, the first fresh capture leaves the tab quiet and the second can raise unread. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Add the regression cases below. Clarify the read-badge and still-unread cases in the local delivery paragraph of `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## UI design

1. Use the existing unread badge in the harness tab strip and the existing idle notification. Keep the existing visibility and focus rules.

## Tests

In `src/harness/busy-status.test.ts`, start with a hidden local caller at a badged prompt and deliver a caller-routed question through the existing queue. Keep the screen ready throughout delivery.

1. Clear the original badge through the tab API. Check for no badge and no timer at delivery and after one ready capture. Check that the second ready capture raises a badge and starts a full thirty-second escalation.
2. Keep the original badge, then check that the timer handle and original deadline survive delivery and two ready captures.

## Out of scope

Far-side wiring and its spec parity, help changes, and PR description edits.

## Verification

Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`. In a scratch instance, read a local caller's badge, hide it, and deliver a caller-routed question while the caller stays at its prompt. The badge should return on the second ready capture and escalate thirty seconds later. A missing badge or an early notification indicates a regression. Repeat while leaving the first badge unread and check that the original deadline holds.
