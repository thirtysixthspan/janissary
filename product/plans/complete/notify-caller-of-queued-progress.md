# Notify the caller of queued progress
**Complexity: 2/10** — About 9 added lines in 2 production files, with 3 behavioral requirements (p=3.93).

## Goal

Signal outstanding caller work when a child reports progress after its question has been delivered and is still unanswered. The caller's idle detection can use that signal before the progress prompt is written.

## Requirements

1. “Emit a caller notification after the first progress event makes the event queue nonempty.” A subscriber reading outstanding work in that notification sees the queued work even when the terminal is blocked.
2. “Preserving events-off behavior and coalescing.” An events-off progress report adds no queued work or notification. Replacing an undelivered progress event emits no additional notification.

## Design decisions

- Have event recording report whether it changed an empty queue to a nonempty queue. Read the final queue after kicking delivery, which can synchronously discard events for a caller terminal that is gone.
- Emit the existing caller-only outstanding-work signal from the progress path when recording reports new queued work. Keep the status-transition and settlement signals at their existing call sites.

## Preserved behavior

1. Progress replacement retains only the latest undelivered prompt. “keeps one progress entry while the caller terminal is blocked” prevents duplicate or stale writes in `src/harness/delegation/delivery.test.ts`.
2. Events and a caller question keep separate paste-and-Enter writes. “never shares a write between a caller question and an event” prevents interleaving in `src/harness/delegation/delivery.test.ts`.
3. Events-off launches count before startup. “notifies before child startup with events: %s” prevents missing launch notifications in `src/harness/delegation/run-outstanding.test.ts`.
4. A permanently gone caller drops queued events. “stops the drain and drops queued events when the caller terminal is gone for good” prevents retrying obsolete events in `src/harness/delegation/delivery.test.ts`.

## Assumptions

1. `src/harness/delegation/run-outstanding.ts:8` counts `record.events.entries.length > 0` even while a question is pending.
2. `src/harness/delegation/caller-writes.ts:97` clears the write slot before it emits from `finish`.

## Existing functionality

1. `src/harness/delegation/events.ts:16` owns queueing, progress replacement, and delivery startup through `recordRunEvent`.
2. `src/harness/delegation/run-service.ts:165` accepts live child progress through `progress`, preserving role-attempt reporting before it calls `queueRunProgressEvent`.

## Implementation steps

1. Update `recordRunEvent` and `queueRunProgressEvent` so the first queued progress makes outstanding work immediately observable. Run `$janissary/scripts/run.mjs check-diff`.
2. Exercise the real progress action and queue with the regression cases below. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the progress case under “Outstanding delegated work” in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/harness/delegation/delivery.test.ts`, deliver a caller question and let its writes drain. Block the caller terminal and report progress twice. The first report triggers one subscriber read of outstanding work before either report can write. When the terminal becomes ready, only the latest progress appears, after the question and blocked prompt.
- Repeat with events off and confirm progress produces neither an outstanding notification nor a progress write.

## Out of scope

The idle debounce, usage-limit handling, other status notifications, and the shared write protocol.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the focused delivery tests. Inspect the subscription's sample after the first progress report while the terminal gate is closed. The caller becomes outstanding immediately. A missing notification or a read of false reproduces the bug. This branch's remaining idle tracking plans cover wiring the host signal to the busy indicator.
