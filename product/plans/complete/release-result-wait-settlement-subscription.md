# Release a result wait's settlement subscription when the wait ends

**Complexity: 3/10** — ~10 added production lines across 3 files with 6 requirements and 3 test scenarios (p≈4.58)

## Goal

A bounded result wait races the run record's settlement against its own timer and abort signal. Today the settlement side is a promise continuation, which cannot be unregistered: when the timer or the abort signal wins, the continuation stays attached to `record.settled.promise` until the run settles, keeping the wait's closure, the request's `AbortSignal`, and the resolved waiter reachable from the record. A client polling the result action on a long-lived run accumulates one retained closure per poll for up to the 24-hour deadline. This fix makes the settlement subscription removable so every wait outcome releases it.

## Requirements

1. A run record exposes a settlement waiter collection that a waiter can join and leave, replacing the single settlement deferred.
2. The accepted terminal settlement notifies every registered waiter after the status fields are latched, iterating a copy of the collection and clearing it first.
3. A result wait registers its `finish` callback before racing, and `finish` removes that callback alongside clearing its timer and abort listener.
4. Timer expiry releases the waiter: the run stays live with its deadline timer armed and the call returns the current projection.
5. Request abort releases the waiter: the run stays live with its deadline timer armed and the call returns the current projection.
6. Settlement resolves a still-pending wait with the terminal projection and leaves the waiter collection empty.
7. A zero wait or an already-settled run still returns immediately without registering a waiter.

## Design decisions

- Name the collection `settlementWaiters: Set<() => void>` on `RunRecord`, created by `createRunRecord`: a `Set` supports `add` and `delete` from inside the waiter, which no promise continuation can do.
- Replace `settled: Deferred<void>` outright rather than keeping both handles. `run-wait.ts` is its only consumer and `run-settlement.ts` its only resolver, so there is no second subscriber to preserve.
- In `settleRun`, snapshot the set with `[...record.settlementWaiters]`, clear it, then invoke each callback. Clearing first makes the collection empty before any callback runs and keeps a re-entrant waiter from looping.
- Keep `finish` idempotent through the existing `done` flag, so settlement, expiry, and abort racing each other still resolve the waiter once and delete the same entry harmlessly.
- Drop `deferred` and `Deferred` from `run-record.ts` once the field is gone; an unused import fails lint.

## Preserved behavior

1. An expired wait returns the current status and leaves the run live with its deadline timer armed; must never cancel the run. Pinned by `returns the current status when a result wait expires and leaves the run live` in `src/harness/delegation/run.test.ts`.
2. An aborted wait clears its own timer and leaves the run and deadline intact. Pinned by `aborting a result wait removes its waiter and leaves the run and deadline intact`.
3. Settlement resolves a pending wait with the terminal status, answer, and run link. Pinned by `resolves a result wait with the terminal status, answer, and link`.
4. A zero wait and an already settled run return immediately. Pinned by `returns immediately for a zero wait and for an already settled run`.
5. A negative, fractional, or oversized wait is refused without creating a wait timer. Pinned by `refuses a negative, fractional, or oversized wait without creating a wait timer`.
6. The deadline still settles the run `timed_out` and stops the child. Pinned by `settles timed_out at the deadline and stops the child`.

## Assumptions

1. `src/harness/delegation/run-wait.ts:34` `void record.settled.promise.then(finish)` is the only subscription to the settlement handle.
2. `src/harness/delegation/run-settlement.ts:51` `record.settled.resolve()` is the only settlement of that handle.
3. `src/harness/delegation/run-record.ts:73` `settled: deferred<void>()` is the only construction of it, and `createRunRecord` is the only `RunRecord` constructor.
4. `src/harness/delegation/run.test.ts:863` `expect(vi.getTimerCount()).toBe(0)` runs after every deadline and wait test, so a new test must cancel its run or let every timer fire.

## Existing functionality

1. `src/harness/delegation/run-wait.ts:25-31` already has an idempotent `finish` that clears the timer, removes the abort listener, and resolves the waiter; the collection removal belongs beside those cleanups.
2. `src/harness/delegation/run-settlement.ts:36-53` already latches the first accepted terminal outcome, clears the deadline timer, and is the single settlement entry point; the waiter notification replaces the deferred resolution in place.
3. `src/harness/delegation/run-record.ts:67-80` `createRunRecord` centralizes record construction, so the collection is initialized in exactly one place.

## Implementation steps

1. In `src/harness/delegation/run-record.ts`, replace the `settled` field on `RunRecord` with `readonly settlementWaiters: Set<() => void>`, initialize it as `new Set()` in `createRunRecord`, and remove the now-unused `deferred`/`Deferred` import. Run `$janissary/scripts/run.mjs check-diff` as the checkpoint (type errors land in `run-wait.ts` and `run-settlement.ts` until steps 2 and 3).
2. In `src/harness/delegation/run-settlement.ts`, replace `record.settled.resolve()` in `settleRun` with a snapshot of `record.settlementWaiters`, a `clear()` on the set, and an invocation of each snapshotted callback, after the status fields and deadline timer are handled. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/run-wait.ts`, add `finish` to `record.settlementWaiters` before creating the timer, and in `finish` delete it from the set beside `clearTimeout(timer)` and `signal?.removeEventListener('abort', finish)`. Run `$janissary/scripts/run.mjs check-diff`.
4. Confirm no other file references `settled` on a run record (grep `settled` under `src/harness/delegation/`), then run `$janissary/scripts/run.mjs check-diff` once more.

## Tests

In `src/harness/delegation/run.test.ts` under `run deadlines and result waits`:

1. `releases an expired and an aborted wait from the settlement waiters` (requirements 4, 5): launch a run, start a wait, assert `record.settlementWaiters.size === 1`, expire it with fake timers, await the result, assert size 0 and `record.deadlineTimer` still defined; start a second wait with an `AbortController` signal, assert size 1, abort, await, assert size 0 and the deadline timer still defined; cancel the run at the end so the `afterEach` timer count reaches 0.
2. `clears the settlement waiters when settlement resolves a pending wait` (requirement 6): launch, attach the child, start a wait, assert size 1, settle `completed`, assert size 0, and await the terminal projection.

The preserved-behavior tests listed above must keep passing unchanged.

## Out of scope

- Changing the 30-second wait bound, the 24-hour deadline, the result projection, or any tool schema.
- Any help or documentation change: no command, flag, or key binding changes.
- Changing how a wait's outcome interacts with the run; the wait still never cancels it.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npx vitest run src/harness/delegation/run.test.ts` for the affected suite. Read the diff and confirm: no `settled` field remains on `RunRecord`, `settleRun` clears the set before invoking waiters, and `finish` deletes itself on every path. A regression shows up as a nonzero `settlementWaiters.size` after expiry or abort in the new test, which the old promise-continuation behavior would produce.
