# Expose outstanding delegation and signal changes on the run host

**Complexity: 6/10** — ~85 added lines, 6 existing production files and 32 test scenarios (p=6.27)

## Goal

Give the owning host a way to tell whether a harness is waiting for delegated work or delivery. This supplies the state and change signal for the idle badge in `product/plans/complete/suppress-idle-badge-during-delegation.md`. Dependencies: none.

## Requirements

1. Under source Requirements 1 and 5, a caller is outstanding if it has a pending or in-flight shared write, any owned record has a queued event entry, or any owned record is non-terminal without a pending caller-routed question. This includes `provisioning`, `running`, `waiting_for_input`, and `waiting_for_usage_limit`. Queues cover a held question until its prompt leaves delivery and can keep the caller outstanding after settlement. A delivered unanswered question contributes no outstanding work from that record once its queues drain. The source answers are “Also wait for queued events” and “Badge the caller once delivered.”
2. Under source Requirements 3 and 4, a child is outstanding while its own run is non-terminal, except for a usage-limit wait without a native or scheduled continuation. Caller-bound queues do not extend a child's own run. The source answer is “Keep badging the child.”
3. Under source Requirement 10, reads match exact incarnations and fail open when the registry or record has no current match. Nested runs use each tab's two direct roles.
4. Under source Requirement 8, notify consumers after accepted settlement, accepted transitions, completed writes and failed writes that leave the queue. Cleanup for a permanently gone caller needs no wake-up.

## Design decisions

- Add `RunService.isOutstanding(incarnation)`, backed by `run-outstanding.ts`, using the service's registry and shared caller writes.
- Check both roles independently and combine their answers. Match caller records by incarnation through `RunRegistry.all()` without inventing a label or traversing ancestry. Query `childRun` for the input incarnation and use the terminal latch in both roles. The host adapters supply false for a missing service. The service itself reads without creating a queue or caching an answer.
- Add a typed `delegation` channel with an `outstanding-changed` event carrying `callerIncarnation`, optional `childIncarnation`, and optional `delivered: true` only after a successful paste and Enter. Record events may name both incarnations. Queue events name their owner as caller only.
- Hold and enqueue the caller-routed question in one synchronous continuation. `waitForCallerAnswer` currently awaits `beginClarification` before enqueuing (Assumption 4). An events-off transition therefore wakes a microtask subscriber before the pending question has a queue entry. Completing registration and enqueue together lets one deferred read observe both.
- Count the final write only until its in-flight slot is cleared. Distinguish success from a failure or lost lease since all three can finish the slot (Assumption 5). A failed write no longer supplies positive suppression evidence. Preserve existing retry, cancellation and error outcomes.

## Preserved behavior

1. Concurrent caller events stay serialized through paste and Enter. Guard against the new query or signal making two prompts overlap. Keep `src/harness/delegation/delivery.test.ts` › “writes two runs of one caller as two distinct paste-and-Enter writes” passing.
2. A failed delayed submit completes the writer and releases its boundary. Guard against the new delivery result leaving the write lease held on failure. Keep `src/harness/input.test.ts` › “signals completion after a failed delayed submit and releases the boundary” passing.
3. A failed caller write drops and the next prompt can start. Guard against the new signal preventing queue drain after a paste or Enter exception. Keep `src/harness/delegation/delivery.test.ts` › “drops a failed caller write and starts the next prompt” passing.

## Assumptions

1. `src/harness/delegation/run-record.ts:6` defines `NON_TERMINAL_RUN_STATUSES`.
2. `src/harness/delegation/run-record.ts:112` records `continuation?: RunContinuation`.
3. `src/harness/delegation/run-record.ts:97` records `pendingClarification?: RunClarification`.
4. `src/harness/delegation/caller-question.ts:197` uses `await beginClarification` before `deliverPrompt`.
5. `src/harness/input.ts:50` calls `onFinished?.()` in the delayed-submit cleanup and passes it to the boundary on a dropped wait.
6. `src/harness/delegation/run-settlement.ts:55` latches `record.terminalStatus` on the accepted terminal outcome.

## Existing functionality

1. `src/harness/delegation/run-registry.ts:41` provides `childRun` for the live child incarnation.
2. `src/harness/delegation/caller-writes.ts:101` provides `for(caller, deps)` for shared caller queues.
3. `src/harness/delegation/events.ts:102` shifts entries to a write that can start.
4. `src/harness/delegation/run-settlement.ts:51` provides `settleRun` for every terminal outcome.
5. `src/harness/delegation/run-settlement.ts:83` provides `transitionRun` for accepted non-terminal updates.
6. `src/harness/delegation/run-registry.ts:48` provides `all()` for the owner-local record scan.
7. `src/harness/delegation/caller-question.ts:77` provides `endClarification` to release the question and resume the record on immediate enqueue refusal.
8. `src/bus.ts:195` defines `BusChannels` for typed events.

