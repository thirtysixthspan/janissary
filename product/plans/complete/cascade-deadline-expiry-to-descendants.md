# Cascade a delegated run's deadline expiry to its descendants

**Complexity: 2/10** — ~2 added lines in 1 file, 5 requirements, 1 test scenario (p=3.63)

## Goal

A delegated run that reaches its deadline settles `timed_out` and stops its child, but its own nested runs are reached only indirectly, when the stopped child's tab close discards its caller session. When that tab never closes (a contained stop failure, or a remote child whose process outlives the stop), the nested runs keep running to their own 24-hour deadlines. The harness-delegation plan promises one cancellation token per run with nested launches linked by incarnation, so a run ending for any reason should end its branch. This fix makes deadline expiry cascade to descendants through direct caller links exactly as an explicit cancel does.

## Requirements

1. When a run reaches its deadline, every run whose recorded caller run is that run settles `cancelled` with the reason "Caller run ended." without any caller tab closing ("Cascade a deadline expiry to the run's descendants through direct caller links").
2. The cascade continues through grandchildren by following each descendant's own direct caller link, as cancellation does.
3. The expired run itself still settles `timed_out` with "Deadline reached." and stops its child.
4. A descendant that has already settled keeps its outcome when the parent expires.
5. A run that settled before its deadline fires does not cascade from the deadline timer (the settlement already cleared the timer).

## Design decisions

- Call the existing private `cascade` from `expire` after a successful settlement, with `PARENT_RUN_ENDED_REASON` and a visited set seeded with the expired run's id, mirroring `cancelRun`. Grounded in the entry's proposal and the existing cancellation path.
- Descendants settle `cancelled`, not `timed_out`: their own deadlines have not passed; they end because their caller run ended, which is what `PARENT_RUN_ENDED_REASON` names.
- Keep the indirect discard path unchanged; when it later runs it finds the descendants already settled and leaves them as they are, since settlement is idempotent.

## Preserved behavior

1. An expiring run settles `timed_out` with "Deadline reached.", aborts its token, and stops its child exactly once; the regression to avoid is the cascade replacing or delaying the parent's own teardown. Pinned by `settles timed_out at the deadline and stops the child` in `src/harness/delegation/run.test.ts`.
2. Explicit cancellation still reaches child and grandchild through direct caller links and leaves unlinked runs alone; the regression to avoid is a change to `cascade` that alters its traversal. Pinned by `closing a parent cancels its child and grandchild through direct caller links` in `src/harness/delegation/run.test.ts`.
3. The deadline is not extended by pauses; the regression to avoid is the expiry path changing timing. Pinned by `keeps the original deadline through input and usage-limit pauses` in `src/harness/delegation/run.test.ts`.

## Assumptions

1. `src/harness/delegation/run-lifecycle.ts:149` — `private expire(record: RunRecord)` settles through `settleRun` and returns early when it did not settle, so a cascade placed after that guard runs only on a real expiry.
2. `src/harness/delegation/run-lifecycle.ts:167` — `private cascade(parentId, reason, visited, statuses = [])` walks `this.runs.directChildren(parentId)` and settles each through `settleCancelled`, which returns early for an already settled record.
3. `src/harness/delegation/run-settlement.ts:73` — settlement clears `record.deadlineTimer`, so cancelled descendants leave no armed timers.
4. `src/harness/delegation/run-service.ts:95` — `launch(caller, request, options)` accepts `{ callerRunId }`, which records the direct caller link used by `directChildren`.

## Existing functionality

1. `src/harness/delegation/run-lifecycle.ts:56` — `cancelRun` already calls `this.cascade(runId, reason, new Set([runId]))`; reuse the same call shape in `expire`.
2. `src/harness/delegation/run-lifecycle.ts:10` — `PARENT_RUN_ENDED_REASON = 'Caller run ended.'` is the reason a descendant records when its caller run ends.
3. `src/harness/delegation/run.test.ts:1326` — the `run deadlines and result waits` block's fake timers and its `afterEach` check that no timers remain; the new test lives there.

## Implementation steps

1. In `RunLifecycle.expire` in `src/harness/delegation/run-lifecycle.ts`, after the parent's abort, workspace cancel, and child stop, cascade to descendants with `PARENT_RUN_ENDED_REASON` and a visited set seeded with the expired run's id. Update the `armDeadline` comment's description of expiry to say it also ends the run's descendants. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the regression test described under Tests. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` "Delegated run deadlines and result waits" to state that reaching the deadline also cancels the run's nested runs, as cancellation does.

## Tests

In `src/harness/delegation/run.test.ts`, inside `run deadlines and result waits`:

- `cascades a deadline expiry to nested runs through direct caller links` — launch a parent with a 5000 ms timeout, a child linked by `callerRunId` to the parent, and a grandchild linked to the child, all from distinct caller tabs; advance timers past the parent's deadline with no tab close. Expect the parent `timed_out` with "Deadline reached.", the child and grandchild `cancelled` with "Caller run ended.", and no timers left armed (the block's `afterEach`). Covers requirements 1, 2, 3, and 5 (the descendants' own deadline timers are cleared). Without the fix the child and grandchild stay `provisioning`.

## Out of scope

- Changing how the stopped child's tab close discards its caller session.
- Cascading other settlements (completion, failure) to descendants.
- Remote far-side cascade mechanics beyond the shared lifecycle.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm the new test and the existing deadline and nested cancellation tests pass. Manually, reading `expire` should show the cascade call after the guard on `settleRun`, matching `cancelRun`, and the harness spec's deadline section should say the run's nested runs are cancelled when it times out.
