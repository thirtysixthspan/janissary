# Make the shared memory store ID available to Codex shell commands

**Complexity: 1/10** — One configuration line covers two requirements and three verification scenarios (p=3.313).

## Goal

Let agents in a Codex harness read their shared memory store ID from a shell command so they can address the store assigned to their run.

## Requirements

1. “Make the shared memory store ID available to Codex shell commands.”
2. Verify that “the config scaffolding in `src/project/init.test.ts` carries the entry into an existing project.”

## Design decisions

- Add `JANISSARY_MEMORY` to the shipped Codex shell environment allowlist. The launch already supplies the store ID.
- Use the same config template for new projects and for projects refreshed with `janus init`.

## Preserved behavior

1. `--no-memory` keeps MCP enabled and leaves `JANISSARY_MEMORY` absent. Keep the existing `passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on` test passing.

## Assumptions

1. Codex applies the project configuration in a trusted project, as described in `product/specs/workspaced-agent.md:126` under “Codex reads a project's configuration only once that project is trusted”.

## Existing functionality

1. `.codex/config.toml:12` defines `[shell_environment_policy.filters]` for Codex shell commands.
2. `src/project/init.ts:37` uses `copyFileSync` to refresh bundled configuration files.

## Implementation steps

1. Include `JANISSARY_MEMORY` in `.codex/config.toml` under the shell environment filters. Run `$janissary/scripts/run.mjs check-diff`.
2. Extend the configuration coverage in `src/project/init.test.ts` to check the memory entry. Run `$janissary/scripts/run.mjs check-diff`.
3. Describe shell visibility and configuration refresh in `product/specs/agent-memory.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A shell command run by Codex in a trusted project with the standard configuration can read the harness store ID through `JANISSARY_MEMORY`.

## Tests

- In `src/project/init.test.ts`, check that the shell filters include the memory variable for a new project with no prior config and an existing project with an allowlist missing the entry (requirements 1 and 2).

## Out of scope

Store ID generation, tool grants, and Codex project trust settings.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch trusted project with the updated config and MCP active, start `harness codex --no-workspace --no-browser` and have Codex run `printenv JANISSARY_MEMORY`. Expect one lowercase UUID. Empty output or exit status 1 indicates the variable is missing. Start a fresh `harness codex --no-workspace --no-browser --no-memory` and run the same command. Expect no output and exit status 1. A printed ID indicates that the opt-out failed.
