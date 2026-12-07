# Settle a projected remote child as cancelled when its tab closes

**Complexity: 4/10** — ~11 added lines across 4 files, 5 requirements, 3 test scenarios (p=4.627).

## Goal

A delegated child running on a remote host is projected as a harness tab on the caller's side. When a person closes that projected tab, the ordinary near-side close walk kills the child's remote PTY, so the far host sees a process exit and settles the run `failed` with `Child harness exited.`. A local child closed by a person settles `cancelled` with `Child tab closed.` instead. This plan makes the far host treat the near side's deliberate kill as the close it is, so a person's close settles the run cancelled and only a harness that exits on its own is recorded as a failure.

## Requirements

1. When a person closes a projected child tab, the run on the far host settles `cancelled` with the reason `Child tab closed.`.
2. The PTY exit that the close causes records no second outcome: the run keeps the cancelled status and reason and gains no answer.
3. A delegated child that exits without the near side closing its tab still settles `failed` with the reason `Child harness exited.`.
4. A close that arrives after the run already settled, whatever its terminal status, leaves the status, reason, and answer unchanged.
5. The close still releases the run's leased workspace once the child stops, and the run record stays readable on the far host afterwards.

## Design decisions

- Treat the existing `kill` frame as the near side's close intent instead of adding a new frame. The near side already sends it from the projected child terminal before the process ends, and it is the only way an unsettled run's child is ended from that side: every kill the far host itself issues for a run happens after that run settled (see Assumption 3). A separate `child-close` frame would duplicate a signal the wire already carries, and extending the child frame family would also mean a protocol version bump for a fact both ends can already express.
- Settle at the kill rather than at the later PTY exit. The kill is what the far host receives first and what causes the exit, so settling there removes the race between an exit event and a separate intent frame; it also mirrors the local `closed` outcome, which settles when the tab closes rather than when its PTY is reaped.
- Reuse `Child tab closed.` (`CHILD_TAB_CLOSED_REASON`) and the `clarificationTarget` lookup `processFinished` already uses. The close and the exit then resolve the same run by the same never-reused child incarnation, and `settleRun`'s latch keeps the first outcome final.
- Keep `processFinished`'s failed settlement unchanged. It is still the only report for an exit the near side did not cause, so requirement 3 is preserved by construction rather than by a new branch.

## Preserved behavior

1. A terminal child frame still closes the projected tab exactly once and releases its PTY once. Representative test: `closes the tab and releases it once on the terminal frame` in `src/remote/attach.test.ts`. Regression it guards: a second close or a lost release when the far side reports a terminal status.
2. Closing a projected child tab directly still detaches its terminal stream. Representative test: `detaches a projected child when its tab is closed directly` in `src/remote/attach.test.ts`. Regression it guards: output after the close reaching the closed tab.
3. A completed remote run still answers with its result and run link, and its record stays readable after the child tab closes. Representative tests: `answers status and result from the far-side record` and `keeps the run resource readable after the child tab closes` in `src/remote/serve-mcp.test.ts`. Regression it guards: a close path that discards or rewrites a settled record.
4. A leased run clone is still released exactly once when its child stops. Representative test: `releases a ready lease exactly once after its child stops` in `src/remote/serve-processes.test.ts`. Regression it guards: a double release or a retained lease after the close.
5. Reconnect-window expiry still cancels the run and releases its clone. Representative test: `cancels the outstanding run and releases its workspace when the window expires` in `src/remote/serve-mcp.test.ts`. Regression it guards: the new close handling settling a run the window path should own.

## Assumptions

1. `src/remote/serve.ts:129` `case 'kill': { this.provisioned?.processes.kill(frame.id); return; }` is the only path a near-side kill takes into the far host's process table.
2. `src/remote/pty-session.ts:136` `kill: () => channel.send({ type: 'kill', id }),` is what a projected child's terminal sends when its tab closes, reached from `src/pseudoterminal-manager.ts:207` `entry.session.kill();` inside `closeTab`.
3. `src/remote/serve-processes.ts:117` `this.entries.get(id)?.kill();` is also reached by the run host's own handle, `src/remote/serve-delegation-launch.ts:108` `record.stopChild = () => { this.options.processes.kill(processId); };`, but only after `RunLifecycle` has settled the run (`src/harness/delegation/run-lifecycle.ts:129` `private settleCancelled(record: RunRecord, reason: string): RunStatus {`).
4. `src/remote/serve-delegation-launch.ts:57` `const childRun = this.service.clarificationTarget(caller);` resolves the run whose child incarnation is the process id, and `src/harness/delegation/run-service.ts:199` `clarificationTarget(asker: RunCaller): RunRecord | undefined {` forwards to the registry's child lookup.
5. `src/harness/delegation/run-settlement.ts:52` `if (record.terminalStatus !== undefined) return false;` makes the first terminal outcome final.
6. `src/harness/delegation/local-launch.ts:16` `export const CHILD_TAB_CLOSED_REASON = 'Child tab closed.';` and `:17` `export const CHILD_EXITED_REASON = 'Child harness exited.';` are the existing reason strings.

