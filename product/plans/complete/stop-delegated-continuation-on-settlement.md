# Stop a delegated continuation when its run settles

**Complexity: 4/10** — ~14 added production lines across 3 files, 5 requirements and 2 test scenarios (p=4.45).

## Goal

A delegated run's usage-limit continuation is host-local: an observer on the child's capture stream plus, for a Claude stop, at most one `auto-resume` entry on the child's schedule. Today the continuation is stopped only from `RunLaunchOutcome.settle`, which handles launch failure, refusal, tab close, and child exit, while a run that completes successfully settles through `RunService.complete` into `settleRun`, which stops the delivery loop but never the continuation. The observer and any scheduled entry then outlive the run until a later capture or the tab's close, and a fallback still pending when the child completes can fire afterwards and type the resume prompt into a finished child. The goal is to make every terminal settlement withdraw the continuation through the same cancel path the machine already uses, while the launch outcome's own call remains a harmless second stop.

## Requirements

1. Every terminal settlement of a run withdraws its usage-limit continuation: the record's continuation state is cleared and an entry the continuation scheduled itself is cancelled. This holds for successful completion through `RunService.complete` as well as for cancellation, deadline expiry, provisioning failure, launch refusal, child close, and child exit, because all of them settle through `settleRun`. (From the entry summary: "Stop the delegated continuation when the run settles successfully, not only when the launch outcome fails, closes, or exits.")
2. The withdrawal goes through `RunContinuation.stop`'s existing path: it cancels only the entry this machine scheduled, never the child tab's own auto-resume entry that an OpenCode or Codex continuation merely mirrors.
3. A withdrawal at settlement is silent: it queues no resumed event and changes neither the settled status nor the reason. The schedule's removed callback must not read as a delivered resume.
4. The launch outcome's existing call stays as a second stop: calling the stop twice cancels at most once and unsubscribes the reader at most once.
5. A new case in the run continuation block of `src/harness/delegation/delivery.test.ts` settles a record with a scheduled continuation and asserts the fake cancel ran, and the existing continuation tests keep passing.

## Design decisions

- Give `RunRecord` a host-local stop handle beside `deliveryLoop` instead of registering the cleanup with `settlementWaiters`. `settlementWaiters` is the result-wait notification set (`src/harness/delegation/run-wait.ts`), and a continuation cleanup has a different lifetime: it must also be dissociable when the continuation stops on its own, from a native wait superseding the fallback or the limit clearing, which a one-shot settlement waiter cannot express. The handle follows the `deliveryLoop` precedent: a function field at the end of the record, never projected.
- `startContinuation` registers the handle on the record and returns the same function, so the handle stored by `RunLaunchOutcome` and the one `settleRun` reaches are the same. The function self-guards by clearing the record field and stopping only once, so the later launch-outcome call is an idempotent second stop.
- `settleRun` invokes and clears the handle beside the delivery-loop stop, before the terminal event is recorded. It touches no status field: the continuation's stop deletes only the projected `continuation` state.

## Preserved behavior

1. A native wait still withdraws a scheduled fallback, and the cancellation queues no resumed event. Representative test: `withdraws a scheduled fallback when a native wait appears` in `src/harness/delegation/delivery.test.ts`.
2. A fallback that fires normally still returns the run to running and queues exactly one resumed event. Representative test: `clears the block and queues one resumed event when the fallback settles` in the same file.
3. The reader-fed continuation still stops through the handle `startContinuation` returns, clearing the record's continuation. Representative test: `feeds the run continuation from the child terminal reader` in the same file.
4. Settlement still latches the first terminal outcome, and a losing terminal report changes nothing. Representative tests: the settlement cases in `src/harness/delegation/run.test.ts`.

## Assumptions

