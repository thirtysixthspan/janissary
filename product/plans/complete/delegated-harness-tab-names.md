# Match local and remote delegated harness tab names

**Complexity: 3/10** — About 13 added lines across two existing production files and six test scenarios (p=4.35).

## Goal

Make a delegated child easy to find by giving its tab a label that matches the run ID returned to the caller. The backlog entry asks for the same naming scheme on both hosts.

## Requirements

1. Use the harness name, one space, and the final 12 hexadecimal characters of the launch receipt's run ID for a new local delegated tab. The entry specifies “<harness name> <last 12 digits of runId>”.
2. Use the same label for a new remote delegated tab, including when the tab first appears after attach. The entry specifies “the same naminging scheme when launched locally or remote”.
3. Keep both tabs usable if the generated label is already taken. Apply the existing numeric suffix rule to the generated label.

## Design decisions

- Share the label formatter between local harness launch and remote delegation. Use the run ID suffix directly, based on assumption 1.
- Treat the generated name as a default in the local launch name check. Continue to use the remote child's advertised title for projection and inventory replay.

## Preserved behavior

1. A child opens in the caller's group without taking focus. `creates a fresh workspace clone in the caller group and leaves the active tab alone` guards against the local child moving to another group or taking focus.
2. An explicit local override still refuses a collision. `settles the run failed with the refusal when the explicit label is taken, and opens no tab` guards against silently renaming an explicit label.
3. A remote child uses its full run ID as its process ID. `launches a child here in a fresh run clone with this host's memory id` guards against changing the process ID or clone key to the shortened display label.
4. Remote attach keeps one projected tab for each live run. `reconciles the projected child set after a reconnect without duplicates` guards against duplicating tabs or changing an existing tab on inventory replay.

## Assumptions

1. `src/harness/delegation/run-service.ts:83` sets `this.newRunId` to `randomUUID` in production. The last 12 characters are the UUID's final hexadecimal segment.
2. `src/harness/delegation/local-launch.ts:94` provides the receipt run ID as the launch context's `runId`. Explicit local labels are used by existing launch tests, so preserve their refusal path.

## Existing functionality

1. `src/harness/manager.ts:163` calls `resolveLocalLaunchName` to check tabs, session names, and workspaces. A default label can take the first available suffix.
2. `src/remote/child-tabs.ts:86` calls `uniqueLabel` with the advertised title. The same path handles creation frames and inventory entries.
3. `src/remote/serve-delegation-launch.ts:135` publishes `child.title` in the attach inventory.

## Implementation steps

1. Add `delegatedHarnessLabel` in `src/harness/delegation/child-label.ts`. Use it for the local default in `HarnessManager.open` and the far-host label and title in `RemoteRunLaunch.spawnChild`. Keep the full run ID for remote process routing, including OpenCode session discovery. For example, a Claude child with run ID `3f104f01-327c-4a5b-82dd-0123456789ab` appears as `claude 0123456789ab`. Run `$janissary/scripts/run.mjs check-diff`.
2. Update the affected tests and the delegated child launch section of `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing tab strip shows the harness name and run suffix as its ordinary tab label. The label is visible during local provisioning and on remote attachment. Use the existing tab-strip layout, focus behavior, accessibility, and overflow handling.

## Tests

- In `src/harness/manager.test.ts`, use a UUID with letters in its last segment. Verify the expected label during provisioning and after PTY startup. Stage an occupied default name and check that the new tab takes `-2` while the existing tab keeps its label.
- In `src/harness/tab-spawn.test.ts`, update the reported child label expectation and check that MCP receives the same label as the tab.
- In `src/remote/serve-mcp.test.ts`, launch with a UUID and check the matching label in the creation frame, attach inventory, and harness environment. Verify that the remote process and workspace retain the full ID.
- In `src/remote/attach.test.ts`, verify the advertised label on inventory reconciliation and the numeric suffix when a projected label is already taken.

## Out of scope

Manual harness names, remote protocol schema, run IDs, and the other PR backlog entries.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary session, launch a Claude fixture through the `harness` MCP tool. Confirm the child first appears in the background, then select it to see the full label under the default tab length settings. Compare the label with the final 12 characters of the receipt run ID. A bare `claude` label or a label containing the full UUID fails the check. Verify remote creation and attach through the server tests.
