# Specify the unread value and duplicate-suppression baseline of an attach snapshot
**Complexity: 1/10** — Wire comments in two production files, with zero executable lines or new test cases (p=2.05).

## Goal

Bring the remote protocol spec and wire comments into agreement with the attach snapshot and subsequent live reports.

## Requirements

1. Document that attach snapshots carry the “current `busy` value and `unread: false`, including when an unanswered permission prompt is on screen.”
2. Explain that “a ready snapshot can preserve an existing near-side badge and that a busy snapshot clears it.”
3. Explain that “a conditional idle report can repeat an unread decision after a live report establishes it,” and describe how the legacy wire boolean is derived from that comparison.

## Design decisions

- Scope the snapshot invariant to the far-side harness reports produced on successful attach. `BusyTracker.snapshot` draws its busy value from the current tracker state and sets unread to false.
- Explain the attach reset and the rolling classifier baseline together. Conditional live reports store the classifier decision even when the compatibility value on the wire differs.

## Preserved behavior

1. Attach uses the current busy value. `reports every harness process's current busy state via busyStates()` guards against sending stale status.
2. Attach resets the baseline to unread false even with an unanswered permission prompt on screen. `reports a distinct post-delivery permission prompt after quiet redraws (snapshot: true)` guards against carrying the prior unread decision into the snapshot.
3. A busy report clears a badge. `clears the unread badge when the harness reports busy again` guards against leaving the badge in place.
4. A ready report with unread false applies ready status without raising a badge. `does not mark unread on a busy-transition to false with unread: false` guards against raising one.
5. A conditional report uses the classifier baseline to choose the legacy value. `reports one fresh idle decision after delivery (snapshot during debounce: %s)` covers both the repeated decision and the changed decision after attach.

## Assumptions

1. `src/remote/serve-processes-detect.ts:94` uses `tracker?.snapshot()` and falls back to `{ busy: true, unread: false }` for a harness without a classifier.
2. `src/harness/busy-status.ts:125` assigns `this.reported = decision` before constructing the conditional wire value.

## Existing functionality

1. `src/harness/busy-status.ts:49` defines `snapshot`, which captures busy state and installs the attach baseline.
2. `src/harness/busy-status.ts:121` defines `report`, which compares classifier decisions and produces the older-reader fallback.
3. `src/remote/pty-session.ts:97` calls `applyBusyTransition` to apply the received status and badge decision.

## Implementation steps

1. Update the `busy-transition` comments in `src/remote/protocol.ts` and `src/remote/protocol-frames.ts`. Explain the attach values, their badge effects, and the fallback for a repeated live decision. Run `$janissary/scripts/run.mjs check-diff`.
2. Update the matching behavior in `product/specs/remote-server.md`. Include the effect of an unanswered permission prompt and show why a conditional idle report with `unread: false` can still ask for a new badge. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation and comment repair. Run the existing coverage in `src/harness/busy-status.test.ts`, `src/remote/serve-processes.test.ts`, and `src/remote/pty-session.test.ts` for the snapshot and baseline, post-delivery legacy values, and near-side badge handling.

## Out of scope

Runtime changes, new tests, and changes to the PR description or help pages.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and review the spec and both wire comments beside `BusyTracker.snapshot`, `BusyTracker.report`, and `applyBusyTransition`. Check that a ready attach leaves an existing badge in place, a busy attach clears it, and a conditional report can carry `unread: false` after repeating an unread classifier decision established by a live report. Verify that `product/backlog/pull-request.md` matches the master skeleton byte for byte after removing the entry.
