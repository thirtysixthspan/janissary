# Harness delegation 5: open delegated children in the background and report their launch outcome

**Complexity: 5/10** — ~110 added lines across 3 existing harness files, 6 requirements, 11 scenarios (p=5.52).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-2-admission-retries.md`, `harness-delegation-3-cancellation-lifecycle.md`, `harness-delegation-4-deadline-result-wait.md`.

## Goal

A delegated launch reuses the ordinary harness launch path, but it must not behave like a foreground launch: the child opens in the caller's group while the caller keeps its active tab and keyboard focus, the caller gets an outcome object carrying the exact tab and PTY identities, and a child that is closed or exits before completion settles the run instead of leaving it hanging. This subplan wires the local launch through `HarnessManager`, `HarnessTabSpawn`, `SpawnTabOptions`, and the workspace manager, and pins the ordinary launch behavior that must not change.

## Requirements

1. Every child receives a fresh networked workspace and launches with E2E browser, MCP, memory, Auto-approve, and Auto-resume enabled. (Source requirement 10.)
2. The background launch outcome carries the exact tab and PTY identities, provisioning errors, and a cancellation handle. (Source implementation step 2.)
3. A provisioning failure or a child exit before explicit completion settles the run `failed` with the original reason. (Source requirement 15; settlement is in subplan `harness-delegation-1-run-record-settlement.md`.)
4. A person explicitly closing the child tab before settlement yields `cancelled` with `Child tab closed.`, during provisioning or after startup. An unexpected child process exit yields `failed`. A settled run keeps its original outcome. (Source requirement 41.)
5. The child opens in the caller's tab group without changing the active tab or keyboard focus. A human reaches it through the existing tab strip or switching shortcuts, which focus its terminal when it is ready. (Source UI design 1.)
6. A delegated launch shows the ordinary provisioning placeholder while its clone is pending, with no PTY started before the clone is ready.

## Design decisions

- **Extend the existing launch path instead of a parallel one.** `HarnessManager.open` stays the single place that resolves a launch name, a group, a workspace directory, colors, and the spawn options. A delegated launch passes a background flag and an outcome sink through `SpawnTabOptions`; it does not call `spawnTab` from a second module with a copied option list.

- **Background is a spawn option, not a second spawn function.** `HarnessTabSpawn.spawnTab` already inserts the tab, sets its cwd, marks it busy, and focuses it. In background mode the insert, cwd, and busy steps stay, and only the focus call is skipped. The provisioning placeholder path and the `wireProvisioning` continuation are shared unchanged.

- **The outcome is a small object owned by the run.** It reports the tab label, the eventual PTY id, a provisioning error, and the cancellation handle that closes the tab or cancels the clone. It is resolved exactly once, and the run service maps it onto the record.

- **Child close and child exit are distinguished at the tab boundary.** An explicit close request settles `cancelled` with `Child tab closed.`; a PTY exit without a close request settles `failed`. A record that is already terminal ignores both. This reuses the existing tab close walk rather than adding a second listener on the PTY.

- **Fresh workspace, full flags.** The delegated launch requests a workspace exactly as a `-w` launch does, and passes `browser: true`, MCP enabled, memory enabled, auto-approve, and auto-resume. The flags are explicit in the launch object so a future default change cannot silently reduce a delegated child's environment.

- **Keep the two touched owners under the file-size limit.** `src/harness/manager.ts` is 179 lines and `src/harness/tab-spawn.ts` is 178, so the delegated launch branch lives in `src/harness/delegation/local-launch.ts` and each owner gets only a small call and the option threading. If a change would push either file past the limit, extract a cohesive piece first rather than compacting the file.

## Preserved behavior

1. The New harness dialog submits its ordinary launch command. It must never submit the delegation action. Keep `Create submits the composed command and closes the dialog` in `web/src/harness/HarnessLaunchDialog.test.tsx` passing. (Source preserved behavior 1.)
2. Ordinary workspaced launches show a provisioning placeholder. They must never start a PTY while the clone is pending. Keep `creates the tab immediately as a provisioning placeholder with no PTY while the clone is pending` in `src/harness/manager.test.ts` passing. (Source preserved behavior 3.)
3. Closing a provisioning tab cancels its clone immediately. It must never leave the clone running or spawn a PTY after removal. Keep `cancels an in-flight clone immediately when closing a still-provisioning tab` in `src/tab/cleanup.test.ts` and `does not spawn a PTY once the tab has been removed before the clone resolves` in `src/harness/manager.test.ts` passing. (Source preserved behavior 10.)
4. Closing a running harness releases its runtime before a PTY exit arrives. A late exit must never dispose the runtime twice. Keep `disposes nothing twice when the closed tab's PTY exits afterwards` in `src/harness/manager.test.ts` passing. Workspace release must remain deferred. Keep `removes the workspace clone in the background only when the tab has one` in `src/tab/cleanup.test.ts` passing. (Source preserved behavior 11.)

