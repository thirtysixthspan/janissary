# Pin the shared-memory section of the repository guide in the agent-guidance test

**Complexity: 1/10** — no production code, one new test case in an existing test file, 4 requirements, 1 scenario (p=2.97)

## Goal

The repository guide `AGENTS.md` gained a `## Shared agent memory` section that tells coding agents when and how to use the `memory` tool, but `scripts/agent-guidance.test.mjs`, which pins every other guidance section, has no case for it. A later edit could drop the heading, the `JANISSARY_MEMORY` rule, the not-set rule, or the spec pointer without a failing test. This plan adds the missing case so the section is pinned the same way as its neighbors.

## Requirements

1. The agent-guidance test fails when the `## Shared agent memory` heading is removed from `AGENTS.md`.
2. The test fails when the guide stops naming `JANISSARY_MEMORY`, the `memory` tool on the `janissary` MCP server, and the instruction to pass the variable's value as the `memory` argument on every call.
3. The test fails when the search-before-exploring, record-with-`refs`, and correct-a-stale-memory-with-`update` rules, or any of the five action names `search`, `get`, `record`, `update`, and `remove`, are removed.
4. The test fails when the not-set rule (`When \`JANISSARY_MEMORY\` is not set, do not use \`memory\`.`) or the `product/specs/agent-memory.md` pointer is removed.

## Design decisions

- The new case is a single `it` written like the existing question-tool case, reading `AGENTS.md` through `readProjectFile` and asserting substrings, so a following change that adds a bullet to the section can extend the same case.
- Assertions pin individual rules by substring and never the number of bullets or their order, so adding a bullet to the section does not break the test.
- `AGENTS.md` is not touched.

## Preserved behavior

1. The existing cases pin the project map, the `$janissary` section, the `$root` and `$workspace` section, and the question-tool section. The new case must not alter them, and none may be removed or loosened. Representative test: `directs agents to the Janissary question tool with a fallback`.

## Assumptions

1. `AGENTS.md` already contains the section and its wording is final for this change. Anchor: `AGENTS.md:215` `## Shared agent memory`.
2. `product/specs/agent-guidance.md` and `product/specs/root-path.md` do not list which sections the test pins for the memory section, so neither needs a sentence. Anchor: `product/specs/root-path.md:84` "`scripts/agent-guidance.test.mjs` pins those sections", which refers only to the `$janissary`, `$root`, and `$workspace` sections.

## Existing functionality

1. `readProjectFile` reads a repository file as text. Anchor: `scripts/agent-guidance.test.mjs:7` `function readProjectFile(name)`.
2. The question-tool case is the style to mirror. Anchor: `scripts/agent-guidance.test.mjs:38` `directs agents to the Janissary question tool with a fallback`.

## Implementation steps

Add one `it` case to `scripts/agent-guidance.test.mjs`, after the question-tool case, that reads `AGENTS.md` and asserts the substrings named in Requirements 1 to 4. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm run test:server -- scripts/agent-guidance.test.mjs` because `scripts/` test changes need the explicit run.

## User interface

None. The change has no user-visible surface.

## Tests

The plan's only change is the test case itself, covering Requirements 1 to 4 in one scenario in `scripts/agent-guidance.test.mjs`. A mutation check confirms each assertion bites: remove a pinned phrase from `AGENTS.md` temporarily and observe the failure, then restore it.

## Out of scope

- Changing `AGENTS.md` or any spec.
- Asserting the number of bullets in the section.
- Pinning any new bullet added to the section by a later change.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/agent-guidance.test.mjs`. Manual check: temporarily delete the sentence `When \`JANISSARY_MEMORY\` is not set, do not use \`memory\`.` from `AGENTS.md`, run the agent-guidance test and confirm it fails on the new case, then restore the sentence and confirm it passes. A test that still passes with the sentence removed means the assertion was not written correctly.
