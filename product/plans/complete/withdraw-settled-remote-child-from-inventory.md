# Withdraw a settled delegated run's child from the far-side process inventory

**Complexity: 3/10** — ~15 added lines across 4 files, 5 requirements, 3 test scenarios (p=4.68)

## Goal

A delegated run on a far host settles before its child's PTY has finished exiting. Until that exit, the far host's Attach inventory still names the child with its run id, so a `session-state-result` that arrives after `child-closed` makes the caller side re-project a closed child tab, and the adopt spawn that tab sends can start a fresh, untracked harness on the far host. The fix withdraws a run's child from the inventory the moment the run settles, and has the caller-side projection refuse to re-project a run it already closed, so reconciliation can only close a settled run's tab.

## Requirements

1. When a far-side delegated run settles, the far host's process inventory stops naming that run: the child's process entry no longer carries `runId`, `title`, or `caller`, from the moment `child-closed` is sent. From the entry: "Stop the far host from listing a settled run's still-exiting child in its process inventory".
2. The child's process entry itself stays in the table until its PTY exits, so its exit frame, run clone release, and lease release still happen on that exit. From the entry's proposal: "deletes `entry.child` (keeping the entry itself for its exit and lease release)".
3. A run that settles before it was announced is also withdrawn from the inventory.
4. On the caller side, a `session-state-result` that still lists a run whose projected tab was already closed opens no second projected tab and sends no adopt `spawn`. From the entry: "a reconciliation in that window cannot re-project a closed child tab and adopt a process that is gone".
5. The caller side's memory of closed runs lasts as long as the remote entry and goes away with it.

## Design decisions

- Withdraw the child on the far side in the existing settlement waiter `watchSettlement` in `src/remote/serve-delegation-launch.ts`, because that waiter is the one place that sends `child-closed`, so the inventory and the close frame change together (Requirement 1). The withdrawal happens before the `announced` check so an unannounced settled run is withdrawn too (Requirement 3).
- Add `RemoteProcesses.forgetChild(id)` in `src/remote/serve-processes.ts` that removes only the entry's `child` field, leaving the entry for `finish` (Requirement 2). Its body lives as a helper in `src/remote/serve-processes-reads.ts` beside `processStates`, since `serve-processes.ts` is at 197 of its 200 code lines.
- On the caller side, `RemoteChildTabs` keeps a `WeakMap<RemoteEntry, Set<string>>` of closed run ids, filled in `close` and read in `reconcile`. A `WeakMap` keyed by the entry drops the set when the entry goes away, matching how `projected` is held (Requirement 5).
- Only `reconcile` skips closed runs. A `child-created` frame for a closed run stays handled as today, because the held-frame replay tests pin that path and a far host never reannounces a settled run.
- The protocol version does not change: no frame shape changes, only which processes carry an optional field.

## Preserved behavior

1. A completed remote run delivers exactly one terminal event to its caller and exactly one `child-closed` frame. Regression: withdrawing the child sends a second close or suppresses the first. Pinned by "delivers one terminal event and one child close for a completed remote run" in `src/remote/serve-mcp.test.ts`.
2. A replayed `child-closed` that lands while the projected tab is being created still reaps the orphaned PTY and closes the tab once. Regression: the closed-run memory changes the create-then-close order and leaves a PTY registered. Pinned by "reaps the PTY a replayed close orphans while the projected tab is being created" in `src/remote/attach.test.ts`.
3. Reconciliation after a reconnect still adds missing live children, keeps matching ones, and closes absent ones without duplicates. Regression: the closed-run memory suppresses a live child. Pinned by "reconciles the projected child set after a reconnect without duplicates" in `src/remote/attach.test.ts`.
4. A live delegated child is named in the inventory with its run clone as its working directory. Regression: the child is withdrawn before it settles. Pinned by "describes the delegated child's run clone as its process cwd" in `src/remote/serve-mcp.test.ts`.

## Assumptions

1. `processStates` spreads the run fields for every entry with a `child`: `src/remote/serve-processes-reads.ts:13` "`...(child !== undefined && { runId: child.runId, title: child.title, caller: child.caller })`".
2. The entry is removed only on PTY exit: `src/remote/serve-processes.ts:246` "`this.entries.delete(id);`" inside `finish`.
3. `child-closed` is sent from the settlement waiter: `src/remote/serve-delegation-launch.ts:222` "`this.options.send({ type: 'child-closed', id: processId, runId: record.runId, status });`".
4. Settlement waiters run after the terminal status is latched: `src/harness/delegation/run-settlement.ts:79` "`for (const notify of waiters) notify();`".
5. Reconciliation feeds every listed run back into `created`: `src/remote/child-tabs.ts:35` "`this.created(entry, {`", and `close` deletes the run from the projection at `src/remote/child-tabs.ts:117` "`this.children(entry).delete(runId);`".
6. `serve-processes.ts` holds 197 code lines against the 200-line `max-lines` limit in `eslint.config.mjs:62`.

## Existing functionality

1. The read helpers module for the process table, `src/remote/serve-processes-reads.ts:11` "`export function processStates`", hosts the new withdrawal helper.
2. The per-entry projection map in `src/remote/child-tabs.ts:20` "`private readonly projected = new WeakMap<RemoteEntry, Map<string, ProjectedChild>>();`" is the precedent for the closed-run memory.

## Implementation steps

1. Far side. Add an exported helper in `src/remote/serve-processes-reads.ts` that deletes `child` from the named entry when it exists, and a one-line `forgetChild(id)` method on `RemoteProcesses` in `src/remote/serve-processes.ts` that calls it. In `watchSettlement` in `src/remote/serve-delegation-launch.ts`, call `this.options.processes.forgetChild(processId)` once the status is defined and before the `announced` check. After a completed run, `states()` lists `run-1` with its program and cwd but no `runId`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Caller side. In `src/remote/child-tabs.ts`, add the `closedRuns` `WeakMap<RemoteEntry, Set<string>>`, record the run id in `close`, and skip listed runs in `reconcile`'s add loop whose run id is in that set. Build: `$janissary/scripts/run.mjs check-diff`.
3. Tests and spec, as below. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

1. `src/remote/serve-mcp.test.ts`, under "delegation on the far host": "withdraws a settled run's child from the inventory before its process exits". Complete `run-1` through the `complete` action, then, before the child's `onExit` fires, assert the `run-1` entry is still in `f.processes.states()` and carries no `runId`, `title`, or `caller`. Covers Requirements 1 and 2.
2. `src/remote/serve-mcp.test.ts`: "withdraws a child cancelled by its tab close before its process exits". Kill `run-1` through `f.processes.kill` without firing `onExit`, and assert the entry carries no `runId`. Covers Requirement 1 for the cancel path.
3. `src/remote/attach.test.ts`, under "delegated child projection": "does not re-project a closed child an inventory still lists". Deliver `child-created`, then `child-closed`, then a `session-state-result` still listing `run-1`, and assert there is still one tab, `registerRemotePty` was called once, and no `spawn` frame for `child1` was sent after the close. Covers Requirement 4.

## Out of scope

- Re-projecting a run whose tab the user closed directly (`tabReleased`): the far side settles that run as cancelled, which now withdraws it at once.
- Any protocol version change or frame shape change.
- User and developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the new tests: in the far-side test, removing the `forgetChild` call makes the `runId` assertion fail; in the caller-side test, removing the `reconcile` skip makes the tab count reach two. A live check needs two hosts and a child whose PTY exits slowly after settlement, which a scratch instance cannot reproduce on demand, so the regression tests stand in for it.
