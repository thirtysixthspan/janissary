# Bring the harness and MCP server specs in line with the four-variable harness environment

**Complexity: 1/10** — a spec-only prose change in 2 files, 7 requirements, no production code (p=3.04)

## Goal

Every harness launch strips inherited values for the four names in `MCP_ENV` in `src/mcp/environment.ts` (`JANISSARY_TAB`, `JANISSARY_MCP_URL`, `JANISSARY_MCP_TOKEN` and `JANISSARY_MEMORY`), but `product/specs/harness.md` and `product/specs/mcp-server.md` still count three variables in places. This plan rewrites those sentences so a reader relying on the specs learns that a launch, local or remote, and the far host drop an inherited memory store id, and that a local launch with memory receives a fourth variable.

## Requirements

1. The "MCP server config" paragraph in `product/specs/harness.md` names `JANISSARY_TAB`, `JANISSARY_MCP_URL`, `JANISSARY_MCP_TOKEN` and `JANISSARY_MEMORY` as the variables each local or remote harness launch drops inherited values for.
2. The same paragraph says the far host drops forwarded values for those four variables.
3. The "Memory store id" section of `product/specs/harness.md` says a local harness launch drops an inherited `JANISSARY_MEMORY`.
4. The same section says a remote launch drops an inherited `JANISSARY_MEMORY` and that the far host drops a forwarded one.
5. The "Harness launch" paragraph in `product/specs/mcp-server.md` says a local launch with memory also receives `JANISSARY_MEMORY`, and links to the existing memory sections instead of restating them.
6. The following paragraph in `product/specs/mcp-server.md` says a launch without MCP receives neither the MCP variables nor the memory variable.
7. No source file, test file, or documentation page changes.

## Design decisions

- The specs describe only the current code: `withoutMcpEnvironment` removes every value of `MCP_ENV`, `src/pty.ts` calls it for every harness launch, and `src/remote/serve-processes.ts` calls it on the environment a spawn frame forwards for a harness.
- The mcp-server spec points at the memory material in `product/specs/harness.md` ("Memory store id") and in its own "The `memory` tool" section rather than repeating the minting and opt-out rules.
- The harness spec's statement that launching with `on <address>` does not yet mint an id stays as it is, because it is still true of the code.

## Preserved behavior

1. A launch's inherited `JANISSARY_TAB`, `JANISSARY_MCP_URL`, `JANISSARY_MCP_TOKEN` and `JANISSARY_MEMORY` are dropped from the effective environment. A stale parent value must not reach the harness. Pinned by `MCP variables in the effective harness PTY environment` in `src/harness/tab-spawn.test.ts`.

## Assumptions

1. `withoutMcpEnvironment` drops all four names, anchored at `src/mcp/environment.ts:8` and `Object.values(MCP_ENV)`.
2. Every local harness launch filters the inherited environment, anchored at `src/pty.ts:61` and `withoutMcpEnvironment(process.env)`.
3. The far host filters the forwarded environment of a harness spawn, anchored at `src/remote/serve-processes.ts:193` and `withoutMcpEnvironment(frame.env)`.

## Existing functionality

1. The `MCP_ENV` name list, at `src/mcp/environment.ts:1` and `MCP_ENV`.
2. The existing memory section of the MCP server spec, at `product/specs/mcp-server.md:37` and `### The `memory` tool`.
3. The existing memory section of the harness spec, at `product/specs/harness.md:443` and `### Memory store id`.

## Implementation steps

Edit `product/specs/harness.md`: in the "MCP server config" paragraph, change the sentence listing three dropped variables and the sentence naming the far host's dropped variables so both name the four; in "Memory store id", extend the sentence about inherited `JANISSARY_MEMORY` to cover a remote launch and the far host. Edit `product/specs/mcp-server.md`: in "Harness launch", add the memory variable to the first paragraph with a link to the existing memory sections, and widen the second paragraph's "any of the three variables". Build command for each step: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No surface the user sees or operates changes.

## Tests

This plan changes no application behavior and introduces no code, so it adds no tests. The existing environment tests in `src/harness/tab-spawn.test.ts` already pin the behavior the specs describe and must keep passing untouched.

## Out of scope

- Any change to code, tests, `help/`, or the user and developer documentation trees.
- The tab flag display, the New harness dialog checkbox, and remote memory minting, which later subplans of the shared memory plan deliver.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the "MCP server config" paragraph and "Memory store id" section of `product/specs/harness.md` and the "Harness launch" paragraphs of `product/specs/mcp-server.md` next to `src/mcp/environment.ts`: each should list or imply the same four names, state that local, remote, and far-host paths drop an inherited memory id, and say that only a local launch with memory receives it. A remaining "three variables" or "the three" that excludes the memory id, or a claim that a far host forwards an inherited memory id, would show the change was not made correctly.