1. `settleRun` is the single terminal entry point every producer reports through: `src/harness/delegation/run-settlement.ts:49` `// The one settlement entry point every producer reports through.`
2. Runtime handles are host-local and never projected: `src/harness/delegation/run-record.ts:91` `// ... the runtime handles at the end stay on the host that owns the run and are never projected.`
3. `RunContinuation.stop` is already idempotent through its `active` latch: `src/harness/delegation/continuation.ts:71` `stop(): void {` with `if (!this.active) return;`
4. `startContinuation` runs once per run at the started edge: `src/harness/delegation/local-launch.ts:148` `this.continuation = startContinuation(this.record, this.managers);`
5. `RunService.complete` settles only through `settleRun`: `src/harness/delegation/run-service.ts:157` `complete(runId: string, identity: RunCaller, answer: string): RunActionOutcome {` and its `settleRun(record, { status: 'completed', ... })` call.
6. The schedule's `removed` callback is the continuation's `settled` function: `src/harness/delegation/local-delivery.ts:107` `managers.schedule.add(label, resumeEntry(resumeAt), { fired: settled, removed: settled });`

## Existing functionality

1. `deliveryLoop` is the host-local handle pattern this fix copies: declared at `src/harness/delegation/run-record.ts:120` `deliveryLoop?: RunDeliveryLoop;`, registered by `Delivery.start` at `src/harness/delegation/delivery.ts:123` `this.record.deliveryLoop = { kick: ..., stop: ... };`, and stopped by settlement at `src/harness/delegation/run-settlement.ts:59` `record.deliveryLoop?.stop();`.
2. `RunLaunchOutcome.settle` already keeps a continuation stop handle and calls it before settling: `src/harness/delegation/local-launch.ts:222` `private settle(...)` and line 225 `this.continuation?.();`. The fix reuses it as the second stop rather than adding another.
3. `RunContinuation.stop` is the withdrawal path: `src/harness/delegation/continuation.ts:71` cancels only when `this.ownsSchedule` is set, and `delete this.deps.record.continuation;` clears the projected state.

## Implementation steps

1. `src/harness/delegation/run-record.ts`: add `continuationStop?: () => void;` beside `continuation` and `deliveryLoop` at the end of `RunRecord`, with a comment saying it is the host-local stop for the continuation's observer and scheduled entry, that settlement calls it so no resume outlives the run, and that it is never projected.
2. `src/harness/delegation/local-delivery.ts`: at the end of `startContinuation`, wrap the existing `unsubscribe(); continuation.stop();` in a self-guarding function that first clears `record.continuationStop` when it still names itself, then registers it as `record.continuationStop` and returns it. Keep the early `undefined` returns unchanged.
3. `src/harness/delegation/run-settlement.ts`: in `settleRun`, beside the delivery-loop stop, call `record.continuationStop?.()` and then clear the field. Leave the rest of the order (clarification release, reason, answer, terminal event, deadline) unchanged.
4. `src/harness/delegation/local-launch.ts`: no code change; `this.continuation?.()` in `settle` now lands after settlement on the same self-guarded handle and is a no-op, which the existing comment already explains.
5. `src/harness/delegation/delivery.test.ts`: add the regression test described under Tests.

Each step ends with `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/harness/delegation/delivery.test.ts`, `describe('run continuation')`:

- New: `withdraws a scheduled continuation when the run settles` (requirements 1, 2, 3). Build a `runningRecord()` and a fake `Managers` like the existing reader test: an observer list, `schedule.add` capturing its options, and `schedule.cancel` a `vi.fn` that invokes the captured `removed` callback. Call `startContinuation`, feed a Claude `STOP` capture so a fallback is scheduled, then `settleRun` the record as `completed` with the recorded child. Assert `settleRun` returned true, `cancel` ran once, `record.continuation` is undefined, the status stays `completed`, and no `resumed` event was queued.
- Existing cases that must keep passing: the rest of the block, especially `withdraws a scheduled fallback when a native wait appears`, `clears the block and queues one resumed event when the fallback settles`, and `feeds the run continuation from the child terminal reader` (requirements 4, 5).

## Out of scope

- The child tab's own auto-resume entry for OpenCode and Codex: it belongs to the tab, not the run, so settlement only unsubscribes and clears the mirrored continuation state.
- Changes to the schedule manager, auto-resume detection, or the delivery loop.
- Any user-facing UI or help page: no command, flag, or key binding changes.
- User and developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes (lint, typecheck, and the related server tests).
- Manual: run `npx vitest run src/harness/delegation/delivery.test.ts`; every case passes, including the new one. Then temporarily comment out the `record.continuationStop?.()` call in `settleRun` and rerun: the new test fails on `expected "vi.fn()" to be called 1 times` while the existing continuation tests still pass, proving the test pins the new settlement path. Restore the line and rerun green.
