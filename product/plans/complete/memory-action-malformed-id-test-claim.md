# Narrow the malformed-store-id test for the memory action entry point to what it runs

**Complexity: 1/10** — no production code, 0 files edited, 3 requirements, 5 scenarios (p=3.22)

## Goal

The agent memory spec says a request with a malformed store id is refused by the request checks before it reaches the single memory action entry point, so no file is created for it. The `runMemoryAction` test named "is never reached for a malformed store id, and no memory file appears" calls `runMemoryAction` only inside a branch the malformed id never enters, so the closing check that no memory directory exists is true whatever `runMemoryAction` does and gives false confidence. This change makes the test assert only what it runs: that the request checks refuse a malformed id for every action, and that doing so creates no memory directory. It changes no production code.

## Requirements

1. For each of the five actions, the request checks refuse a request with the store id `ABC` with `Invalid memory store id "ABC".`.
2. After each refusal, no `.janissary/memory` directory exists under the project directory.
3. The test title says the request checks refuse a malformed store id before any action runs, and the test contains no call to `runMemoryAction` that cannot run.

## Design decisions

- The directory assertion stays because it follows a step that could create it: the validator is run for every action, so a validator that created files for any action would fail it. This follows the entry's proposal.
- The test is parameterized over the five actions using the `requests` builders already in the describe block, so each action's otherwise-valid request is checked with only the store id malformed. See assumption 2.

## Preserved behavior

1. A malformed store id is refused with the exact error text. It must not be accepted as a request. Pinned by the table in `src/memory/validate.test.ts` that expects `Invalid memory store id "ABC".`.
2. A well-formed id creates the store on the first call of an action. It must not leave the store absent. Pinned by `creates the store on the first %s call for a well-formed id` in `src/memory/actions.test.ts`.

## Assumptions

1. `validateMemoryArgs` checks the store id first and never reads the disk. Anchored at `src/memory/validate.ts:142` `const memory = readStoreId(args);`.
2. `requests` builds a valid request for each action from a store id. Anchored at `src/memory/actions.test.ts:310` `const requests: Record<MemoryRequest['action'], (memory: string) => MemoryRequest>`.

## Existing functionality

1. The `requests` builders and the `projectDir` fixture in the `runMemoryAction` describe block at `src/memory/actions.test.ts:310` `const requests`.
2. `validateMemoryArgs`, already imported at `src/memory/actions.test.ts:12` `import { validateMemoryArgs, type MemoryRequest } from './validate.js';`.

## Implementation steps

Production code is unchanged. In `src/memory/actions.test.ts`, replace the one test in the `runMemoryAction` describe block with a parameterized test over the five actions that validates the `requests` builder's request for the malformed id `ABC`, asserts the refusal, and then asserts the memory directory does not exist. Remove the conditional `runMemoryAction` call. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change has no user-visible surface.

## Tests

In `src/memory/actions.test.ts`:

1. Requirements 1 to 3: one parameterized test over record, search, get, update, and remove asserting the refusal and the absent directory.

## Out of scope

Production code, `src/memory/validate.test.ts`, the creates-the-store tests, and `product/specs/agent-memory.md` stay unchanged, since the spec sentence already states that the request checks refuse a malformed id before the entry point.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: in `src/memory/validate.ts`, temporarily make `readStoreId` accept `ABC` and confirm the new tests fail; then restore it.
