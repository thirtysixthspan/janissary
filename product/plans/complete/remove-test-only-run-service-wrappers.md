# Remove the test-only RunService wrappers and the caller-tab-closed default reason

**Complexity: 2/10** — ~2 added production lines, 2 files edited, 5 requirements, 4 test scenarios (p=4.15)

## Goal

`RunService.pauseForUsageLimit`, `resumeFromUsageLimit`, `cancelCaller`, and `cancelDescendants` have no production caller. Tests exercise them instead of the entry points production actually uses, so the pinned behavior can drift from the real pause path in `continuation.ts` and the real cancellation paths. The wrapper `pauseForUsageLimit` even requires `resumeAt`, while the production transition in `run-pause.ts` allows it to be omitted. Removing the wrappers, and the `CALLER_TAB_CLOSED_REASON` default that only the dead surface reached, leaves one production surface and points the tests at it.

## Requirements

1. `RunService` no longer exposes `pauseForUsageLimit`, `resumeFromUsageLimit`, `cancelCaller`, or `cancelDescendants`, and its private `statusChange` helper that only the pause wrappers used is gone ("delete `pauseForUsageLimit`, `resumeFromUsageLimit`, `cancelCaller`, and `cancelDescendants`").
2. `CALLER_TAB_CLOSED_REASON` is removed, and `RunLifecycle.cancelCaller` takes its reason as a required argument, since every production caller already supplies one ("Remove `CALLER_TAB_CLOSED_REASON` if nothing uses it after the change").
3. `PARENT_RUN_ENDED_REASON` stays, still used by the deadline cascade ("keep `PARENT_RUN_ENDED_REASON` for the cascade").
4. The usage-limit delivery and send tests pause and resume the run through `pauseForUsageLimit` and `resumeFromUsageLimit` in `run-pause.ts`, the functions `continuation.ts` calls ("point the ... cases at `pauseForUsageLimit`/`resumeFromUsageLimit` in `src/harness/delegation/run-pause.ts`").
5. The nested-launch cancellation test cancels the parent through `RunService.cancel`, the production cancel entry point, and still asserts that the linked child is cancelled through the descendant cascade and its child handle is stopped once ("Every behavior those tests pin must keep passing against the production entry points").

## Design decisions

- Keep `RunLifecycle.cancelDescendants`; the proposal names `RunLifecycle` as the test target, and the lifecycle-level descendant test already pins the parent-stays-live behavior (see Assumption 4).
- Make the `reason` parameter of `RunLifecycle.cancelCaller` required rather than defaulting it to another constant, so a future caller must state why it is cancelling (see Assumption 2).
- The service-level nested test switches to `service.cancel(parent)` and asserts the parent is cancelled too; the "parent stays live" part is already covered at the lifecycle layer, so no behavior loses coverage.
- These are tests and internal methods only; no user-visible behavior, spec text, or help page changes.

## Preserved behavior

1. A usage-limit pause blocks delivery on an idle-looking screen until the resume clears it; regression: a prompt written while paused. Test: `stays blocked on a usage-limit pause whose screen looks idle until the resume clears` in `src/harness/delegation/delivery.test.ts`.
2. A follow-up is accepted while a run is provisioning or paused and refused after settlement; regression: a paused run refusing `send`. Test: `accepts a follow-up during provisioning and refuses one after settlement` in `src/harness/delegation/delivery.test.ts`.
3. Closing the caller cancels its outstanding runs, including a provisioning one, and leaves another caller's run untouched; regression: a provisioning child spawning after cancellation. Test: `closing the caller tab cancels its outstanding children, including a provisioning one` in `src/harness/delegation/run.test.ts`.
4. Descendant cancellation follows caller links and leaves the parent live; regression: the parent being aborted. Test: `cancels only the descendants and leaves the parent live` in `src/harness/delegation/run.test.ts`.
5. Ending a caller session cancels its runs before discarding records; regression: a run surviving session discard. Test: the `discardCallerSession` cases in `src/harness/delegation/run.test.ts` and `src/harness/delegation/local-service.test.ts`.

