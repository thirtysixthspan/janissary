# Approve the Janissary memory tool in Codex harnesses
**Complexity: 1/10** — One launch argument, one production file, and one behavior to verify (p=2.77).

## Goal

Let agents in a Codex harness use the shared memory store without interrupting the run for permission to call the memory tool.

## Requirements

1. “update codex config to allow janissary memory tool usage without a permission prompt.”

## Design decisions

- Set the approval mode for `memory` on the `janissary` MCP server. The issue names that tool, so the approval applies at tool scope.
- Pass the setting with the existing Codex MCP launch overrides. Per assumption 1, this is where Janissary supplies the transport for the same server entry.

## Preserved behavior

1. The launch supplies the bearer token by environment reference and keeps the token value out of the argument string. Existing test `names the server and never carries a literal token` covers this.
2. Launches with MCP disabled omit the Janissary MCP fragment. Existing test `leaves the launch unchanged when not requested (%s)` covers this for Codex, Claude, and OpenCode.

## Assumptions

1. Janissary configures the Codex MCP transport at launch. `src/harness/mcp-args.ts:25` sets `mcp_servers.${SERVER_NAME}.url` from the environment.
2. The approval key uses the MCP tool's published name, `src/mcp/tools.ts:53`'s `MEMORY_TOOL`.

## Existing functionality

1. `src/harness/mcp-args.ts:23` defines `codexArgs`, which constructs the Janissary MCP server configuration for Codex.
2. `src/harness/index.ts:54` gates `mcpArgs` on MCP being enabled.

## Implementation steps

1. Add the per-tool approval override to `codexArgs` in `src/harness/mcp-args.ts` using the existing shell quoting. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the regression coverage below. Run `$janissary/scripts/run.mjs check-diff`.
3. Document the memory approval behavior under MCP server config in `product/specs/harness.md`, in the memory paragraph of `help/harness.md`, and in the existing approval section of `documentation/user-documentation/advanced-agents/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Codex runs an agent's Janissary memory call without an approval overlay, including when the harness has `--no-auto-approve`.

## Tests

1. For requirement 1, add a case to `src/harness/mcp-args.test.ts` that verifies the Codex MCP fragment contains the tool-scoped `approve` override.

## Out of scope

- Codex approval settings for other tools, servers, and shell commands.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a running Janissary session with MCP enabled, run `harness codex --no-auto-approve --no-browser` and ask the agent to search its shared memory for `codex memory approval` using the store id in `JANISSARY_MEMORY`. The tool should return results or an empty list without showing Codex's permission overlay. A permission overlay before the call completes indicates the setting failed.