## Implementation steps

1. Add non-allocating `hasPendingWrites` reads to `CallerWriteQueue` and `CallerWrites` in `src/harness/delegation/caller-writes.ts`. Pass the caller incarnation from the only queue constructor site, `CallerWrites.for`. Add the predicate in `src/harness/delegation/run-outstanding.ts` and keep the method and its direct `.js` import as the only additions in `src/harness/delegation/run-service.ts`, which is already about 196 code lines. Add the channel in `src/bus.ts`. In `src/harness/delegation/run-settlement.ts`, emit directly at the end of accepted `settleRun` and `transitionRun` calls after their normal event recording. A rejected settlement or transition emits nothing. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/input.ts`, pass a submit-success boolean to the existing `typeIntoHarness` completion callback. True means Enter returned under the current write lease or through the unleased path. Report false on a delayed submit error or stale lease, including the boundary's dropped callback. Keep the callback after releasing the lease, and keep the synchronous paste exception reaching the caller. Existing callers can ignore the argument. In `caller-writes.ts`, finish only the matching current write. Clear its slot before emitting directly, include `delivered` only on success, and use the same slot guard before a catch-path failure signal. A callback after `stop` is stale. `EventDelivery.abandon` and `CallerWriteQueue.stop` need no signal for teardown, and transferring an event entry into the shared queue needs none. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/caller-question.ts`, add an optional synchronous registration callback to `beginClarification` after its existing clock parameter. Invoke it with the accepted question ID after reporting the blocked transition and before returning. `waitForCallerAnswer` uses this callback to invoke its existing local or far-side delivery adapter and releases the clarification immediately if the adapter refuses enqueue. Keep the current unreachable or cancelled outcome, answer validation and queued-wait behavior, and leave direct callers that omit the callback compatible. This retains the status-before-paste order while closing the asynchronous gap. Keep this change within the 200-line limit by replacing the existing post-await delivery branch, with both adapters retaining their current contract. Run `$janissary/scripts/run.mjs check-diff`. For example, an events-off run with a held question is outstanding while the question paste waits for Enter, and its sole contribution ends once delivery finishes.

## Tests

1. Add `src/harness/delegation/run-outstanding.test.ts` for requirements 1–3. Run the predicate through the real service with an active run in each non-terminal status, settled empty records, a queued terminal entry, pending and in-flight shared writes, a running child, a limited child with no continuation, and both kinds of continuation. Verify that caller queues do not keep a settled child outstanding, that a nested child can qualify independently as a caller, and that unknown, retired, discarded and replaced incarnations return false unless the queried incarnation has its own outstanding work.
2. In that file, pin the wake-ups after an accepted settlement, a status transition, a successful write, a synchronous paste throw, a waiting paste throw, and a failed delayed Enter (requirement 4). Verify settled records and cleared slots are observable on the signal. A duplicate terminal report emits nothing, and a completion after discarding the old queue produces no wake-up. Reuse fake timers and the real `WriteBoundary` for the PTY cases. Unsubscribe and dispose fixtures after each test.
3. In `src/harness/delegation/delivery.test.ts`, add an events-off caller-question case using the shared production registration path and a subscriber that reads on the first microtask after the transition. Assert the caller stays outstanding through the queued and in-flight prompt, becomes eligible once the successful write drains, and stays outstanding if a separate run is still live (requirements 1 and 4). Preserve the existing caller/child fixtures and answer cleanup. In `src/harness/input.test.ts`, pin true on successful Enter and false on delayed submit failure or a dropped lease while keeping callback timing and release assertions.

## Affected spec

Update `product/specs/harness.md` to record this unit's outstanding-work rules alongside delegated run events. This is where the spec already defines caller event delivery and queue lifetime.

## Out of scope

Badge decisions and local or remote subscriptions come in later units. ACP query tracking is outside this feature.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. This unit exposes state and a signal for the later badge changes. Read `src/harness/delegation/run-outstanding.ts` against `src/harness/delegation/events.ts` and `src/harness/delegation/caller-writes.ts`, tracing a terminal event from the record queue into the write slot and through successful and failed completion. Read `src/harness/delegation/caller-question.ts` against the same predicate for an events-off question. A false outstanding answer between accepted registration and enqueue, or `delivered` on a rejected submit, indicates an incomplete implementation.
