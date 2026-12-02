<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the shared memory store ID available to Codex shell commands.

Existing Issue: In a Codex harness launched from PR #2291, `echo "$JANISSARY_MEMORY"` printed nothing because the project's Codex shell environment allowlist omits the store ID. Severity: 7/10

Existing Risk: 7/10 - Codex agents can miss the store ID and skip shared memory even when the harness has Memory enabled.

Proposal Risk: 2/10 - An existing project or workspace with a stale Codex configuration may still filter out the variable.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "Make the shared memory store ID available to Codex shell commands". Add `JANISSARY_MEMORY = "include"` under `[shell_environment_policy.filters]` in `.codex/config.toml` and verify that the config scaffolding in `src/project/init.test.ts` carries the entry into an existing project. The launch tests in `src/harness/tab-spawn.test.ts` and `src/harness/scratch-dir.test.ts` cover the environment Janissary passes to Codex. To verify the shell environment, run `printenv JANISSARY_MEMORY` in a fresh Codex harness with MCP and Memory enabled and check that it prints a store ID. Repeat with `--no-memory` and check that the variable is absent.
