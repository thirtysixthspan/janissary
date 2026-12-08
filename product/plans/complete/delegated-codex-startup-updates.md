# Skip Codex startup update checks for delegated children

**Complexity: 2/10** — About 10 added lines across three production files and four test scenarios (p=4.28).

## Goal

Keep a Codex child launched by the `harness` MCP tool from stopping at a version update prompt. The backlog asks to skip an offered update and prefers preventing the startup check through configuration.

## Requirements

1. Disable the startup update check for a local or remote MCP-delegated Codex child, including when Codex already knows about a newer version. The backlog asks to “prevent the update request via command line or configuration.”
2. Scope the override to the delegated session. The backlog specifies “when codex launches via mcp.”
3. Keep the Codex startup behavior for interactive launches and the launch arguments for delegated Claude and OpenCode sessions. The backlog names only Codex launched via MCP.

## Design decisions

- Use Codex's `check_for_update_on_startup` launch override on both hosts, based on assumption 1. This skips the check and the cached update prompt without a terminal interaction or persistent configuration edit.
- Build the override in the shared harness command builder. Pass the MCP and delegation decisions as named options so a manually launched harness with MCP enabled follows its usual update setting.

## Preserved behavior

1. The background child still reports its tab and PTY without taking focus. `reports the tab and PTY without focusing it, keeping every delegated flag on` guards that lifecycle and the existing launch flags.
2. Codex still receives MCP, model, and effort arguments. `appends the fragment for %s when requested` and the Codex model and effort assertions in `src/harness/index.test.ts` guard the existing command composition.
3. A delegated Codex child that needs authentication still closes with the sign-in reason. `fails and closes a local Codex child at the sign-in menu before sending any prompts` guards that failure path.

## Assumptions

1. Codex's `get_upgrade_version_for_popup` checks `check_for_update_on_startup` before reading the version cache. The isolated Codex 0.172.0 baseline showed the cached update and reached sign-in with the override. [Codex startup update logic](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/tui/src/updates.rs)
2. `src/harness/spawn-options.ts:61` defines `background` for the local delegated launch, and `src/remote/serve-delegation-launch.ts:120` builds the command for a far-host child.

## Existing functionality

1. `src/harness/index.ts:46` defines `buildHarnessCommand`, which both delegated launch paths use.
2. `src/harness/mcp-args.ts:22` builds existing Codex `-c` arguments. The updater setting can be supplied independently of them.

## Implementation steps

1. In `src/harness/index.ts`, accept named `mcp` and `delegated` command options and pass `check_for_update_on_startup=false` only for delegated Codex. Update `HarnessTabSpawn.finishSpawn` and `RemoteRunLaunch.spawnChild` to pass the launch context, and update the existing MCP command tests for the options object. Run `$janissary/scripts/run.mjs check-diff`.
2. Add local and remote spawn regression assertions and update the delegated child launch section of `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The delegated Codex child proceeds through normal startup without an update prompt. Its usual provisioning, ready, and sign-in failure states still apply.

## Tests

- In `src/harness/tab-spawn.test.ts`, compare the Codex command for an MCP-delegated child and an interactive launch with MCP enabled. Check that the former has the update override and retains the requested model, effort, and MCP arguments.
- In `src/remote/serve-mcp.test.ts`, check that the far-side Codex spawn gets the override and a Claude child does not.

## Out of scope

Installing upgrades, changing the user's Codex configuration, and changing interactive Codex startup behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Seed a scratch Codex home with a cached newer version and verify that Codex shows the update prompt in a control run. Launch real Codex as an MCP-delegated child under a scratch Janissary app with the same cache. It should proceed to the existing sign-in failure with an empty credential store, and the saved configuration and cached version should compare equal before and after.
