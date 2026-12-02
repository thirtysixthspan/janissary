# Refuse a memory search whose nesting overflows the full-text engine's parser stack

**Complexity: 3/10** — ~25 added production lines in one file plus one new module, 6 requirements, 9 scenarios (p=4.83)

## Goal

A memory search query is translated to an FTS5 match expression, and the translator bounds nesting by 100 parenthesized groups, by a 200 budget for negation chains and enclosing groups, and by 1000 characters. The engine's own parser stack is smaller than those bounds allow and its use depends on the operator mix, so a query the translator accepts can still throw `fts5: parser stack overflow` from the search statement. Nothing catches it, so the agent gets an unexplained engine message instead of the `Invalid memory search: nested too deeply` refusal the agent-memory spec promises for a query that cannot be searched. This plan refuses such a query with the existing `nested too deeply` problem, before the store is opened.

## Requirements

1. A query the translator accepts but the engine cannot parse because of nesting is refused with `Invalid memory search: nested too deeply. Example: ...` and no partial result. Reproduced empirically against `records_fts` built by `createMemorySchema` on Node 24.22.2: 98 opening parentheses around one word throw `fts5: parser stack overflow` (97 succeed), 20 repetitions of `(a OR b AND ` closed throw it (19 succeed), and 33 repetitions of `a NOT (`, of `a AND NOT (`, of `(a OR ` or of `(a AND ` throw it (32 succeed).
2. A refused search opens no store and creates no file under the memory directory, for a store id that has no file yet.
3. The refusal is reached through the engine itself, so the translator's constants are not changed and no constant tries to predict the engine's stack use.
4. A query the engine parses, including 97 nested parentheses and 200 negations, still searches and returns its rows.
5. An engine error that is not a nesting error is not turned into the refusal and is rethrown unchanged.
6. The engine's `expression tree is too large` message is mapped to the same refusal, since it is the other depth error the engine reports. No query within 1000 characters reaches it today because the negation budget stops short of it.

## Design decisions

- Add a probe in a new module `src/memory/probe.ts` that creates a throwaway in-memory database with `createMemorySchema`, runs the translated match once against `records_fts`, and closes the database in a `finally`. The table has the real shape, so the engine parses the expression exactly as the store would.
- The probe returns whether the engine rejected the match for nesting, decided by testing the error message against `parser stack overflow` and `expression tree is too large`. Any other error is rethrown.
- `searchMemory` calls the probe after `parseMemoryQuery` succeeds and before `withMemoryStore`, so a refused search never opens a store, which keeps the spec rule that a refused search creates no file for an unknown store id.
- The group limit of 100 and the budget of 200 in `src/memory/query.ts` stay, because they refuse cheaply and bound the translator's own recursion before the engine is involved.

## Preserved behavior

1. A query nested past 100 groups is refused with `nested too deeply` and does not overflow the stack. It must not reach the engine probe. Pinned by `refuses a query nested past the depth limit instead of overflowing the stack` in `src/memory/query.test.ts`.
2. A chain of 200 negations still searches without error. It must not be refused by the probe. Pinned by the 200-negation case in the `parseMemoryQuery against FTS5` describe in `src/memory/query.test.ts`.
3. A search for a well-formed id with no store file creates the store and returns `[]`. The probe must not stop that. Pinned by `creates the store and returns [] for a well-formed id with no store file` in `src/memory/search.test.ts`.
4. An unbalanced quote or empty query is refused before any store opens. The probe must not run for them. Pinned by `refuses an unbalanced quote and creates no store file` in `src/memory/search.test.ts`.

## Assumptions

1. The engine reports its parser-stack exhaustion as `fts5: parser stack overflow` and its depth limit as `fts5 expression tree is too large (maximum depth 256)`. Anchor: reproduced with a probe through `node:sqlite`, and `product/plans/complete/refuse-deep-negation-chain-in-memory-search.md` records the second message.
2. The throw happens when the match statement is stepped, not when the schema is created, so a probe against an empty table detects it. Anchor: reproduced with `.all(match)` on an empty `records_fts`.
3. `createMemorySchema` runs on a plain in-memory connection. Anchor: `src/memory/schema.ts:44` `export function createMemorySchema(database: DatabaseSync): void`.

## Existing functionality

1. The schema builder that yields the real `records_fts` shape. Anchor: `src/memory/schema.ts:44` `createMemorySchema`.
2. The refusal text builder. Anchor: `src/memory/search.ts:10` `function refusal(problem: string): ToolResult`.
3. The store-opening wrapper that the probe must run before. Anchor: `src/memory/search.ts:22` `withMemoryStore(request.memory, false`.
4. The real-engine test pattern. Anchor: `src/memory/query.test.ts:164` `describe('parseMemoryQuery against FTS5'`.

## Implementation steps

Add `src/memory/probe.ts` exporting `matchExceedsEngineDepth(match)` that opens an in-memory `DatabaseSync`, calls `createMemorySchema`, runs the match against `records_fts`, returns true when the thrown message is a nesting error, rethrows any other error, and always closes the database. In `src/memory/search.ts`, call it after `parseMemoryQuery` succeeds and return `refusal('nested too deeply')` when it reports true, before `withMemoryStore` is called. Update the depth paragraph under Search queries in `product/specs/agent-memory.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. A refused query surfaces through the existing `Invalid memory search: nested too deeply` error.

## Tests

In `src/memory/search.test.ts`, real-engine cases under the refusals describe: 99 and 100 opening parentheses around one word, `(a OR b AND ` repeated 30 times and closed, and `a NOT (` repeated 40 times and closed each assert the exact refusal text and that no file exists at `memoryStorePath` (requirements 1 and 2). A case with 97 nested parentheses and a 200-negation chain against a store with a record asserts the hit is returned (requirement 4). In `src/memory/probe.test.ts`, cases cover a depth-failing match returning true (requirement 1), a plain match returning false, a non-nesting engine error (an unbalanced FTS5 expression passed directly) rethrown unchanged (requirement 5), and the message test for `expression tree is too large` (requirement 6) through an exported message predicate. Existing `query.test.ts` and `search.test.ts` cases stay untouched.

## Out of scope

- Changing `src/memory/query.ts`, its constants, or the length limit.
- Predicting the engine's stack use in the translator.
- Editing user or developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: in a scratch script, call `searchMemory` with a memory id that has no store file and a query of 99 opening parentheses around `a` closed by 99 closing ones, and confirm the result is `Invalid memory search: nested too deeply. Example: "exact phrase" OR prefix* AND NOT term` with `isError` true and no file at `memoryStorePath(id)`. Before the change the same call threw `fts5: parser stack overflow`; a failure after it shows as that engine text or as a created store file.
