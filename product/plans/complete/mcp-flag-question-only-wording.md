# Align the remaining MCP flag trigger wording with the question-only rule

**Complexity: 2/10** — about 4 comment lines in 2 production files plus one spec sentence, 3 requirements, no behavior change (p=3.63).

## Goal

The tabs spec says the MCP flag turns green once the harness first asks a question, and only a `question` call does it. The launch paragraph of the MCP server spec and the code comments on the flag's trigger still say the flag turns green once the harness first calls the server, which now reads as including a `memory` call that never lights it. Make those statements agree with the behavior the executor already has, so a later change that lets a memory call light the flag does not pass review as matching documented intent.

## Requirements

1. The launch paragraph of `product/specs/mcp-server.md` says the server flag is plain until the harness first asks a question, and keeps the tooltip "MCP server in use".
2. The comment above `mcpFlag` in `src/tab/view.ts` says `mcpInUse` is reported once the harness first asks a question.
3. The comment on `mcpUsed` in the harness view type in `src/tab/types.ts` says it is set once the harness first asks a question.

## Design decisions

- Wording changes only: no code, test, tooltip, or behavior change. `src/mcp/executor.ts` sets `mcpUsed` only inside the question handler, so that is the behavior the wording describes.
- The tabs spec already states the rule, so it is the reference and is not edited.

## Preserved behavior

1. A `question` call marks the harness as using MCP, and a non-question call does not. A change to wording must not alter this. The test `src/mcp/executor.test.ts` assertions on `mcpUsed` keep passing.
2. The metadata row reports `mcpInUse` in place of `mcp` once `mcpUsed` is set, with the tooltip text unchanged. The `mcpInUse` cases in `src/tab/view.test.ts` keep passing untouched.

## Assumptions

1. `mcpUsed` is assigned in exactly one place, the question handler. `src/mcp/executor.ts:29` `if (tab.harness) tab.harness.mcpUsed = true;`.
2. The tabs spec already states the question-only rule. `product/specs/tabs.md:215` "Once the harness first asks a question, the icon turns green".

## Existing functionality

1. The question-only statement to match. `product/specs/mcp-server.md:43` "Only a `question` call turns the harness's server flag from plain to green."
2. The wording to correct. `product/specs/mcp-server.md:73` "plain until the harness first calls the server", `src/tab/view.ts:240` "once the harness first calls the MCP server", `src/tab/types.ts:89` "Set once the harness first calls the MCP server".

## Implementation steps

Reword the one sentence in `product/specs/mcp-server.md`, the comment above `mcpFlag` in `src/tab/view.ts`, and the comment on `mcpUsed` in `src/tab/types.ts`. Search `product/specs/` and `help/` once more for any other sentence tying the green MCP flag to the harness calling the server. The build command is `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The flag's looks and tooltips are unchanged.

## Tests

The change alters no application behavior and introduces no code, so no new tests are added. The existing `mcpUsed` assertions in `src/mcp/executor.test.ts` and the `mcpInUse` cases in `src/tab/view.test.ts` cover the behavior and must pass untouched (requirements 1 to 3 describe it).

## Out of scope

Behavior, tooltips, the tabs spec, the user and developer documentation trees, and the memory work delivered by later subplans.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `product/specs/mcp-server.md` (the launch paragraph and line 43), `product/specs/tabs.md` (the MCP flag paragraph), and the two comments: each should say a question, not a server call generally, turns the flag green. A leftover "first calls the server" next to the green flag would show the change was incomplete.
