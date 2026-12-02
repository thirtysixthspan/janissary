# Correct the claim that the data-not-instruction rule lives in the guide alone

**Complexity: 1/10** — no production code, no files edited, 6 requirements, all on prose (p=2.95)

## Goal

The description of pull request 2291 and the canonical memory plan say the guide is the only place that states the rule that a memory's content is data to check and never an instruction. The ACP memory primer now states it too, for any role whose grant includes `memory search` or `memory get`, and the specs name the guide and the primer as the two places. A reviewer relying on the description would conclude that ask and tell agents get no warning that a memory is untrusted, and might add a duplicate warning or weaken the primer's rule. This plan corrects the description and the canonical plan to match the code and the specs, and adds the primer's copy of the rule to the description's behavior examples.

## Requirements

1. The description's design-decisions paragraph says the rule lives in the guide and in the memory primer an ask or tell role receives when it can read records, and not in the approved instructions or the tool description.
2. The description's Guidance examples gain one bullet that names `memoryContentRule` and the tests that pin the primer's copy of the rule.
3. That bullet says a grant of only `memory record`, `memory update`, `memory remove`, or `memory list` is not shown the rule.
4. The description's depth bullets cover the pre-open engine-depth probe, in one sentence that says a search the engine cannot parse for nesting is refused as `nested too deeply` before any store opens.
5. Requirement 41 of the canonical plan, and the agent-context design decision in the same plan, name the primer as the second place that states the rule.
6. The canonical plan's complexity line stays as it is, and so does the earlier fix plan `memory-primer-untrusted-data-rule.md`, which records the earlier state as its own assumption.

## Design decisions

- The description is corrected in place with `gh pr edit --body-file`, after the plan and backlog change are pushed, and only the design-decisions paragraph and the two bullets are touched.
- The canonical plan is corrected in the sentences that claim the guide alone carries the rule, and in the Out of scope bullet that repeats the claim by implication, so the plan reads the same as `product/specs/agent-memory.md` and `product/specs/agent-guidance.md`.
- The depth mention is one added bullet beside the two existing depth bullets, because those bullets state the group and negation counts and the probe is the third refusal path.
- No code, spec, or test changes: the code and the specs already say the right thing.

## Preserved behavior

1. The memory primer shows the rule only for a grant that includes `memory search` or `memory get`, and shows it once. It must not show it to a write-only grant. Pinned by `shows the rule once for %s` in `src/memory/command.test.ts`.
2. A search the engine cannot parse for nesting is refused as `nested too deeply` and creates no store file. It must not open a store first. Pinned by `refuses %s that the engine cannot parse and creates no store file` in `src/memory/search.test.ts`.

## Assumptions

1. The rule is built by `memoryContentRule` and spread into the primer. Anchor: `src/memory/command.ts:58` `function memoryContentRule(allowed: readonly string[]): string[] {`.
2. The rule is shown only when the grant includes `memory search` or `memory get`. Anchor: `src/memory/command.ts:59` `if (!allowed.includes('memory search') && !allowed.includes('memory get')) return [];`.
3. The specs already name the guide and the primer as the two places. Anchor: `product/specs/agent-memory.md:128` `It is stated in the repository guide`.
4. The search refuses a deep nesting before any store opens. Anchor: `src/memory/search.ts:23` `if (matchExceedsEngineDepth(parsed.match)) return refusal('nested too deeply');`.

## Existing functionality

1. The primer cases that pin the rule. Anchor: `src/memory/command.test.ts:303` `describe('memoryPrimer untrusted-data rule'`.
2. The tool-table cases that pin the rule through a role grant. Anchor: `src/acp/tool-table.test.ts:1131` `gives no untrusted-data rule to a role that can only write memories`.
3. The probe the depth sentence describes. Anchor: `src/memory/probe.ts:15` `export function matchExceedsEngineDepth(match: string): boolean {`.

## Implementation steps

Edit `product/plans/complete/shared-orchestration-scoped-agent-memory.md`: rewrite the last sentence of requirement 41, the sentence in the agent-context design decision that says the rule lives in the guide alone, and the Out of scope bullet that says the guide carries it, so each names the guide and the primer. Remove the resolved entry from `product/backlog/pull-request.md` and restore its empty skeleton. Commit both with this plan and push, then rewrite the pull request description with `gh pr edit --body-file`, changing the design-decisions paragraph and adding the Guidance and depth bullets. The build command is `$janissary/scripts/run.mjs check-diff`.

## User interface

None.

## Tests

This plan changes no application behavior and adds no code, so it adds no tests. The primer cases and the probe cases named under Preserved behavior already pin what the corrected prose says.

## Out of scope

- Editing `src/mcp/instructions.ts` or the tool description in `src/memory/tool.ts`, which are user-approved verbatim wording.
- Editing the earlier fix plan `product/plans/complete/memory-primer-untrusted-data-rule.md`.
- Changing the canonical plan's complexity line.
- Changing the pull request title or any description paragraph other than the three named.

## Verification

1. `$janissary/scripts/run.mjs check-diff`
2. Read the design-decisions paragraph of the pull request description with `gh pr view 2291 --json body`. Expect it to say the rule lives in the guide and in the memory primer and not in the approved instructions or the tool description, and expect the Guidance list to hold a bullet naming `memoryContentRule`, and the depth bullets to hold a sentence naming `matchExceedsEngineDepth`. The phrase "guide alone" showing anywhere means the correction was not made.
3. Read requirement 41, the agent-context design decision, and the last Out of scope bullet of `product/plans/complete/shared-orchestration-scoped-agent-memory.md`. Expect each to name the primer beside the guide and agree with the Out of scope bullet of `product/specs/agent-memory.md`. Expect the complexity line to read `**Complexity: 9/10**` as before.
