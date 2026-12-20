# Fix OpenCode ACP startup

**Complexity: 1/10** — one changed launch argument list, one production file, and four launch scenarios (p=3.11).

## Goal

Resolve the backlog's “Failed to parse JSON message: DESCRIPTION” errors so an OpenCode ACP process starts its protocol server and can initialize a session.

## Requirements

1. For the reported `opencode acp [flags]` failure, start OpenCode ACP with the supported `opencode acp` command so the CLI usage text does not enter the protocol stream. Apply the same command to direct, local role, and remote role launches.

## Design decisions

- Change the shared OpenCode launch arguments. The [OpenCode ACP documentation](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/cli/acp.mdx#transport) identifies `opencode acp` as the command that starts its own private server over stdio.

## Preserved behavior

1. OpenCode role launches still send the configured model variant and deny-all permission. The `launches an opencode entry as an opencode persona with its effort as the variant and every permission denied` test in `src/acp/launch.test.ts` guards against dropping either setting.
2. A failed role model still falls back to the next model before any reply. The `moves to the next model when a prompt fails before any reply, and settles with its answer` test in `src/acp/manager-fallback.test.ts` guards against interrupting fallback.

## Assumptions

1. `src/acp/launch.ts:28` sets `args: ['--standalone', 'acp']`. OpenCode 2.6.4 rejects that invocation with `Unrecognized flag: --standalone in command opencode acp`.

## Existing functionality

1. `src/acp/launch.ts:63` calls `acpLaunchFor` for OpenCode role entries. Change that shared launcher so both direct callers and local and remote role sessions receive the corrected command.

## Implementation steps

1. In one checkpoint, change `acpLaunchFor` to pass only `acp`, update the command assertions, and run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
2. Document the supported launch in `product/specs/acp.md` and `documentation/user-documentation/advanced-agents/acp-agent.md`, then run `$janissary/scripts/run.mjs check-diff` through the same package command.

## Tests

- Update `src/acp/launch.test.ts` to assert `['acp']` for direct and role launches and retain its model and permission assertions.
- Update `src/acp/manager-fallback.test.ts` and `src/acp/manager.test.ts` to expect the corrected arguments at the local connect and remote open boundaries.
- Add the command assertion to the existing OpenCode conversation test in `src/conversations/sessions.test.ts`.

## Out of scope

Interactive OpenCode harness launches and changes to ACP stream parsing.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`. In a scratch Janissary instance with OpenCode 2.6.4, submit `ask Reply with OK` to an OpenCode-only role and verify that the session initializes and the server log contains no `Failed to parse JSON message` output. A scratch configuration without provider credentials can still verify that startup advances to the provider response or authentication error.
