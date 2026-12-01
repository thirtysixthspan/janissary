# Instruct agents to ask questions through the Janissary question tool

**Complexity: 2/10** — ~15 added guidance lines in 1 file, 8 requirements, 1 test scenario (p=4.28)

## Goal

Coding agents in this repository currently ask the human questions through whatever their harness offers, which bypasses Janissary's own question panel even when the harness is connected to Janissary's MCP server. Add a section to `AGENTS.md` that tells agents to put questions to the user through the Janissary MCP `question` tool, and to fall back to their standard question approach only when that tool cannot be used. This keeps questions in the panel that belongs to the asking tab, with its notifications and unread badge.

## Requirements

1. `AGENTS.md` instructs agents to use the Janissary `question` tool over MCP "when the user is to be presented a question".
2. `AGENTS.md` permits the standard question approach "when the janissary mcp is not connected".
3. `AGENTS.md` permits the standard question approach when "the question tool is not available".
4. `AGENTS.md` permits the standard question approach "when the question cannot be asked via the tool due to missing tool functionality".
5. The guidance tells agents to pass their own tab label from `JANISSARY_TAB` as the tool's `tab`, so the question opens on the asking agent's tab.
6. The guidance names the tool's four kinds (`ask`, `approve`, `choose`, `pick`) so an agent can match its question to one before deciding the tool lacks the needed functionality.
7. A test in `scripts/agent-guidance.test.mjs` pins the new section's heading, the tool name, and the fallback rule.
8. `product/specs/agent-guidance.md` states that the canonical guide directs agents to the Janissary question tool with the fallback conditions.

## Design decisions

- The guidance is a new `## Asking the user questions` section in `AGENTS.md`, placed after the `$root` and `$workspace` section and before `## Running scripts`, beside the other Janissary-environment sections. Rests on assumption 1.
- The section names the tool as the `question` tool on the `janissary` MCP server rather than a harness-specific identifier such as `mcp__janissary__question`, because harnesses spell tool identifiers differently. Rests on assumption 2.
- "Not connected" and "not available" are written as observable conditions: the `janissary` server or its `question` tool is absent from the agent's tool list, or a call fails because the server cannot be reached.
- Unattended task playbooks that forbid asking questions keep their own rule; the section says the tool replaces the standard approach only where asking is already allowed.
- The pin lives in the existing `scripts/agent-guidance.test.mjs` rather than a new test file. Rests on assumption 3.

## Preserved behavior

1. `CLAUDE.md` stays exactly the `@AGENTS.md` include; it must not gain a second copy of the question guidance. Pinned by `keeps Claude Code on the canonical instructions` in `scripts/agent-guidance.test.mjs`.
2. The existing `$janissary`, `$root`, and `$workspace` sections stay intact; inserting the new section must not alter their headings or text. Pinned by `explains $root and $workspace for locating the project and its clones` in `scripts/agent-guidance.test.mjs`.

## Assumptions

1. `AGENTS.md` groups Janissary-environment guidance under its own headings, such as `AGENTS.md:188` "`## `$root` and `$workspace``".
2. Harnesses list the server under the name `janissary` and receive their tab in `JANISSARY_TAB`: `product/specs/mcp-server.md:57` "lists the server under the name `janissary`".
3. `scripts/agent-guidance.test.mjs:16` "documents the reviewed project map and verification workflow" already pins `AGENTS.md` content by substring.

## Existing functionality

1. The MCP `question` tool and its four kinds: `product/specs/mcp-server.md:17` "The server advertises exactly one tool, `question`".
2. The question panel the tool opens on the named tab: `product/specs/agent-questions.md:3` "pause its tool loop and ask the human for an answer".
3. The guidance test harness: `scripts/agent-guidance.test.mjs:8` "`function readProjectFile(name)`".

## Implementation steps

1. Add the `## Asking the user questions` section to `AGENTS.md` covering requirements 1–6. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add a test case to `scripts/agent-guidance.test.mjs` that asserts the heading, the `question` tool on the `janissary` MCP server, `JANISSARY_TAB`, and the fallback wording. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add a `### Asking the user questions` subsection to `product/specs/agent-guidance.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change is repository guidance for agents; no application surface changes.

## Tests

- `scripts/agent-guidance.test.mjs`: a new case `directs agents to the Janissary question tool with a fallback` asserting the section heading, the tool and server names, `JANISSARY_TAB`, and the fallback conditions (requirements 1–7).

## Out of scope

- Changing the MCP server, the `question` tool, or any harness launch configuration.
- Editing task playbooks under `ai/tasks/` that ask or forbid questions.
- Adding user documentation; the change is agent-facing only.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`; the agent-guidance tests pass.
- Read `AGENTS.md`: the `## Asking the user questions` section names the `question` tool on the `janissary` MCP server, tells agents to pass `JANISSARY_TAB` as `tab`, lists `ask`, `approve`, `choose`, and `pick`, and permits the standard approach only when the server is not connected, the tool is unavailable, or the tool lacks the functionality the question needs. A failure looks like a missing fallback condition or a section that tells agents to always use the harness's own question UI. Confirm `CLAUDE.md` is still exactly `@AGENTS.md`.
