# Scope the harness spec's memory-id sentences to launches without a supplied store id

**Complexity: 1/10** — spec prose only: 0 production lines, 0 files of code, 3 scoped sentences (p=2.56).

## Goal

`product/specs/harness.md` § Memory store id still describes every harness launch as minting "a new random lowercase UUID", says "Every fresh launch gets a new id", and says the far host "mints the id for its harness". The same file's § Delegated child launch and `product/specs/agent-memory.md` § Scope of a run already document the real rule: a supplied store id is used as given, and only a launch without one mints a fresh lowercase UUID. A reader who implements or tests the memory decision from the § Memory store id paragraph alone would pin the wrong rule, treat a correctly supplied id as a bug, or mint a second store. This plan scopes those three sentences to launches that do not supply a store id, so all the memory sections state one rule.

## Requirements

1. The opening claim of § Memory store id no longer says every launch gets "a new random lowercase UUID" unconditionally; it is qualified so a caller-supplied store id is the exception. (Issue: "qualify the opening claim with 'unless the caller supplies one'".)
2. The sentence "Every fresh launch gets a new id" is replaced by the agent-memory.md wording "Every fresh launch without a supplied store id mints a new one", and its consequence clause no longer claims that a later launch never reuses an earlier id. (Issue: 'change "Every fresh launch gets a new id" to "Every fresh launch without a supplied store id mints a new one"'.)
3. The far-host sentence says the far host uses the supplied id or mints one for its harness, only when the request carries both MCP and memory, and still says the store lives in the remote project's `.janissary/memory/`. (Issue: 'change the far-host sentence to say the far host uses the supplied id or mints one, only when the request carries both MCP and memory'.)
4. § Delegated child launch's supplied-id sentence stays unchanged and keeps serving as the cross-reference. (Issue: "Leave § Delegated child launch's supplied-id sentence as the cross-reference.")
5. No code, test, or help change: the code already implements the scoped rule, so this is a spec-only repair. (Issue: "no test change is needed".)

## Design decisions

- Keep every edit inside § Memory store id, because the issue names that section and deliberately leaves the two other sections as cross-references.
- Reuse `product/specs/agent-memory.md`'s exact sentence for requirement 2 rather than writing a near-copy, so the two specs cannot drift in wording.
- Write the far-host sentence as "uses the supplied id or mints one" rather than naming a separate host behavior per case, matching `product/specs/remote-server.md` § Delegated runs on the far side, which already says "the far host mints a fresh store id at launch unless the caller supplied one" for a delegated child.
- Change the consequence clause of requirement 2 too: once the first clause is scoped, "a later launch never reuses an earlier one" is false for a launch that supplies an earlier id, so it becomes "such a launch never reuses an earlier id", the agent-memory.md wording.
- Do not edit `product/specs/agent-memory.md` or `product/specs/remote-server.md`: the former already states the rule, and the latter is outside the named work item's scope.

## Preserved behavior

None found

## Assumptions

1. `src/harness/tab-spawn.ts:47` mints only when no id is supplied: `scoped.memory = options.memoryId ?? randomUUID();`.
2. `src/remote/serve-mcp.ts:98` uses a supplied id on the far host: `return memory ? { ...launch, memory: memoryId ?? randomUUID() } : launch;`.
3. `product/specs/agent-memory.md:17` already states the target sentence: "Every fresh launch without a supplied store id mints a new one, so such a launch never reuses an earlier id."
4. `product/specs/harness.md:510` already states the delegated-child rule: "Its memory store id is the one the caller passed, or a fresh random lowercase UUID minted on the caller's host".

## Existing functionality

1. `product/specs/agent-memory.md:13` § Scope of a run scopes the delegated child's store: "A caller that supplies `memoryId` hands its own store to the child, so caller and child share one store; without one, the child gets a fresh lowercase UUID minted on the host that launches it, exactly as any other launch would." Reuse its rule and its wording.
2. `product/specs/harness.md:510` § Delegated child launch states "the one the caller passed, or a fresh random lowercase UUID minted on the caller's host". Keep it unchanged as the cross-reference.
3. `src/harness/tab-spawn.ts:36` `launchDecision` makes the memory decision once per spawn, and the far side registers the shipped decision rather than minting a second id. No code change is needed there.

## Implementation steps

1. In `product/specs/harness.md` § Memory store id (the single paragraph at line 454), edit the opening sentence's tail so it reads "…a new random lowercase UUID naming the memory store that every agent in its run shares, unless the caller supplies one." The rest of the paragraph stays byte-for-byte as written.
2. In the same paragraph, replace "Every fresh launch gets a new id, so a later launch never reuses an earlier one." with "Every fresh launch without a supplied store id mints a new one, so such a launch never reuses an earlier id."
3. In the same paragraph, replace "The far host mints the id for its harness, only when the request carries both MCP and memory" with "The far host uses the supplied id or mints one for its harness, only when the request carries both MCP and memory", keeping the following "and keeps the store in the remote project's `.janissary/memory/`.".
   Build command after the edit: `$janissary/scripts/run.mjs check-diff`.
4. Read § Memory store id beside § Delegated child launch and `product/specs/agent-memory.md` § Scope of a run in one pass: all three must say a supplied id is used, otherwise a fresh lowercase UUID is minted, with no sentence left claiming every launch mints.

## Tests

Documentation-only plan with no code changes. No automated test is added or changed; the existing memory and delegation tests keep passing unchanged. Verify by reading the three sections named in step 4 and confirming they state one rule: "a supplied id is used, otherwise a fresh lowercase UUID is minted."

## Out of scope

- Application behavior: `launchDecision` and the far-side launch already implement the scoped rule.
- Wording in `product/specs/agent-memory.md` and `product/specs/remote-server.md`, which already describe the supplied-id case.
- Help pages and user or developer documentation, which no command, flag, or key binding change touches.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read `product/specs/harness.md` § Memory store id, § Delegated child launch, and `product/specs/agent-memory.md` § Scope of a run together. The edit is complete when all three agree that a launch uses the caller's supplied store id and mints only without one; it is incomplete if any sentence still says every launch gets a new id or that the far host only mints.
