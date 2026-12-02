# issues

## ready

* update plan-a-new-feature to respect the feature backlog format where each backlog item starts with a bullet not a subsection.

* Allow `JANISSARY_TAB` in Codex harness shells. Janissary injects the harness tab label when MCP is enabled, but the Codex shell environment allowlist omits it. Include it in the shipped `.codex/config.toml` and when `janus init` refreshes an existing project, so `mcp__janissary__question` can route prompts to the originating tab. Verify that an MCP-enabled Codex harness can read its own label and that an MCP-disabled launch still omits it.

## deferred

## declined
