# Approve Janissary MCP tools in Codex harnesses
**Complexity: 1/10** — One launch setting in one production file, with MCP enabled and disabled cases (p=2.92).

## Goal

A Codex harness can call the Janissary MCP server without pausing at a separate Codex permission prompt for each tool.

## Requirements

1. “configure codex to automatically allow calls to janissary mcp tools.”

## Design decisions

- Set the approval default on the `janissary` server entry in the Codex launch arguments. Codex applies specific tool overrides when users have configured them. [Codex configuration reference](https://developers.openai.com/codex/config-reference)
- Apply the approval default whenever Janissary injects MCP configuration, including launches with `--no-auto-approve`, following the existing behavior for memory.

## Preserved behavior

1. Codex launches with MCP disabled omit the Janissary server arguments, including the approval setting. The Codex case of `leaves the launch unchanged when not requested (%s)` covers this.
2. A Codex MCP launch passes the bearer token variable name and seven-day tool timeout. `sets the URL, token variable and tool timeout as separate dotted overrides` checks that the launch arguments refer to the environment variable and keep the timeout at a week.

## Assumptions

1. The backlog issue refers to Codex started by the Janissary harness launcher, which already configures `tools.memory.approval_mode` in `src/harness/mcp-args.ts:28`.

## Existing functionality

1. `src/harness/mcp-args.ts:23` defines `codexArgs` and sets Codex's Janissary server arguments.
2. `src/harness/index.ts:54` gates the MCP fragment with `if (mcp)` before passing the launch command to the harness.

## Implementation steps

1. Replace the memory approval override in `codexArgs` with a server-scoped tool approval default and update its regression test. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Update the MCP launch spec in `product/specs/harness.md` and the existing approval descriptions in `help/harness.md` and `documentation/user-documentation/advanced-agents/harness.md`. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## UI design

1. Codex runs Janissary tool calls without a Codex permission prompt by default. The `question` tool still opens the Janissary panel for the human's answer.

## Tests

- In `src/harness/mcp-args.test.ts`, replace the memory-only assertion with a regression test that expects the only approval override to be the Janissary server default. This covers requirement 1.

## Out of scope

- Approval settings for other MCP servers, other harnesses, and shell commands.

## Verification

Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`. Launch `harness codex --no-auto-approve` with MCP enabled in a scratch project and verify Codex receives the Janissary server approval default. A memory-only override or a missing server default indicates the issue persists.