## Assumptions

1. The pause wrappers have no production caller: `src/harness/delegation/run-service.ts:175` "`pauseForUsageLimit(runId: string, resumeAt: string)`" and `:179` "`resumeFromUsageLimit(runId: string)`" are referenced only from `src/harness/delegation/delivery.test.ts:395`, `:403`, `:471`, `:474`.
2. Every production `cancelCaller` call passes a reason: `src/harness/delegation/run-service.ts:253` "`this.lifecycle.cancelCaller(caller, CALLER_SESSION_ENDED_REASON)`"; the default at `src/harness/delegation/run-lifecycle.ts:66` "`reason: string = CALLER_TAB_CLOSED_REASON`" is reached only by `src/harness/delegation/run.test.ts:1003`.
3. `RunService.cancelDescendants` is used only by `src/harness/delegation/run.test.ts:1118` "`service.cancelDescendants(parent.runId)`"; `RunService.cancelCaller` has no caller at all.
4. `PARENT_RUN_ENDED_REASON` is used by the deadline cascade at `src/harness/delegation/run-lifecycle.ts:160` "`this.cascade(record.runId, PARENT_RUN_ENDED_REASON, ...)`".
5. Production pauses through `src/harness/delegation/continuation.ts:136` "`pauseForUsageLimit(record, resumeAtIso, this.deps.now().toISOString())`" and resumes at `:149`.

## Existing functionality

1. `pauseForUsageLimit(record, resumeAt, now)` and `resumeFromUsageLimit(record, now)` at `src/harness/delegation/run-pause.ts:8` and `:16` are the production transitions the tests switch to.
2. `RunService.cancel` at `src/harness/delegation/run-service.ts:234` "`this.lifecycle.cancelRun(runId, reason)`" cascades to descendants and is the production cancel entry point for the nested test.
3. `lifecycleFixture` at `src/harness/delegation/run.test.ts:829` already builds a `RunLifecycle` for the lifecycle-level tests.

## Implementation steps

1. In `src/harness/delegation/delivery.test.ts`, import `pauseForUsageLimit` and `resumeFromUsageLimit` from `./run-pause.js` and replace the four `service.pauseForUsageLimit`/`service.resumeFromUsageLimit` calls with calls on the record, asserting the returned `true`. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run.test.ts`, change the nested-launch test to cancel the parent with `service.cancel(parent.runId)` and assert the parent and child are both cancelled and the child's stop handle ran once; pass `CALLER_SESSION_ENDED_REASON` to `lifecycle.cancelCaller` in the caller-close test. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/run-service.ts`, delete the four wrappers, the private `statusChange`, and the now-unused `run-pause.js` import. In `src/harness/delegation/run-lifecycle.ts`, delete `CALLER_TAB_CLOSED_REASON` and make `cancelCaller`'s `reason` required. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/delivery.test.ts`: the usage-limit pause and send cases now drive the `run-pause.ts` transitions (Requirement 4).
- `src/harness/delegation/run.test.ts`: the nested-launch case cancels through `RunService.cancel` and asserts the descendant cascade (Requirement 5); the caller-close case passes an explicit reason (Requirement 2).
- Requirements 1 and 3 are verified by typecheck: no remaining reference to the deleted members compiles, and the deadline cascade tests keep passing.

## Out of scope

- Removing `RunLifecycle.cancelDescendants`, which tests still use at the lifecycle layer.
- Any change to the production pause path in `continuation.ts` or to cancellation reasons users see.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the delegation server tests pass. Then `git grep -n "CALLER_TAB_CLOSED_REASON\|service.pauseForUsageLimit\|service.cancelDescendants" -- src` returns nothing; any hit means a wrapper or the constant survived.
