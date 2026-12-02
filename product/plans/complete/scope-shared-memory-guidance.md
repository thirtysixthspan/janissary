# Scope shared memory guidance to delegated work
**Complexity: 2/10** — Eight guidance requirements, three handoff scenarios, and zero application code changes (p=3.64).

## Goal

Give complex-feature subagents enough context to reuse each other's repository findings and report what they added to the shared store.

## Requirements

1. “move Shared agent memory section out of the agents.md file and place it as guidance in /ai/guidelines/shared-memory.md.”
2. “Update the text to describe how” to record in memory.
3. Describe “what to record in memory”.
4. “do not instruct when to use memory” in the shared guidance.
5. “pass the memory identifier to all subagents” in `build-a-complex-feature.md`.
6. Tell each subagent “to check memory before searching the repository”.
7. Tell each subagent to “store any newly learned facts in memory after a search.”
8. Tell each subagent to “report the number of added memories upon completion of their task.”

## Design decisions

- Put the memory handoff in the workflow's common delegation instructions so it covers preparation, recovery, and repeated review and test passes.
- Keep the handoff separate from child-task invocation arguments so the aggregate review still receives only the PR number as its task argument.
- If no store identifier is available, run the work step without memory and report zero additions. Count successful new records so updates to existing notes do not inflate the report.

## Preserved behavior

1. Claude Code still loads `AGENTS.md` through its one-line compatibility include without a second copy of the repository instructions. The test `keeps Claude Code on the canonical instructions` must pass.

## Assumptions

1. A memory-enabled harness supplies one run-scoped identifier, as described by `product/specs/agent-memory.md:11` at “gets one store id in `JANISSARY_MEMORY`”.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:9` defines the common handoff under “Use fresh subagents for each work step.”
2. `AGENTS.md:221` describes file and symbol references using “`path` or `path#symbol`”.
3. `product/specs/agent-memory.md:31` describes the successful `record` result as `{"id":<n>}`.

## Implementation steps

Move the note-writing and verification guidance from `AGENTS.md` to `ai/guidelines/shared-memory.md`. Add the memory handoff and reporting rule to the common delegation instructions in `ai/tasks/feature/build-a-complex-feature.md`. Run `$janissary/scripts/run.mjs check-diff`.

Update the guidance contract tests in `scripts/agent-guidance.test.mjs`. Run `$janissary/scripts/run.mjs check-diff` and the targeted server tests for agent guidance, review risk, and production-only re-review.

Update the shared-memory section of `product/specs/agent-guidance.md` to describe both the guide and the task handoff. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Each delegated work step's completion report includes its own count of newly added memories, including zero when it adds none.

## Tests

- For requirements 1–4, retarget the existing shared-memory contract test in `scripts/agent-guidance.test.mjs` to check the guide's location, recording instructions, and lack of workflow triggers.
- For requirements 5–8, add a contract test in that same suite for the common delegation rule, including the missing-identifier case and per-subagent count.

## Out of scope

The memory tool, storage, harness launch configuration, MCP primer text, and other task playbooks are outside this change.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `AGENTS.md`, `ai/guidelines/shared-memory.md`, and `ai/tasks/feature/build-a-complex-feature.md` together. Trace the workspace-preparation and conflict-resolution handoffs through the common delegation instructions. Each should receive the same store identifier if present, a search before repository exploration, guidance to record reusable verified findings, and a count to return. A handoff that relies on inherited context alone or a guide that requires all workflows to search memory would fail this check.
