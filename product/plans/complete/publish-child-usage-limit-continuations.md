# Publish child usage-limit updates with their continuation
**Complexity: 3/10** — About 35 added production lines across two files, with five subscriber scenarios (p=4.46).

## Goal

Publish a delegated child's usage-limit wait after the run record reflects how the child will resume. Subscribers must be able to tell whether the child has outstanding work when the notification arrives.

## Requirements

1. Satisfy “make the published state reflect the resulting continuation” when the child enters a native, fallback, or mirrored wait.
2. Satisfy “notify when continuation presence changes on an otherwise unchanged pause” when a later capture adds a continuation at the same reset time or a native wait stops with no resume available.
3. Preserve the proposal's “one-resume and lifecycle event expectations” by publishing each continuation change without rearming on identical captures or adding another blocked event.

## Design decisions

- In `continuation.ts`, choose the resulting continuation before pausing. Preserve the existing scheduled fallback when a redraw cannot arm a new one. A native wait owns the resume only while Claude reports it.
- In `run-pause.ts`, compare the new wait and continuation with the previous ones and write the continuation before the shared transition. Install a newly armed fallback through the existing pre-notification callback, after the wait status is set. This keeps scheduling and settlement ordered on both hosts (Assumptions 1 and 2).
- Reuse the existing transition's lifecycle and notification logic. Keep the local and far-side subscriber design and the caller-question path intact.

## Preserved behavior

1. A changed wait must never create a second fallback for the same notice. `keeps one fallback for an unchanged Claude notice whose reset is behind the clock` covers redraws after a scheduled resume.
2. A native wait must withdraw an existing fallback without reporting an early resume. `withdraws a scheduled fallback when a native wait appears` covers withdrawal.
3. Finishing a fallback must return the run to running and queue one resumed event. `clears the block and queues one resumed event when the fallback settles` covers lifecycle order.
4. The caller must remain outstanding when a caller-routed question joins the terminal queue. `holds an events-off question through delivery (other live run: %s)` covers the state at publication and after Enter.

## Assumptions

1. `src/harness/delegation/run-settlement.ts:89` has a `beforeNotify` callback that runs after the transition's fields and lifecycle event are recorded.
2. `src/harness/delegation/local-delivery.ts:112` and `src/remote/serve-delegation-terminal.ts:113` both construct `RunContinuation`.

## Existing functionality

1. `src/harness/delegation/run-service.ts:149` exposes `isOutstanding` for the current incarnation.
2. `src/harness/delegation/run-pause.ts:8` provides `pauseForUsageLimit`, which uses the shared lifecycle transition.

## Implementation steps

1. Update `RunContinuation` and `pauseForUsageLimit` together so the wait, continuation, and any new fallback are established before the outstanding-work notification. For example, a native notice at an already-reported reset time publishes one update while the caller still has just one blocked lifecycle event. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing child tab badge stays suppressed while a native or scheduled resume is expected, including when the expectation changes during an existing wait. Existing placement, interaction, and idle escalation rules apply.

## Tests

- In `src/harness/delegation/run-outstanding.test.ts`, read `RunService.isOutstanding` synchronously in the existing bus subscriber. Observe initial Claude native and fallback waits and a mirrored Codex wait. Assert duplicate captures publish once and preserve the blocked event and schedule count. The original publisher reported the child as ineligible in each initial update.
- In the same suite, add a continuation to an existing wait at exactly the same reset time. Assert the child becomes outstanding in one notification with no additional blocked event. Also cover a native wait that loses its continuation at the same unknown reset time. The original unchanged-wait guard skipped both updates.

## Out of scope

Provisioning and progress notifications, subscriber wiring, and PR description edits.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Replay a stopped Claude usage-limit notice with a known reset, a native wait for the same reset, and then a ready capture through the run host. The replay observed an outstanding child in each notification, a single fallback withdrawn on the native wait, and one blocked event followed by one resumed event. The pinned branch carries the run-host notification path. The planned tab subscribers land in later work, so the replay verified the notification boundary.

Update `product/specs/harness.md` under Outstanding delegated work with the behavior for continuation changes during an existing wait.
