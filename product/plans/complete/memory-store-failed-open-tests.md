# Pin the failed-first-open rollback and the connection close in the memory store tests

**Complexity: 1/10** — no production code, 0 files edited, 4 requirements, 2 scenarios (p=3.12)

## Goal

The agent memory spec says the first open of a store creates the schema and the creation time in one transaction so a failed first open leaves no half-built schema, and a test is named "closes the connection and rethrows when the file is not a database". Neither claim is pinned: that test only asserts the open throws, and no test makes schema creation fail partway. A later change that moves the creation-time insert outside the transaction, or drops the close in the failure branch, would leave a store with a schema and no creation-time row, or a leaked connection, with every test still green. This change adds tests that pin both behaviors and changes no production code.

## Requirements

1. When schema creation throws during the first open, the open rethrows that error.
2. After that failed first open, a fresh connection to the same file finds no `records`, `meta`, or `records_fts` object in the schema catalog.
3. A following open of the same store id succeeds and leaves exactly one meta row.
4. When the open fails because the file is not a database, the connection the open created is closed exactly once.

## Design decisions

- The failure is forced by a vitest module mock of `./schema.js` whose `createMemorySchema` calls the real function first and then throws on a single call, so the tables genuinely exist inside the transaction before the failure and only a rollback can remove them. Every other call passes through to the real function.
- The assertions use observable state (the schema catalog and the meta rows) and never the text of a SQLite error, so they do not depend on a Node release's wording. The thrown error is the test's own error object.
- The close is proved by a spy on `DatabaseSync.prototype.close`, installed after the test's own setup connection is closed, because the connection the failed open creates is internal to `openMemoryStore` and the test cannot reach it any other way. The spy calls through, so the connection really closes.
- The existing test keeps its name and its setup and gains the close assertion; no other existing test changes.

## Preserved behavior

1. A first open creates the file with its schema and one meta row. It must not leave the file without a schema. Pinned by `writes one meta row with an ISO 8601 UTC creation time` in `src/memory/store.test.ts`.
2. A file that is not a database fails the open. It must not return a handle. Pinned by `closes the connection and rethrows when the file is not a database` in `src/memory/store.test.ts`.

## Assumptions

1. A failure inside the transaction rolls back the schema statements, since SQLite DDL is transactional. Anchored at `src/memory/store.ts:35` `runInTransaction(handle, true, () => {`, whose catch branch runs `ROLLBACK`.
2. `openMemoryStore` calls `createMemorySchema` through its import from `./schema.js`, so a module mock reaches it. Anchored at `src/memory/store.ts:6` `import { createMemorySchema, hasRecordsTable } from './schema.js';`.
3. Opening a file that is not a database throws at the first statement and goes through the close in the failure branch. Anchored at `src/memory/store.ts:62` `handle.database.close();`.

## Existing functionality

1. The test helpers `open`, `rows`, and the `projectDir` and `handles` fixtures at `src/memory/store.test.ts:21` `function open(id = ID)`.
2. The test to strengthen at `src/memory/store.test.ts:129` `closes the connection and rethrows when the file is not a database`.
3. The opener under test at `src/memory/store.ts:50` `export function openMemoryStore`.

## Implementation steps

Production code is unchanged. In `src/memory/store.test.ts`, add a hoisted holder and a `vi.mock('./schema.js', ...)` that keeps the real exports and wraps `createMemorySchema` so a test can make one call run the real function and then throw. Add the rollback test to the `openMemoryStore` describe block, and add the close assertion to the existing not-a-database test. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change has no user-visible surface.

## Tests

In `src/memory/store.test.ts`:

1. Requirements 1 to 3: with schema creation set to fail once after running, the first open rethrows the error; a raw connection to the file finds no `records`, `meta`, or `records_fts` entry in `sqlite_master`; a following open of the same id succeeds and holds exactly one meta row.
2. Requirement 4: with a spy on `DatabaseSync.prototype.close` installed after the setup connection is closed, opening the corrupted file throws and the spy was called once.

## Out of scope

Production code in `store.ts` and `schema.ts`, the spec text, and every other existing test stay unchanged. The spec already states both behaviors, so no spec edit is needed.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: in `src/memory/store.ts`, temporarily remove the `handle.database.close()` line in the failure branch and confirm the close test fails; temporarily replace the `runInTransaction` call in `ensureSchema` with a bare call of its callback and confirm the rollback test fails; then restore both.
