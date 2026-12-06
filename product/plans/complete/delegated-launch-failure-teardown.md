# Tear down the delegated child tab a failed launch actually created

**Complexity: 3/10** — ~8 added production lines in one file, 4 requirements, 3 test scenarios (p=4.00)

## Goal

A delegated child launch that throws after it has opened its tab must tear down exactly that tab. Today `RunLaunchOutcome.report` records the label of every event it sees, so the synthetic `provisioning-failed` report that `LocalLaunch.start` emits with `options.label ?? options.harness` replaces the suffixed label the `tab` event already reported. `abandon()` then cancels and closes whatever tab holds the unsuffixed name, which is precisely the pre-existing tab that forced the child to be suffixed, while the real child tab is left behind. The fix keeps the teardown label equal to the tab the launch reported, and never invents one.

## Requirements

1. A launch that throws after reporting its `tab` event tears that tab down: its workspace request is cancelled and the tab is closed.
2. A launch that throws before reporting any `tab` event tears nothing down, even when another tab already holds the unsuffixed name.
3. A synthetic `provisioning-failed` report never replaces the label learned from the real `tab` event.
4. A launch that throws still settles its run `failed` with the thrown error's message.

## Design decisions

- Learn the teardown label only in the `tab` case of `RunLaunchOutcome.report`. Every other event carries either the same label (`started`) or a consequence of it (`closed`, `exited`), and `provisioning-failed` may carry a synthetic one.
- Leave the synthetic failure event's `label` field unchanged. Settlement uses only its message, and no consumer reads that label once it can no longer drive teardown.
- Keep `abandon()` as `stopTab(this.label)`: with the label now undefined until a tab is reported, it is a no-op when the launch created nothing.

## Preserved behavior

1. A workspace provisioning failure settles the run failed with the original error and gives the placeholder the ordinary failure treatment. Existing test: `settles the run failed with the provisioning error`.
2. A person closing the child tab settles the run cancelled with `Child tab closed.`. Existing test: `settles cancelled with Child tab closed. when the child tab closes during provisioning`.
3. A child harness exit settles the run failed with `Child harness exited.`, and a later close changes nothing. Existing test: `settles failed on an unexpected child exit, and a later close changes nothing`.
4. Cancelling a run before its PTY starts cancels the pending clone and leaves no child tab. Existing test: `cancels a pending clone and spawns nothing when cancelled before the PTY starts`.

## Assumptions

1. `spawnTab` inserts the tab and reports it through `activate` before any deferred PTY work: `src/harness/tab-spawn.ts:89` `this.managers.tab.insertTabInGroup(tab);` and `src/harness/tab-spawn.ts:92` `this.activate(label, options.background);`.
2. For a workspace launch the PTY spawn runs inside `wireProvisioning`'s guarded callback, so its throw is routed to `failSpawn` rather than to `LocalLaunch.start`'s catch: `src/workspace/provision-wire.ts:25` `try { await ready; if (tabExists(label)) onReady(); } catch (error) {`.
3. Teardown is keyed by label: `src/harness/delegation/local-launch.ts:131` `this.managers.workspace.cancel(label);` and `src/harness/delegation/local-launch.ts:148` `const index = this.managers.tab.findIndex(label);`.

## Existing functionality

1. `RunLaunchOutcome` already installs the run's cancellation handle on the `tab` event (`src/harness/delegation/local-launch.ts:102` `this.record.stopChild = () => { this.stopTab(label); };`) and clears it at settlement (`src/harness/delegation/local-launch.ts:142` `this.record.stopChild = undefined;`). The teardown after a throw reuses the same `stopTab` path, so no new cleanup mechanism is needed.

## Implementation steps

1. In `src/harness/delegation/local-launch.ts`, remove the unconditional `this.label = event.label;` from `RunLaunchOutcome.report`.
2. In the same file, set `this.label = label` at the start of `RunLaunchOutcome.tab(label)`, so the field can only ever name a tab this launch reported. Leave `abandon()` as `stopTab(this.label)`.
3. Run `$janissary/scripts/run.mjs check-diff` after the change.

## Tests

Extend the `HarnessManager delegated launch` suite in `src/harness/manager.test.ts`:

1. With a pre-existing tab holding the base name and the PTY spawn throwing after the child tab is created, the child tab is closed and the pre-existing tab survives. A workspace stub with no pending `ready` makes the spawn throw synchronously inside the launch's own try block, which is the path that reaches `abandon()`.
2. With a pre-existing tab holding the base name and the workspace request throwing before any tab is created, the pre-existing tab survives and its workspace is not cancelled.
3. With a pre-existing tab holding the base name and the PTY spawn throwing after the deferred workspace becomes ready, the run settles failed, the child tab closes, and the pre-existing tab survives.

## Out of scope

- Retiring the child identity when its tab closes; that is a separate backlog entry.
- Settling a refused launch instead of leaving it provisioning; that is a separate backlog entry.

## Verification

- `npm --silent run check:diff -- --quiet` passes.
- The two new tests that pin the teardown label fail on the unfixed code and pass after the change.
- `product/specs/harness.md` §Delegated child launch states the teardown behavior.
