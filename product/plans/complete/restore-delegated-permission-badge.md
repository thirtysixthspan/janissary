# Restore immediate permission badges after delegated delivery
**Complexity: 2/10** — About seven added production lines in one file and two behavior scenarios (p=3.52).

## Goal

Notify the user when a hidden local caller stops at an unanswered permission prompt immediately after a successful delegated delivery, even if the user already read the caller’s previous idle badge.

## Requirements

1. The first post-delivery capture of an unanswered permission prompt raises the badge immediately when the prior idle badge was cleared, as requested in “Restore immediate badging for an unanswered permission prompt after a delegated delivery.”
2. The new badge starts a fresh escalation deadline. The proposal requires that “a repeated gate capture preserves the timer.”

## Design decisions

- Reuse the live-badge reconciliation at the ordinary ready commit for an unanswered, unparked gate before resetting readiness. The recorded issue identifies a stale unread decision at that point.
- Scope reconciliation to a successful delivery and an explicitly clear live badge so the same prompt deduplicates afterward.

## Preserved behavior

1. Ordinary readiness still requires two fresh captures. `requires two fresh ready captures after a write is delivered from $state` guards against committing from a stale or staged prompt.
2. Reading a badge during the ready debounce still lets the ready commit raise a fresh badge. `keeps idle escalation tied to the live badge after delivery (read: %s)` covers this and guards the original deadline when the badge stays unread.
3. A Claude recap stays exempt from the ordinary ready badge. `exempts a claude recap from unread on the ready transition, matching busyStatusHandler` guards that exemption.
4. A parked tab stays exempt. `reports a parked tab as not-busy and never unread, whatever the stuck flag says` guards the parked override.
5. A suppressed ready commit with another run outstanding retains its deadline until the last settlement. `replaces the pending idle deadline when the last run settles after a suppressed delivery commit` guards this timing.

## Assumptions

1. `src/harness/busy-status.ts:84` calls `resetReady(true)` after delivery, leaving the last reported transition available for deduplication.
2. `src/harness/busy-status.ts:198` reads `hasUnread` from the live local tab for each capture.

## Existing functionality

1. `src/harness/busy-status.ts:71` reconciles the `reported` baseline for an ordinary ready commit if the live badge is clear.
2. `src/harness/busy-status.ts:135` uses `applyBusyTransition` to arm escalation when the hidden tab is marked unread.
3. `src/harness/busy-status.test.ts:804` provides `delegation()`, a local fixture that exercises caller writes, live badge changes and fake timers.

## Implementation steps

1. In `BusyTracker.observe`, share the existing reconciliation between the debounced ready commit and the unanswered gate path. For the gate, reconcile before consuming the delivery marker and reporting the transition. Run `$janissary/scripts/run.mjs check-diff` through the task’s `npm --silent run check:diff -- --quiet` entry point.
2. Add the local regression in `src/harness/busy-status.test.ts` and run `$janissary/scripts/run.mjs check-diff` through the same entry point.
3. Describe the immediate permission badge and deadline in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff` through the same entry point.

## UI design

1. The existing unread badge in the caller’s tab strip appears as soon as an unanswered permission prompt is captured. The existing waiting notification appears after thirty seconds if the tab is still unread. Captures of the same prompt keep that timing.

## Tests

- `src/harness/busy-status.test.ts` starts with an idle badge, clears it, delivers a caller-routed question, and captures an unanswered permission prompt first. Assert the badge and a new escalation on that capture.
- Repeat the gate capture after time advances. Assert the same timer and one waiting notification at the deadline set by the first capture.

## Out of scope

Remote wiring belongs to the remote-tabs subplan.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`. In a scratch instance, open a local caller with `--no-auto-approve`, let it badge at idle, dwell to clear the badge, then hide it while a child delivers a caller-routed question. Have the caller reach an unanswered permission prompt as its first captured post-delivery state. The tab should badge as soon as the prompt is recognized, and the waiting notification should appear thirty seconds later even while the prompt remains on screen. A missing badge, late notification, or duplicate notification shows a regression.