## Assumptions

1. `HARNESS_COMMANDS` at `src/harness/index.ts:6` is the only harness name table a delegated launch needs to validate against. (Source assumption 1.)

## Existing functionality

1. `src/harness/manager.ts:72` defines `HarnessManager.run`, which parses a harness launch, validates an explicit model, resolves the remote address, and calls `open`. Its launch path calls `spawnTab` and attaches a launch prompt through `oneShotRunEntry` at `src/harness/manager.ts:165`. Extend this path rather than duplicating it. (Source existing functionality 1.)
2. `src/harness/tab-spawn.ts:66` defines `spawnTab`, which opens the tab during provisioning and starts the PTY after workspace readiness. `src/harness/one-shot-run.ts:6` defines `oneShotRunEntry`, the existing first-prompt mechanism. (Source existing functionality 2.)
3. `product/specs/workspaced-agent.md:219` describes the workspace lifecycle, including cancellation during provisioning and release when the last owning tab closes. Follow it for the delegated child's fresh clone.
4. `src/tab/cleanup.ts:14` `closeTabResources` is the existing per-tab release walk. Reuse it for the child close path.

## Implementation steps

1. Extend `src/harness/spawn-options.ts` with a background-launch option and an outcome type. The outcome reports the tab label, the PTY id once known, a provisioning error, and a cancellation handle. Keep every existing field and its comment unchanged.

2. Thread the option through `HarnessManager.open`: when it is set, resolve the launch name and group as usual, request the workspace as usual, and call `spawnTab`. This subplan keeps the existing model, effort, and memory fields; later subplans extend how they are chosen.

3. In `HarnessTabSpawn.spawnTab`, skip only the `setActiveTab` call in background mode. Keep the tab insert, cwd, busy mark, placeholder broadcast, and `wireProvisioning` continuation identical. Resolve the outcome from `finishSpawn` with the PTY id, or from `failHarnessSpawn` with the provisioning error.

4. Add the close and exit hooks: an explicit child tab close resolves the outcome as a close, and a PTY exit without one resolves it as an exit. Route both into the run service's settlement. Discard a late readiness after settlement and release its workspace.

5. Extend `src/harness/manager.test.ts` and `src/harness/tab-spawn.test.ts` with the cases below, and add the client focus case to `web/src/harness/HarnessTabLayer.test.tsx`.

6. Update `product/specs/harness.md` beside the delegated run sections with the child launch behavior: a background tab in the caller's group that keeps the caller's active tab and focus, the full delegated environment, the provisioning placeholder, and the mapping from a provisioning failure, a close, or an exit to the run's outcome. The build workflow requires every feature to be reflected in the functional specs, and no earlier subplan covers this behavior.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## UI design

1. **Background child tab.** It appears in the caller's group as an ordinary `HarnessTab` with `HarnessTabMeta` styling. The active tab and keyboard focus do not move. The tab strip and switching shortcuts reach it like any other tab, and a switch focuses its terminal once ready. Its provisioning and failure treatments are the standard harness ones.
2. **No new control.** The delegation surface is MCP-only; this subplan adds no button, dialog, or key binding, and the New harness dialog stays an ordinary launch surface.

## Tests

`src/harness/manager.test.ts` and `src/harness/tab-spawn.test.ts`:

- A delegated launch creates a fresh workspace clone, starts the tab in the caller's group, and leaves the active tab unchanged.
- The spawned child carries browser, MCP, memory, auto-approve, and auto-resume enabled.
- A provisioning failure resolves the outcome with its error and settles the run failed.
- Cancelling before the PTY starts cancels the clone and spawns nothing.
- An explicit child tab close settles cancelled with `Child tab closed.` during provisioning and after startup.
- An unexpected child exit settles failed, and a close after settlement changes nothing.
- Every preserved-behavior test above still passes unchanged.

`web/src/harness/HarnessTabLayer.test.tsx`:

- A background child leaves the current tab and keyboard focus where they were, then receives terminal focus on a normal tab switch.

## Out of scope

- Memory ID minting and MCP environment composition (subplan `harness-delegation-6-launch-environment.md`).
- Model, effort, and OpenCode variant selection (subplan `harness-delegation-7-model-selection.md`).
- Typing the first prompt into the child (subplan `harness-delegation-15-delivery.md`).
- The remote launch and projection (subplans `harness-delegation-20-remote-run-host.md` and `harness-delegation-22-remote-child-projection.md`).
- The MCP tool that requests the launch (subplan `harness-delegation-8-harness-tool.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then launch a delegated child from a scratch instance and confirm by observation that the caller tab stays active and focused while the child tab appears in its group, that the child shows the provisioning placeholder until its clone is ready, and that closing the child during provisioning removes the clone and the tab without starting a PTY.
