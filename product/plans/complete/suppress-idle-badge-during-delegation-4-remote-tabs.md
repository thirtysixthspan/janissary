# Apply delegation-aware idle tracking on the far host

**Complexity: 6/10** — 5 existing production files, ~74 added lines and 15 test scenarios (p=5.91)

## Goal

Apply the same idle decisions to remote harness tabs where their captures and delegation records live. Source: `product/plans/complete/suppress-idle-badge-during-delegation.md`. Depends on `suppress-idle-badge-during-delegation-1-run-state.md`, `suppress-idle-badge-during-delegation-2-busy-tracker.md`, and `suppress-idle-badge-during-delegation-3-local-tabs.md` for the local behavior and spec wording.

## Requirements

1. Under source Requirement 9 (“Thread the same predicate into the far-side detection builder so remote harness tabs behave identically”), far-side caller and child captures stop the dot at a ready commit and leave unread clear while that incarnation is outstanding. The same predicate covers concurrent or nested runs and queued or in-flight caller writes.
2. Parity includes the limits in source Requirements 4–7. A child waiting on a usage limit without a continuation can badge while its caller stays quiet. A caller-routed question keeps the caller quiet while queued and permits an eligible ready commit after delivery when no other work is outstanding. A stuck permission gate badges immediately, and opening the ordinary human question panel badges through the existing near-side question path.
3. Under source Requirements 8–10, a last events-off settlement or a dropped last write rechecks a hidden idle caller without another capture. A completed caller write restarts the ready debounce, preventing a flag before the harness reacts to the pasted prompt. A removed process or stale incarnation receives no wake-up.
4. Under source Requirements 9 and 11, the harness spec states that remote tabs follow the same rule on the host running them.

## Design decisions

- Read the owning `RemoteDelegation` lazily on each observation and recheck. The exact process id is the incarnation, and an unattached delegation or missing record yields false (Assumptions 1–2).
- On a delegation signal, take the currently registered detection for each named id and defer the recheck to a microtask. Re-resolve the id then and act only if the same detection still belongs to the table. This lets status and continuation updates finish before the read and defends against a process leaving the table or a new detection taking its slot before dispatch. Pass `delivered` only to the caller detection. Neither a closed table nor a process with no detector should act on the event.
- Send capture and recheck decisions through the same `busy-transition` reporter. The near side continues to own visibility, badge marking, escalation and the ordinary human question panel. A detached peer keeps the existing current-state snapshot on attach and does not replay intermediate transitions (Existing functionality 3–6).
- Read delivery readiness with `BusyTracker.current()` through the process's detection. The existing `remoteTerminal` poll calls `busyStates()`, whose attach snapshot updates `reported` for every tracker. Reading through `current()` keeps polling from resetting the dedupe during a delegation recheck (Assumptions 3–4).
- Compare delivery and permission behavior with the current local tracker. The near side owns whether a badge has been read. The existing protocol gives the far-side tracker its last report and attach baseline, while the local handler can also reconcile against the tab's current badge.

## Preserved behavior

1. A remote harness without runs still reports a debounced idle `busy-transition` with `unread: true`. Guard against far-side detection losing the ordinary badge. Keep `src/remote/serve-processes.test.ts` › “commits ready through the settle re-read when the harness goes quiet at its prompt” passing.

## Assumptions

1. `src/remote/serve-delegation.ts:92` defines `incarnationOf` as the process id for scoped far-side callers.
2. `src/remote/serve-delegation-launch.ts:157` sets `incarnation: processId` when attaching a child.
3. `src/remote/serve-processes-reads.ts:32` calls `entry.detection.snapshot()` for each entry when collecting busy states.
4. `src/harness/busy-status.ts:36` defines `current()` as a side-effect-free busy read.
5. `src/remote/serve-processes.ts:241` removes an exited process with `this.entries.delete(id)` before calling the delegation's exit handler.

## Existing functionality

1. `src/remote/serve-processes.ts:230` calls `buildHarnessDetection` per process.
2. `src/remote/serve-processes.ts:142` exposes `detectionFor`.
3. `src/remote/serve-processes-detect.ts:85` sends the `busy-transition` frame.
4. `src/remote/pty-session.ts:95` applies remote busy transitions through `applyBusyTransition`.
5. `src/remote/serve-mcp-executor.ts:29` uses `relay(name, questionArguments(args), signal, identity)` for ordinary questions.
6. `src/remote/serve-detach.ts:82` skips backlog replay of `busy-transition`.
7. `src/remote/serve-delegation-terminal.ts:14` centralizes the caller and child delivery gates in `remoteTerminal`.

## Implementation steps

