# Describe the complex-feature memory handoff to harness children in the agent-guidance spec

**Complexity: 1/10** — spec-only sentence rewrite: 0 production lines, 0 production files, 0 behavioral requirements (p=1.58)

## Goal

This pull request moved the complex-feature workflow's delegation from native subagents to harness children, and the workflow now hands the shared memory store to each child as the launch's `memoryId` and in its `context`. The agent-guidance spec still says the workflow gives the store identifier "explicitly to every subagent", which names only the old channel. A reader, or a later playbook edit checked against the spec, could drop the launch's memory field and leave a child on a fresh store. The spec sentence should name both channels so it matches the playbook and the harness delegation guideline.

## Requirements

1. The agent-guidance spec says the complex-feature workflow reads the harness's store identifier before delegating and, when it has one, gives it to every delegate (entry: "rewrite the sentence ... so it says the workflow gives the identifier to every delegate when available").
2. The same sentence says the identifier travels as a harness child's launch memory and in the child's context (entry: "as a harness child's launch memory and in its context").
3. The rest of the spec paragraph is unchanged (entry: "Keep the rest of the paragraph unchanged").

## Design decisions

- Rewrite only the one sentence in the `### Shared agent memory` section of `product/specs/agent-guidance.md`, per the entry's Proposal and Assumption 1.
- Say "delegate" and "harness child" rather than "subagent", because the playbook states there is no native-subagent fallback (Assumption 2).
- Describe the two channels as user-visible behavior ("as the child's launch memory and in its handoff context") without naming the `memoryId` field, because specs carry no implementation details.
- Leave the pull request description alone; the entry names no description correction.

## Preserved behavior

None found

## Assumptions

1. `product/specs/agent-guidance.md:19` reads "The complex-feature workflow reads the harness's store identifier before delegating and gives it explicitly to every subagent when available."
2. `ai/tasks/feature/build-a-complex-feature.md:9` states "There is no native-subagent fallback." and `ai/tasks/feature/build-a-complex-feature.md:11` states "pass that identifier to every child as the launch's `memoryId` and in its `context` as handoff context".
3. `ai/guidelines/harness-delegation.md:35` states "`memoryId`: the shared memory store ID, when you have one. Put the same ID in `context` too, as the trusted handoff the playbook describes."

## Existing functionality

None found

## Implementation steps

1. In `product/specs/agent-guidance.md`, replace the sentence in Assumption 1 with one saying the workflow reads the store identifier before delegating and, when available, gives it to every delegate, each a harness child, as the child's launch memory and in its handoff context. Leave the other sentences of the paragraph byte-for-byte unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no automated tests. Verify by reading the rewritten spec sentence against `ai/tasks/feature/build-a-complex-feature.md` "Share memory with every child" and `ai/guidelines/harness-delegation.md` "Launch fields".

## Out of scope

- Any change to the complex-feature playbook or the harness delegation guideline, which already describe the handoff.
- The pull request's title and description.
- User and developer documentation, owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it should report nothing to lint, typecheck, or test for a spec-only change. Then read the `### Shared agent memory` section of `product/specs/agent-guidance.md` and confirm that its complex-feature sentence names every delegate, harness children, the launch memory, and the handoff context, and no longer says "subagent". Confirm the rest of the paragraph matches the previous text. A sentence that still says "subagent" or names only one channel shows the edit is incomplete.
