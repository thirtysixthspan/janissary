# Preserve idle badge deduplication during delegation

**Complexity: 2/10** — One production file, four requirements, and five test scenarios (p=4.06).

## Goal

Keep an ordinary idle prompt that has already reported unread from raising a second badge or restarting its idle escalation when delegation ends without a delivered write.

## Requirements

1. For the backlog's “identical ready capture during delegation,” preserve the existing unread report and emit no duplicate when delegation ends, whether a recheck or a new capture arrives first.
2. For “preserve existing behavior for … attach snapshots,” use the snapshot's cleared unread state as the new baseline, including when a delegated capture arrives after the snapshot.
3. For “preserve existing behavior for … delivered writes,” verify a first idle commit after delivery still requires two captures and reports idle without unread if delegation remains outstanding.
4. For “preserve existing behavior for … recap,” keep accepting a new recap classification during delegation even when the preceding ordinary prompt reported unread.

## Design decisions

- Keep the previous report when delegation is the only change to a committed ordinary ready classification with an unread baseline. Use the existing reporting path for a first ready commit and for recap changes.
- Use the existing readiness reset and reporting baseline for delivered writes and attach snapshots.

## Preserved behavior

1. “clears busy without unread while delegating and reports unread on a later eligible capture” guards against keeping the busy dot active on the first delegated idle commit.
2. “reports unread immediately for an unanswered permission gate during delegation” guards against delegation masking a prompt that needs a user answer.
3. “reports a parked tab as not-busy and never unread, whatever the stuck flag says” guards against flagging a scheduled resume.
4. “restarts the fresh debounce if a busy capture follows the first ready capture after delivery” guards against counting a stale or interrupted capture toward idle.
5. “preserves the unread deduplication baseline when a write is delivered” guards against treating a delivered write itself as a busy report or a new idle badge.

## Assumptions

1. `src/harness/busy-status.ts:76` uses `resetReady` to discard staged and committed readiness on delivery, busy, gate, or parked observations.
2. `src/harness/busy-status.ts:42` uses `snapshot` to replace the reporting baseline with unread cleared.

## Existing functionality

1. `src/harness/busy-status.ts:50` uses `observe` to commit readiness after two captures.
2. `src/harness/busy-status.ts:70` uses `recheck` to report newly eligible unread from the most recent committed classification.

## Implementation steps

1. Update the ready branch of `BusyTracker.observe` in `src/harness/busy-status.ts` to preserve an unread report across repeated ordinary idle captures during delegation. Continue recording the latest recap classification. Run `$janissary/scripts/run.mjs check-diff`.
2. Cover the regression and boundaries in `src/harness/busy-status.test.ts`. Record the badge behavior in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. In the tab strip, a cleared unread badge stays cleared when the same idle prompt is captured during delegation and the delegation ends without a delivered write.

## Tests

- In `src/harness/busy-status.test.ts`, repeat an already reported ordinary idle prompt during delegation and exercise both orders of recheck and capture when delegation ends.
- In the same file, cover the attach snapshot baseline, the fresh debounce after a delivered write, and the transition from a reported ordinary idle prompt to a recap during delegation.

## Out of scope

Local and far-side subscriber wiring, delivery policy, and changes to the tab strip or help commands.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Exercise the real tracker with two ordinary ready captures, a repeated delegated capture, and a recheck when delegation ends without delivery. The first pair reports unread once. Any transition from the repeat or the recheck means the same prompt can raise another badge. This unit's delegation signal is driven through the tracker tests while subscriber wiring is pending.
