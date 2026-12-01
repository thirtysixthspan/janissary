# Make the malformed-store-id memory test exercise the runMemoryAction entry point

**Complexity: 1/10** — no production lines, 0 edited production files, 4 requirements, 5 test scenarios (p=3.37)

## Goal

The test "has the request checks refuse a malformed store id for %s before any action runs, creating no memory file" in `src/memory/actions.test.ts` calls only `validateMemoryArgs` and then asserts that the memory directory does not exist. Validation never touches the disk and nothing in the test creates that directory, so the assertion holds whatever the code under test does, and the test promises a no-file guarantee that nothing pins. This plan replaces it with a test that passes a malformed id to `runMemoryAction` itself, so the directory assertion follows a call that would create the directory if the id were checked late.

## Requirements

1. For each of the five actions (`record`, `search`, `get`, `update`, `remove`), `runMemoryAction` called with the malformed store id `ABC` throws the error `Not a memory store id: ABC`. Quoted from the entry: "expecting the call to throw the 'Not a memory store id' error that memoryStorePath in src/memory/directory.ts raises".
2. After that call the `.janissary/memory` directory under the test project directory does not exist, so a later change that opens or creates the store before checking the id fails the test. Quoted from the entry: "keep the existsSync assertion on the memory directory, which is now meaningful".
3. The test no longer calls `validateMemoryArgs`, because `src/memory/validate.test.ts` already pins the `Invalid memory store id "ABC".` refusal. Quoted from the entry: "Drop the validateMemoryArgs assertion from this test".
4. The test title states what it now checks: that the entry point refuses a malformed store id for each action before any store directory or file is created.

## Design decisions

- The test stays in the `runMemoryAction` describe block and keeps its `it.each` over the five actions, built from the existing `requests` map with the id `ABC`. The entry names this shape.
- The assertion on the thrown message matches the `memoryStorePath` text, and so pins the entry point's present behavior for an id the request checks already keep out. The entry's Proposal Risk accepts this.
- The `validateMemoryArgs` import and the `MemoryRequest` type import stay, because the other tests in the file use `MemoryRequest`; the plan removes `validateMemoryArgs` from the imports only if nothing else uses it.

## Preserved behavior

1. The routing tests in the `runMemoryAction` block keep proving that each action reaches its function and returns that function's result unchanged. A malformed-id test change must not alter the `requests` map or the `direct` table. Test: "routes %s to its function and returns its result unchanged".
2. A well-formed id with no store file still creates the store on the first call. The replacement test must not leave a directory or file behind for later tests. Test: "creates the store on the first %s call for a well-formed id".
3. The request checks still refuse a malformed store id with `Invalid memory store id "ABC".` and open no store. The validator tests are not touched. Test: the malformed-id case in `src/memory/validate.test.ts`.

## Assumptions

1. `initMemoryDirectory(projectDir)` in the file's `beforeEach` sets the memory directory to `<projectDir>/.janissary/memory` without creating it, so the directory is absent at the start of each test. Anchor: `src/memory/directory.ts:25` "memoryDirectory = path.join(projectDir, '.janissary', 'memory')".
2. `memoryStorePath` throws for a malformed id before any directory is created. Anchor: `src/memory/directory.ts:32` "Not a memory store id".
3. `openMemoryStore` calls `memoryStorePath` before `mkdirSync`, so the throw precedes directory creation. Anchor: `src/memory/store.ts:67` "const filePath = memoryStorePath(id)".
4. Every action reaches `withMemoryStore` and so `openMemoryStore` for a parsed request; `searchMemory` does so after its query parses, and the `search` request uses the query `seeded`, which parses. Anchor: `src/memory/search.ts:23` "withMemoryStore(request.memory, false".

## Existing functionality

1. The `requests` map builds each of the five requests for a given store id. Anchor: `src/memory/actions.test.ts:312` "const requests: Record<MemoryRequest['action']".
2. `runMemoryAction` routes a checked request to its action. Anchor: `src/memory/actions.ts:77` "export function runMemoryAction".
3. The `existsSync` check of the memory directory the old test already used. Anchor: `src/memory/actions.test.ts:341` "existsSync(path.join(projectDir, '.janissary', 'memory'))".

## Implementation steps

In `src/memory/actions.test.ts`, replace the body and title of the malformed-store-id `it.each` inside the `runMemoryAction` describe block. The new body calls `runMemoryAction(requests[action]('ABC'))` inside `expect(...).toThrow('Not a memory store id: ABC')`, then keeps the `existsSync` assertion on the memory directory. Remove the `validateMemoryArgs` import if no other use remains in the file. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change touches one test file and no user-visible surface.

## Tests

The replacement test is the change. It covers requirements 1 and 2 for each of the five actions, so five generated cases. To confirm it can fail, move the id check after the directory creation in a scratch edit and see the test fail, then revert the scratch edit.

## Out of scope

- `src/memory/validate.test.ts` and `src/memory/validate.ts`.
- Any production code under `src/memory/`.
- `product/specs/agent-memory.md`, which already states that a malformed id is refused before the entry point so no file is created, and needs no change.
- The routing tests in the `runMemoryAction` block.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and expect lint, typecheck, and the memory tests to pass. Manual check: in `src/memory/directory.ts` temporarily make `memoryStorePath` skip the `isMemoryStoreId` check, run `npx vitest run src/memory/actions.test.ts`, and confirm the replacement test fails for each action, either on the missing throw or on the directory assertion; then restore the file and confirm it passes.