1. In `src/remote/serve-processes-types.ts` and `src/remote/serve-delegation.ts`, add required `ProcessDelegation.isOutstanding(id)` and implement it on `RemoteDelegation` by forwarding to `RunService.isOutstanding(id)`. Keep this process-table read off the narrower `FarSideDelegation` endpoint contract. Production attaches the real `RemoteDelegation` in `src/remote/serve-provision.ts:112` via `attachDelegation`; the existing test attach sites also use that class. Run `$janissary/scripts/run.mjs check-diff`.
2. Update the sole `buildHarnessDetection` call in `src/remote/serve-processes.ts` and the builder in `src/remote/serve-processes-detect.ts` together. Pass a required read callback closing over the table's current delegation and `frame.id`. Extract the process table's harness-only detection construction to `buildProcessHarnessDetection` in new `src/remote/serve-processes-delegating.ts`. Have it take the spawn frame, input and send callbacks, optional resume handlers and outstanding reader, and return undefined for a plain PTY. Keep the assignment after the successful spawn in `spawnPty`; omit the detection property for a plain PTY as before. This gives the 195-code-line process table space for the subscription setup and disposal in the next step. In the detector feed the flag to `tracker.observe`, and expose `HarnessDetection.recheck(delivered)` for the event adapter using `tracker.recheck(delegating, delivered)`. Reuse one reporting function for both tracker results and send only a reported transition. Keep the existing `HarnessDetection.delivered()` callback for the auto-resume acknowledgment. Add `HarnessDetection.currentBusy()` using `BusyTracker.current()` with the existing coarse-busy fallback when there is no classifier, and change `remoteTerminal` in `src/remote/serve-delegation-terminal.ts` to read it via `detectionFor(id)`, with false when there is no detection. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/remote/serve-processes-delegating.ts`, subscribe to `delegation` / `outstanding-changed` using a process-id lookup callback. Return an idempotent disposer that unsubscribes and disables pending microtasks. In `src/remote/serve-processes.ts`, own one subscription starting with the first `attachDelegation` and dispose it before `this.delegation?.dispose()` in `killAll`. Keep dispatch and identity logic in the new module. Append the remote-host sentence to the paragraph introduced under Busy/ready status in `product/specs/harness.md`. Include the focused test changes below and run `$janissary/scripts/run.mjs check-diff`.

The compile scope under `src/remote/` is `serve-processes-types.ts`, `serve-delegation.ts`, `serve-processes.ts`, `serve-processes-detect.ts`, `serve-processes-delegating.ts`, and `serve-delegation-terminal.ts`. Use direct relative `.js` imports. The test edits land in `src/remote/serve-processes.test.ts` and the spec edit lands in `product/specs/harness.md`. In Step 2, update `src/remote/serve-mcp.test.ts` because its delegation fixtures stub terminal readiness through `busyStates()`. Move the stubs to the per-detection busy read so the existing question-routing and delivery tests keep controlling the same terminal states.

## UI design

1. The near-side tab strip stops the dot and raises the existing flag at the same points as a local harness. Its position, dwell, focus, keys and accessible name stay as they are.
2. The existing notification text and link follow the existing escalation timer once the badge is raised.

## Tests

1. Extend `src/remote/serve-processes.test.ts`. Adapt the existing `RemoteProcesses run-host leases` fixture to record sent frames and drive PTY captures with its real attached `RemoteDelegation`, keeping the mocked workspace and PTY boundaries. Let a running caller and its child reach a ready commit and assert `busy: false, unread: false` for each. Cancel the last events-off run through the harness executor and assert `busy: false, unread: true` for the idle caller without another capture. With events on, assert quiet while the terminal event remains queued or in flight, quiet during paste and after the first ready capture following successful delivery, and a badge only at an eligible debounced commit. Exercise a delivery-poll read between rechecks and confirm it does not cause a duplicate unread frame. Prefer fake timer advancement at the existing capture, delivery and submit intervals over wall-clock sleeps (requirements 1 and 3).
2. In the same file, adapt the harness detection fixture with a typed `ProcessDelegation` test double only where it helps isolate the subscriber from run provisioning. Cover a stuck gate while the read is true, a usage-limit wait without a continuation while its caller stays quiet, and a continuation recorded in the same stack as the signal. An unknown or removed process, replacement detection installed before the microtask, and a wake-up queued before `killAll` produce no unread frame. Dispose the process table when the fixture installs a subscription (requirements 2–3).
3. Use `src/remote/serve-mcp.test.ts` › “answers a caller-targeted question here and leaves an ordinary question on the relay” to check the two routes. For badges, use the real process fixture: a pending routed prompt suppresses before the write, then permits the next valid ready commit once submitted if it remains unanswered and no other work is outstanding. In that fixture, also fail the last terminal-event paste at the PTY boundary and check that the idle caller is rechecked without a debounce restart. Verify the ordinary human panel and its independent badge in the scratch check below (requirements 2–3).
4. Read the updated harness spec for remote host ownership (requirement 4).

## Out of scope

Remote protocol changes, near-side delegate mirrors, new UI or configuration, and ACP suppression changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Launch an MCP-enabled Claude `planner` harness in a scratch remote workspace and ask it to launch a delegated child with a task that takes a few minutes, with events on, and wait. Switch away before `planner` reaches its prompt. The dot stops with no flag, and the notification feed has no `Agent 'planner' is waiting` entry after thirty seconds. The child also stays unbadged while outstanding. Let the child complete. A flag before or during paste is a failure. The caller works on the prompt, then an eligible idle commit raises the flag and the notification follows thirty seconds later. Repeat with `events: false` and expect the flag at settlement without fresh caller output. While a remote run remains outstanding, have the hidden caller or child ask the human through the ordinary question panel and confirm that registration still raises the badge immediately. Repeat the wait and completion cases in a local harness and compare the visible timing.
