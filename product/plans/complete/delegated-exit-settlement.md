# fix(harness): settle an exited delegated child failed, not cancelled

**Complexity: 3/10** — 3 added lines, 1 file, 3 requirements, 4 test scenarios (p=3.75)

## Goal

A delegated child's harness process exiting on its own must settle its run `failed` with the reason `Child harness exited.`. Today the exit closes the child tab first, and that close latches the run `cancelled` with `Child tab closed.` before the exit listener runs, so a crashed or finished child looks like a deliberate user cancellation. Make the exit edge win while a person closing the tab still settles the run `cancelled`.

## Requirements

1. When the child harness's PTY exits and that exit closes the child tab, the run settles `failed` with reason `Child harness exited.`. This is the spec's `a harness process that exits on its own settles it failed` in `product/specs/harness.md` §Delegated child launch.
2. When a person closes the child tab before the run settles, the run still settles `cancelled` with reason `Child tab closed.`, whether the child was provisioning or already running.
3. The first terminal outcome stays: a close or exit after settlement changes neither status nor reason.

## Design decisions

- Defer the `closed` report from `HarnessManager.closeTab` by one microtask. The PTY exit event is emitted synchronously, and the run's own exit listener runs later in that same emit, so deferring past the whole emit lets the exit settle `failed` first; the deferred close report then hits the existing latch and changes nothing. This is chosen over reordering listeners because it does not depend on subscription order at all.
- Keep the deferred report bound to the captured `background` launch object rather than looking the label up again, so a label reused by a later launch before the microtask cannot receive the old close report.
- Accept that a person-close settlement is observable one microtask later. No production reader reads the run status synchronously off the tab close; the tests drain a microtask before asserting.
- Leave the run's own `pty exit` subscription in place: it is still what settles an exit that does not close the tab, such as a remote tab kept open after its session terminated.

## Preserved behavior

1. A child tab closed while provisioning still settles `cancelled` with `Child tab closed.`; pinned by `settles cancelled with Child tab closed. when the child tab closes during provisioning` in `src/harness/manager.test.ts`.
2. A child tab closed after startup still settles `cancelled` with `Child tab closed.`; pinned by `settles cancelled with Child tab closed. when the child tab closes after startup`.
3. A provisioning failure still settles `failed` with the provisioning error; pinned by `settles the run failed with the provisioning error`.
4. A close after settlement is a no-op; pinned by `settles failed on an unexpected child exit, and a later close changes nothing`.
5. A cancelled run still cancels a pending clone and spawns nothing; pinned by `cancels a pending clone and spawns nothing when cancelled before the PTY starts`.

## Assumptions

1. `src/harness/manager.ts:46` `closeTab(label: string)` is the only place the harness reports `closed` to a background launch, and it runs inside the tab-close walk from `src/tab/cleanup.ts:55` `managers[name].closeTab(label)`.
2. `src/controller/events.ts:50` wires the controller's `pty` `exit` listener before any run starts, and `src/controller/events.ts:58` closes the harness tab synchronously; the run's own listener is subscribed later at `src/harness/delegation/local-launch.ts:112`.
3. `src/harness/delegation/run-settlement.ts:36` `settleRun` latches the first terminal outcome, so a later report is a no-op.
4. `src/harness/spawn-options.ts:64` defines `HarnessLaunchOutcome` with both `closed` and `exited`, and `RunLaunchOutcome.report` maps `closed` to `cancelled` and `exited` to `failed`.

## Existing functionality

1. `src/harness/manager.ts:46` `closeTab` already looks up the background launch, deletes it, and reports `closed`; only the timing of the report changes.
2. `src/harness/delegation/local-launch.ts:112` already subscribes `RunLaunchOutcome` to the `pty` `exit` event for the child PTY and settles `failed` with `CHILD_EXITED_REASON`.
3. `src/harness/delegation/run-settlement.ts:36` already latches the first terminal settlement, so no new latch is needed.

## Implementation steps

1. In `src/harness/manager.ts`'s `closeTab`, replace the synchronous `background.report({ type: 'closed', label })` with `queueMicrotask(() => { background.report({ type: 'closed', label }); })` and add a short why-comment: a PTY exit closes its tab from the same bus emit, and the run's exit listener must settle `failed` before this consequence can latch `cancelled`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/manager.test.ts`, make the delegated fixture faithful to the real close path: have `managers.tab.closeTab` call `managers.harness.closeTab(tab.label)` before removing the tab (as `closeTabResources` does), guard a negative index (as `closeTabOp` does), and use a real label lookup for `findIndex`. Update the two close tests and any other settlement assertions to drain a microtask (`await vi.advanceTimersByTimeAsync(0)`) before asserting. Add the regression test described under Tests. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/manager.test.ts`, in `describe('HarnessManager delegated launch')`:

- Regression: `settles failed, not cancelled, when the exit closes the tab through the controller path` — start the delegated run, register a stand-in for the controller's `pty` `exit` listener before the workspace resolves (so it precedes the run's listener, as the real controller does), resolve the workspace so the child is running, emit `pty exit` for `pty-1`, drain a microtask, and assert the run is `failed` with `Child harness exited.`. The stand-in calls `managers.tab.closeTab(managers.tab.findIndex('claude'))`, the same call the controller makes; the fixture's close then invokes the real `HarnessManager.closeTab`. Without the fix this test observes `cancelled` with `Child tab closed.`.
- Boundary: the existing close-during-provisioning and close-after-startup tests, still asserting `cancelled` with `Child tab closed.` after a microtask drain.
- Boundary: the existing unexpected-exit test, still asserting `failed` and a no-op later close.
- Error path: the existing provisioning-failure test, still asserting `failed` with the provisioning error.

## Out of scope

- Changing the controller's PTY exit handling or the order of its bus subscriptions.
- Remote harness termination, which already keeps its tab open and does not report `closed`.
- Any user-interface change to the run status projection.

## Verification

Run `$janissary/scripts/run.mjs check-diff` from the project directory: lint, typecheck, and the related server tests must pass. Then run the focused suite with `npx vitest run src/harness/manager.test.ts --project server` and confirm the regression test fails if the `queueMicrotask` is reverted (temporarily revert it to check, then restore). Live verification is not reachable from this checkout: `RunService`/`LocalLaunch` are wired only from tests, with no command or MCP tool that launches a delegated run, so the unit test that drives the real controller call order is the closest observable check.
