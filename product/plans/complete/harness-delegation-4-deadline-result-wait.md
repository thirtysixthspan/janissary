# Harness delegation 4: per-run deadlines and the bounded result wait

**Complexity: 4/10** — ~100 added lines, 6 requirements, 8 scenarios (p=5.09).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-1-run-record-settlement.md`, `harness-delegation-2-admission-retries.md`, `harness-delegation-3-cancellation-lifecycle.md`.

## Goal

Every delegated run gets its own clock. A launch may ask for a timeout up to 24 hours; the deadline starts when the receipt is issued, defaults to 24 hours, and keeps running through provisioning, input waits, and usage-limit pauses. Reaching it settles the run as timed out and stops the child. Separately, a `result` call may wait briefly for settlement, but that wait is bounded and belongs to the request, not to the run: when it expires, the call returns the current status and the run keeps going.

## Requirements

1. A launch may specify a timeout up to 24 hours. The deadline starts at receipt, defaults to 24 hours, and continues through pauses. (Source requirement 17.)
2. Reaching the deadline settles the run `timed_out` and stops the child. (Source requirement 18.)
3. A `result` call can wait briefly for settlement and returns the current status when that wait expires. (Source requirement 23.)
4. `waitMs` defaults to zero and accepts up to 30,000 milliseconds. (Source requirement 33.)
5. Each result wait has its own deadline and releases its resources when the request ends. The background job keeps its own cancellation lifecycle. (Source design decision “Give each result wait its own deadline and release its resources when the request ends.”)
6. A result for a settled run is retrievable whether or not its terminal event has been delivered. (Source UI design 7.)

## Design decisions

- **The deadline is stored as an instant, computed once.** The record keeps `deadlineAt` from receipt. A pause changes the status, never `deadlineAt`, so resuming does not extend the run. A timeout of zero is not a special case: the range check in admission already refuses it.

- **One deadline timer per run, armed at publication.** The timer settles `timed_out` through the same settlement entry point as every other terminal producer. It is cleared at settlement, so a completed run leaves no timer behind.

- **The result wait is a per-request waiter.** The wait registers a resolver on the record with its own `setTimeout`, races the record's settlement promise against it, and removes both on the first outcome or on the request's abort signal. An aborted request rejects or returns the current status according to the MCP cancellation rules in subplan `harness-delegation-8-harness-tool.md`; it never cancels the run.

- **`waitMs` is clamped by admission, not by the wait.** The tool schema and the service check the same 0 to 30,000 range, with zero as the default. A fractional or negative value is `invalid_request`.

- **Settled retrieval is independent of event delivery.** The result reader reads the record and the stored answer, never the caller's event queue, so a caller that missed an event still gets its answer.

## Preserved behavior

None found. This subplan extends new modules and changes no existing behavior.

## Assumptions

None found beyond the deadline bounds the source states.

## Existing functionality

1. `src/deferred.ts` provides the deferred promise helper already used for run completion in `src/agent/run.ts:6`. Reuse it for the settlement promise a result wait races against rather than hand-rolling a resolver pair.

## Implementation steps

1. Extend the run record with `deadlineAt`, a stored timer handle, and the settlement promise a result wait observes. Arm the timer when the record is published, and clear it in the settlement entry point, which also releases every settlement waiter. The timer is armed and expired in `src/harness/delegation/run-lifecycle.ts`, because deadline expiry is a settlement source beside cancellation and must stop the child through the same teardown; `src/harness/delegation/run-settlement.ts` is the settlement entry point that clears the timer.
2. Create `src/harness/delegation/run-wait.ts` with the bounded wait: resolve immediately for a settled record, otherwise register a waiter with its own timer and abort listener, and clean both up on every path. Return the current status projection when the timer wins and the settled projection when the record wins.
3. Wire the wait into the `result` action's service entry point, with `waitMs` defaulting to zero. The tool schema that exposes it is in subplan `harness-delegation-8-harness-tool.md`.
4. Extend `src/harness/delegation/run.test.ts` with the deadline and wait cases below, using fake timers.
5. Update `product/specs/harness.md` beside the delegated run sections with the deadline and bounded result wait behavior. It is the functional spec for this run lifecycle behavior, and no other subplan's plan names it.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/run.test.ts`:

- A run with no timeout receives the 24-hour default from its receipt time.
- A run with a short timeout settles `timed_out` at the deadline and its child is stopped.
- A run that pauses on input or a usage limit still times out at the original instant.
- A result wait that expires returns the current non-terminal status while the run stays live and later settles normally.
- A result wait that sees settlement returns the terminal status, answer, and link.
- `waitMs` of zero returns immediately; 30,000 is accepted; a negative, fractional, or larger value is refused.
- Aborting the request removes its waiter and leaves the run and its own timer intact.
- A settled run's result is readable before any terminal event has been delivered.

## Out of scope

- Cancellation sources other than the deadline (subplan `harness-delegation-3-cancellation-lifecycle.md`).
- Delivering the resumed or terminal events (subplan `harness-delegation-16-event-delivery.md`).
- The MCP schema fields for `timeoutMs` and `waitMs` (subplan `harness-delegation-8-harness-tool.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the new test file with fake timers and confirm by inspection that every case ends with no pending timer: `vi.getTimerCount()` is zero after each one.
