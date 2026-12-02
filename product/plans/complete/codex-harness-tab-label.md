# Preserve the tab label in Codex harness shells

**Complexity: 2/10** — One config entry, four requirements, and four verification scenarios (p=3.76).

## Goal

Let a Codex agent read its own harness tab label from a shell command so it can route a Janissary MCP question to that tab.

## Requirements

1. “Allow `JANISSARY_TAB` in Codex harness shells” by including it in “the shipped `.codex/config.toml`.”
2. Include the filter “when `janus init` refreshes an existing project.”
3. Verify that “an MCP-enabled Codex harness can read its own label.”
4. Verify that “an MCP-disabled launch still omits it.”

## Design decisions

- Add an exact-name include to the shipped Codex shell filters. The existing config installation and refresh path can carry it to every initialized project.
- Use the existing launch decision to supply the tab label, so the filter only forwards a value the harness already receives.

## Preserved behavior

1. Reinitializing a project refreshes its shipped Codex configuration while retaining other custom files. The existing test `refreshes standard configuration while preserving custom files` checks both outcomes.

## Assumptions

1. The harness launch already supplies its tab label when MCP is enabled, as shown by `src/harness/tab-spawn.ts:121` and its `label` argument to `harnessSpawnEnv`.

## Existing functionality

1. `.codex/config.toml:12` defines `[shell_environment_policy.filters]`, where each inherited variable has an exact include entry.
2. `src/project/init.ts:78` calls `installConfigDirectory` for each shipped config directory on every scaffold run.
3. `src/harness/tab-spawn.ts:71` uses `launchDecision` to determine whether MCP is active.

## Implementation steps

1. Add `JANISSARY_TAB` beside the other Janissary variables in the shipped Codex shell filters. Run `$janissary/scripts/run.mjs check-diff`.
2. Extend the scaffold tests and the local harness PTY environment tests to cover the cases below. Run `$janissary/scripts/run.mjs check-diff`.
3. Document Codex shell access in the harness spec and the existing MCP question guidance. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. In an MCP-enabled Codex harness, a shell command can print the same label as the tab from which it runs.

## Tests

1. Extend the config filter assertions in `src/project/init.test.ts` for a new and an existing project (requirements 1 and 2).
2. In `src/harness/tab-spawn.test.ts`, launch a named Codex tab with MCP on and off and check the effective PTY environment in each case while the parent shell has a different label (requirements 3 and 4).

## Out of scope

MCP connection credentials and shell login policy.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Run `janus init` in a test project, open it in Janissary, and launch `harness codex --no-workspace --no-browser as label-on` and `harness codex --no-workspace --no-browser --no-mcp as label-off`. Have each harness run `printenv JANISSARY_TAB` through its shell tool. The first prints `label-on`. The second produces no output and exits with status 1. A blank result in the first tab or any label in the second indicates a regression.
