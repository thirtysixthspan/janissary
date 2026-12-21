# Suppress and recheck committed idle decisions in BusyTracker

**Complexity: 4/10** — one tracker file, ~39 added lines and 14 test scenarios (p=5.17)

## Goal

Teach the common tracker how to decide badge eligibility while delegation is outstanding. Source: `product/plans/complete/suppress-idle-badge-during-delegation.md`. Dependencies: none. This additive API is built before the local and far-side consumers.

## Requirements

1. A ready commit observed with `delegating` clears busy and reports unread false. A later ready capture with `delegating` false uses ordinary badge eligibility. This supplies the tracker decision for source Requirements 1–4, “Suppress the badge … on the ready-commit branch”.
2. An unanswered permission gate reports unread on the first capture even with `delegating` true, as required by source Requirement 6, “Keep the stuck permission gate … badging exactly as today”.
3. A recheck can report newly eligible unread from an ordinary committed-ready level when `delegating` is false. It reports nothing while still delegating, after the tracker returns to busy, in the gate or parked branch, or for a recap. This supplies source Requirement 8, “When the last outstanding run settles, recheck the tab”.
4. A delivered caller write restarts the debounce without reporting a transition. The next ready commit requires two fresh consecutive ready captures. A busy capture interrupts that sequence. Source Requirement 8 calls for “no badge flashing up while the event prompt is being pasted”.

## Design decisions

- Extend `BusyObservation` with optional `delegating` defaulting to false. Apply it only when computing the ready-commit decision in [assumption 1](#assumptions). Keep `BusyTracker` independent of `Managers` and let the host supply its current reading.
- Keep one optional standing ready value that carries whether the last committed ready capture was recap-exempt. Update it on every ready commit, including one whose output deduplicates. Clear it on busy, gate or parked captures. A gate or parked capture can clear the dot immediately without supplying a ready level to recheck.
- Provide `BusyTracker.recheck(delegating, delivered)`. On delivery clear both `pendingReady` and the standing ready value before returning. This leaves the dot and wire baseline as reported and prevents a later wake-up during the fresh debounce from using the old ready level.
- Compute any recheck result from the current standing ready value and supplied `delegating` value. Report only a positive unread decision through the same `reported` comparison as `observe` in [assumption 2](#assumptions). This makes repeated signals deduplicate and prevents a signal from retracting a previous badge or changing its reporting baseline. The ready value carries the last screen decision, with no deferred or owed badge.

## Preserved behavior

1. A tab parked on a scheduled resume goes not-busy and never badges. Guard against a parked capture raising unread or escalating because it was reordered. Keep `src/harness/busy-status.test.ts` › `BusyTracker` › “reports a parked tab as not-busy and never unread, whatever the stuck flag says” passing.
2. A Claude `recap:` idle commit stays badge-exempt. Guard against a settlement recheck badging or arming a recap. Keep `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › “arms for nothing on a claude recap, which is badged-exempt” passing.
3. The far-side attach snapshot sets the last reported transition to its explicit unread-false result. Guard against an equal pre-attach transition being dropped after attach. Keep `src/harness/busy-status.test.ts` › `BusyTracker` › “resets its reported baseline to a snapshot, so a later decision equal to one from before the snapshot is reported again” passing.

## Assumptions

1. `src/harness/busy-status.ts:62` commits ready in `else if (this.pendingReady)`.
2. `src/harness/busy-status.ts:66` compares both `this.reported?.busy` and `this.reported.unread` when deduplicating.
3. `src/harness/busy-status.ts:36` uses `return this.busy` in `current()` without changing the reporting baseline.
4. `src/harness/busy-status.ts:42` exposes `snapshot()` for a report with unread false.

## Existing functionality

1. `src/harness/busy-status.ts:54` handles `parked` and permission gates ahead of ready classification.
2. `src/harness/busy-status.ts:64` uses `endsWithRecap(capture.text)`.
3. `src/harness/busy-status.ts:129` feeds every local busy-tracked capture into `tracker.observe(capture, name, observation)`.
4. `src/remote/serve-processes-detect.ts:84` feeds far-side captures through `tracker?.observe(capture, harnessName, observation)`.

## Implementation steps

1. Edit `src/harness/busy-status.ts` and `src/harness/busy-status.test.ts`. Add the optional input and public recheck, share the ready decision and transition dedupe, and keep the standing ready value independent of `snapshot()` and `current()`. The tracker file has about 70 code lines before the change, so this addition fits the 200-line limit without splitting the class. The optional input and additive method keep both existing capture consumers compiling without changes. For example, a ready capture after an eligible suppressed commit may report unread true once the run stops counting, but one ready capture after delivery only starts the debounce. Run `$janissary/scripts/run.mjs check-diff` as the build and verification command for this step.

## Tests

1. In `src/harness/busy-status.test.ts` › `BusyTracker`, verify two ready captures with `delegating` report not-busy and unread false. On another ready capture after delegation clears, expect ordinary unread (requirement 1).
2. Verify a stuck gate immediately reports unread during delegation. An approved gate supplies no standing ready level (requirements 2–3).
3. After an eligible suppressed commit, a recheck while still delegating reports nothing and a recheck after delegation clears reports unread once. Repeat the wake-up to verify dedupe. After an ordinary unread decision, a recheck with `delegating` true reports nothing and a later false recheck still deduplicates (requirement 3).
4. After an eligible suppressed commit, test intervening busy, gate and parked captures as separate cases. Each invalidates the standing ready value and prevents recheck from raising unread. A suppressed recap commit likewise yields nothing when delegation clears (requirement 3).
5. Verify delivered recheck reports nothing both from a stored commit and when only the first ready capture was staged. In each case another recheck reports nothing, one fresh ready capture reports nothing and the second consecutive ready capture can report unread. Insert a busy capture between the two fresh ready captures in a separate case and verify it restarts the count. After delivery, a harness that stays at its prompt can still raise unread after two fresh captures (requirement 4).
6. Take a snapshot after an eligible suppressed commit and then clear delegation. The snapshot keeps unread false, and recheck still uses the current ready value to report unread (requirement 3 and preserved attach baseline).

## Out of scope

Local and far-side subscriptions come in later units. The capture classifier, wire frames, new busy states that force a delegating tab's dot to blink, and delaying only the notification are outside this unit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. With the scratch app at this checkpoint, hide a Claude harness with no delegated runs before it reaches its idle prompt. Confirm its dot stops after the existing debounce, the flag appears, and the waiting notification follows after thirty seconds. A missing flag or an immediate ready flag on the first capture fails the existing behavior. The tracker tests verify the new inputs and levels directly until the host consumers land.
