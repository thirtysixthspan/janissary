# Reword the MCP flag test titles to the question-only trigger

**Complexity: 1/10** — no production lines, two test titles, 3 requirements, 2 scenarios (p=2.96)

## Goal

The MCP flag trigger is documented and commented as "the harness first asks a question", but two test titles in the `MCP flag` block of `src/tab/view.test.ts` still say the flag turns green once the harness "calls" or "uses" the MCP server. A memory call does neither light the flag nor set `mcpUsed`, so the executable description contradicts the documented trigger. The titles are brought into line with the spec and the code comments.

## Requirements

1. The test that reports `mcpInUse` in place of `mcp` is titled for the harness first asking a question, not first calling the MCP server.
2. The test that reports neither flag for a tab not launched with MCP config is titled for its harness having asked a question, not for it using the server.
3. No other test title or comment in `src/` or `web/src/` ties the green MCP flag to the harness calling or using the server.

## Design decisions

- Titles only: every assertion and the `mcpUsed` setup stay as written, because `src/mcp/executor.ts` sets `mcpUsed` only in the question handler and `src/mcp/executor.test.ts` already pins that a memory call leaves it unset.
- No spec change: `product/specs/tabs.md` already says "Once the harness first asks a question, the icon turns green".

## Preserved behavior

1. The `mcpInUse` flag replaces `mcp` once `mcpUsed` is set, and the flag list stays empty for a tab not launched with MCP config; a retitled test must not change what is asserted. Pinned by `reports 'mcpInUse' in place of 'mcp'` in `src/tab/view.test.ts`.

## Assumptions

1. `mcpUsed` is set only when the harness asks a question — `src/mcp/executor.ts:29` `if (tab.harness) tab.harness.mcpUsed = true;`.
2. The code comments already state the question-only rule — `src/tab/view.ts:240` "`mcpInUse` once the harness first asks a question".

## Existing functionality

1. The question-only trigger wording in the spec — `product/specs/tabs.md:217` "Once the harness first asks a question".
2. The pin that a memory call leaves `mcpUsed` unset — `src/mcp/executor.test.ts:80` `expect(tabs[0]?.harness?.mcpUsed).toBeUndefined()`.

## Implementation steps

In the `MCP flag` describe block of `src/tab/view.test.ts`, retitle the `mcpInUse` test to say the harness first asks a question and the no-MCP-config test to say its harness has asked a question. Then search `src/` and `web/src/` for any other test title or comment tying the green flag to calling or using the server and retitle any found. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No user-visible surface changes.

## Tests

No application behavior changes and no code is introduced, so no tests are added. The existing `src/tab/view.test.ts` MCP flag tests must pass unchanged (requirements 1 and 2).

## Out of scope

Assertions, `mcpUsed` setup, production code, specs, and documentation trees.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the `MCP flag` block in `src/tab/view.test.ts` and confirm both titles say "asks a question"/"asked a question" and contain no "calls"/"uses the server" wording, and that `grep` for the old phrases over `src/` and `web/src/` finds nothing; a remaining old phrase would show the change was incomplete.
