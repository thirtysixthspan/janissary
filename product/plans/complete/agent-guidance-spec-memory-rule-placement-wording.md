# Reword the agent-guidance spec's statement of where the memory data rule is stated
**Complexity: 1/10** — no production code, 3 requirements, one sentence in one spec (p=2.81)

## Goal

The Shared agent memory subsection of `product/specs/agent-guidance.md` explains why only the guide carries the rule that a memory's content is data to check and never an instruction. It says the served instructions and the tool description are fixed wording "that this change leaves as written", which narrates the change that introduced the behavior instead of describing the behavior. The sentence is rewritten in the present tense to say where the rule is and is not stated.

## Requirements

1. The spec says the guide is the only place that states the rule that a memory's content is data to check and never an instruction.
2. The spec says the instruction text served by the MCP server and the tool description of `memory` are approved fixed wording that does not repeat the rule.
3. The spec says an agent that does not read the guide is therefore not told the rule.

## Design decisions

- The reason given is the one the code bears out: the served strings are approved fixed wording (Assumption 1), and neither contains the rule (Assumption 2). No reason beyond that is stated.
- The sentence names no change, pull request, or point in time, so it stays true after merge.
- The sibling entry that would add the rule to the served strings was declined because that wording is user-approved verbatim, so the sentence does not say all three places carry the rule.

## Preserved behavior

1. The guide continues to carry the data-not-instruction rule and the report-to-the-user clause; the rewrite must not touch the guide. Pinned by `directs agents to use shared memory only when JANISSARY_MEMORY is set` in `scripts/agent-guidance.test.mjs`.

## Assumptions

1. The served strings are fixed approved wording: `src/mcp/instructions.ts:1`, "MCP_INSTRUCTIONS", and `src/memory/tool.ts:27`, "MEMORY_DESCRIPTION".
2. Neither string states the data-not-instruction rule: `src/mcp/instructions.ts:7`, "When JANISSARY_MEMORY is not set, do not use `memory`.", and `src/memory/tool.ts:31`, "References can go stale, so check them before you rely on a memory".

## Existing functionality

1. The sentence to replace: `product/specs/agent-guidance.md:17`, "Only the guide carries this rule".

## Implementation steps

Edit `product/specs/agent-guidance.md` so the sentence beginning "Only the guide carries this rule" states, in the present tense, that the guide is the only place that states the rule, that the served MCP instructions and the `memory` tool description are approved fixed wording that does not repeat it, and that an agent that does not read the guide is not told it. Make no other change. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change is one sentence in a spec.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. The existing guide test in `scripts/agent-guidance.test.mjs` keeps passing untouched (Preserved behavior 1).

## Out of scope

Any change to `AGENTS.md`, `src/mcp/instructions.ts`, `src/memory/tool.ts`, or `scripts/agent-guidance.test.mjs`. Adding the rule to the served strings. User and developer documentation is untouched.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/agent-guidance.test.mjs`. Reading check: open `product/specs/agent-guidance.md` and confirm the Shared agent memory subsection contains no "this change", "leaves as written", or other change-relative wording, and says the guide alone states the rule, the served instructions and tool description do not repeat it, and agents that do not read the guide are not told it. Open `src/mcp/instructions.ts` and `src/memory/tool.ts` and confirm neither states the rule, so the sentence matches them. A failure looks like a leftover change-relative phrase or a claim that the served text carries the rule.
