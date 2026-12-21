# Publish the caller-question notification after the prompt is queued

**Complexity: 2/10** — Two production files, two requirements, four test scenarios (p=3.87)

## Goal

Keep a caller's outstanding-work state accurate throughout caller-question registration, even with lifecycle event delivery disabled.

## Requirements

1. “Publish the caller-question notification after the prompt is queued.” A synchronous subscriber can read outstanding work as soon as the notification arrives, including while the caller's terminal queue is paused.
2. The proposal calls for publication after the shared path has “cleared a failed registration.” An unreachable caller sees no transient idle state while an undeliverable question is held.

## Design decisions

- Keep lifecycle event recording at the existing status transition. Run the question registration callback between that event and the outstanding-work notification.
- If a failed registration resumes the run during that callback, the resumed transition publishes the cleared state.

## Preserved behavior

1. The shared queue retains the question through successful Enter and another active run still keeps the caller outstanding. `delivery.test.ts` covers this in “holds an events-off question through delivery.”
2. The caller receives blocked before resumed. `delivery.test.ts` covers lifecycle order in “delivers started, blocked, resumed, and terminal events in that order.”
3. A far-side caller question can be aborted when the blocked child-state update is sent, and the run returns to running. `serve-mcp.test.ts` covers this in “releases a caller-targeted question aborted before its listener is registered.”

## Assumptions

1. `src/harness/delegation/run-outstanding.ts:6` checks `hasPendingWrites` before excluding a run with a held question.
2. `src/remote/serve-delegation.ts:71` invokes `waitForCallerAnswer` and announces the blocked child state from its delivery callback.

## Existing functionality

1. `src/harness/delegation/caller-question.ts:201` passes the synchronous enqueue callback to `beginClarification` and calls `endClarification` if it cannot deliver.
2. `src/harness/delegation/run-settlement.ts:103` calls `recordRunEvent` before notifying outstanding-work subscribers.

## Implementation steps

1. Extend `transitionRun` in `run-settlement.ts` to run an optional callback after lifecycle event recording and before publication. Let a synchronous replacement transition publish its own update. Move the `beginClarification` registration callback into that slot in `caller-question.ts`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the notification assertions below and clarify registration and failure in the Outstanding delegated work subsection of `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/harness/delegation/delivery.test.ts`, read the outstanding-work state inside the existing events-off notification, with and without a second run. The queue remains paused at the first notification. Verify the successful Enter signal and answer as before (requirement 1).
- In the same file, reject a question when the caller has no terminal. Check that the subscriber sees the resumed, cleared state and that events-on still records blocked before resumed. Run the failure case with lifecycle events off and on (requirement 2).

## Out of scope

The later local and remote microtask subscribers, far-side child-state publishing, and the other recorded PR findings remain outside this repair.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm test -- src/harness/delegation/delivery.test.ts -t 'holds an events-off question|publishes only cleared state'`. Inspect the registration assertions for the paused queue, Enter, and failed registration. A synchronous false read before Enter or before failed-registration cleanup fails the test.