## Existing functionality

1. `settleRun` (`src/harness/delegation/run-settlement.ts:51`) is the single terminal settlement entry point for every producer; the close reuses it rather than mutating the record.
2. `RunService.clarificationTarget` (`src/harness/delegation/run-service.ts:199`) already maps a child incarnation to its run, the same lookup the exit path uses.
3. `ProcessDelegation` (`src/remote/serve-processes-types.ts:54`) already carries the run host's edges into the process table (`processFinished`, `linkChanged`, `dispose`); the close adds one more method there instead of a second channel.
4. `CHILD_TAB_CLOSED_REASON` and `CHILD_EXITED_REASON` (`src/harness/delegation/local-launch.ts:16`) are the local launch's own reasons, already imported by the remote launch for the exit case.

## Implementation steps

1. Production change, in this order so the types stay consistent: in `src/remote/serve-delegation-launch.ts`, extract the child lookup `processFinished` uses into a private helper and add `processClosed(id)`, which settles a live child run `cancelled` with `CHILD_TAB_CLOSED_REASON` and returns without touching a settled one; keep `processFinished` settling `CHILD_EXITED_REASON` as it does. In `src/remote/serve-delegation.ts`, forward `processClosed(id)` beside `processFinished`. In `src/remote/serve-processes-types.ts`, add `processClosed: (id: string) => void;` to `ProcessDelegation`. In `src/remote/serve-processes.ts`, call `this.delegation?.processClosed(id);` at the top of `kill` so the far host hears the deliberate end before the PTY is killed. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-mcp.test.ts`, add the three scenarios under the `delegation on the far host` describe: a near-side close reports cancelled and survives the later exit, an exit without a close reports failed, and a close after completion changes nothing. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/remote-server.md`, extend the projected-child paragraph in `#### Delegated runs on the far side` to state that closing a projected child tab reports the deliberate end, so the run settles cancelled with `Child tab closed.` while a child that exits on its own settles failed, and the first outcome stays.

## Tests

`src/remote/serve-mcp.test.ts`:

- New `settles a projected child cancelled when the near side closes its tab`: covers Requirements 1, 2, and 5. After `launched(f)`, call `f.processes.kill('run-1')`, then read the run status and expect `cancelled` with reason `Child tab closed.`; expect one `child-closed` frame with status `cancelled`; then fire the child PTY's `onExit` and expect the status and reason unchanged and the clone released once.
- New `settles a projected child failed when its harness exits on its own`: covers Requirement 3. Fire the child PTY's `onExit` without a kill and expect `failed` with reason `Child harness exited.`.
- New `leaves a completed run unchanged when its tab closes afterwards`: covers Requirement 4. Complete the run through the child identity, then kill and fire the exit, and expect `completed` with its answer and run link intact.
- Preserved: `answers status and result from the far-side record`, `keeps the run resource readable after the child tab closes`, `cancels the outstanding run and releases its workspace when the window expires`, `closes the tab and releases it once on the terminal frame` in `src/remote/attach.test.ts`, `detaches a projected child when its tab is closed directly` in `src/remote/attach.test.ts`, and `releases a ready lease exactly once after its child stops` in `src/remote/serve-processes.test.ts`.

## Out of scope

- A new wire frame or a protocol version bump. The existing `kill` frame already carries the near side's intent, so the child frame family and `REMOTE_PROTOCOL_VERSION` stay as they are.
- Changes to the near-side projection and release path in `src/remote/child-tabs.ts`; it already detaches the terminal stream and drops the run entry.
- Any change to how a caller session's end or the reconnect window settles runs beyond the kill that already reaches them.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the affected remote suites pass. Manually, run `npx vitest run src/remote/serve-mcp.test.ts -t "settles a projected child cancelled"` first against the unfixed code and confirm it fails with status `failed` and reason `Child harness exited.`, then against the fixed code and confirm it passes with `cancelled` and `Child tab closed.`; the visible failure without the fix is the mismatched status, and the expected result with it is the cancelled record plus one released lease.
