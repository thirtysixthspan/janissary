# Clarify when a remote reattach resets idle badge deduplication

**Complexity: 1/10** — Spec wording only, with zero production files edited and zero new test scenarios (p=1.578).

## Goal

Explain when a remote reattach lets an ordinary idle prompt report unread again after delegation. A maintainer should be able to tell a fresh unread report from a duplicate.

## Requirements

1. Qualify the existing delegation rule with the backlog's condition, “while the prior unread report remains the tracker's baseline.” Finishing without a delivered terminal write in that case leaves the badge and escalation countdown as they were.
2. Explain that “a remote attach snapshot seeds an unread-false reporting baseline” for the idle prompt. The idle snapshot leaves any existing visible badge in place.
3. Explain that “an existing idle prompt can report unread once it is eligible again” after the snapshot, even when delegation finishes without a delivered terminal write.

## Design decisions

- Explain the reattach case next to the normal deduplication rule in **Busy/ready status**, where the reader can see which reporting state each case starts from.
- Describe the snapshot's unread signal separately from the badge the tab is already displaying.

## Preserved behavior

1. “deduplicates a ready capture during delegation when %s comes first afterward” guards against a duplicate unread report when delegation ends with the prior unread baseline, whether a recheck or a capture comes first.
2. “deduplicates against a reconnect snapshot after a delegated ready capture” guards against suppressing the first eligible unread report after a snapshot or repeating that new report on the next capture.

## Assumptions

1. `src/harness/busy-status.ts:42` uses `snapshot` to retain the busy value and set the reported unread value to false.
2. `src/harness/busy-status.ts:119` uses `applyBusyTransition` to clear an unread badge when the harness reports busy. Its idle branch only calls `markUnread` when the report signals unread.

## Existing functionality

1. `src/harness/busy-status.ts:74` uses `recheck` to reconsider the committed prompt when delegation changes.
2. `src/harness/busy-status.ts:89` uses `report` to suppress a decision that matches the last busy and unread report.

## Implementation steps

1. Update the idle badge paragraph under **Busy/ready status** in `product/specs/harness.md` with the baseline condition and the remote reattach case. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only repair. Review the changed spec against `BusyTracker.snapshot`, `applyBusyTransition`, and the existing reconnect and deduplication regression cases in `src/harness/busy-status.test.ts`. Run the existing test file.

## Out of scope

Application code, test changes, help pages, and the pull request description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the changed spec alongside the tracker, transition handler, and reconnect regression. Confirm that the same idle prompt produces no duplicate with the prior unread baseline, that an idle snapshot leaves the displayed badge in place, and that the prompt can report unread once eligible after the snapshot. The wording is incomplete if it implies that reattaching at idle clears the badge or prevents a later unread report.
