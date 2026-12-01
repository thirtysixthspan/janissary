# Prove the creation-time insert is part of the first-open transaction in the memory store tests

**Complexity: 1/10** — no production code, 0 files edited, 4 requirements, 2 scenarios (p=3.12)

## Goal

The agent memory spec says the first open of a store creates the schema and records the creation time in one transaction, so a failed first open leaves no half-built schema. The test named "rolls back the schema and the creation time when the first open fails after creating the schema" forces its failure inside the schema creation call, which runs before the creation-time insert, so the insert never executes in the failing run. A later change that commits the schema and then inserts the creation time separately would leave a store with a schema and no creation-time row, which drops the store from the memory list, with every test still green. This change adds a test that fails the creation-time insert itself, and renames the existing test so its title says what it proves. It changes no production code.

## Requirements

1. When the creation-time insert throws during the first open, after the schema statements have run, the open rethrows that error.
2. After that failed first open, a fresh raw connection to the same file finds no entries in the schema catalog.
3. A following open of the same store id succeeds and holds exactly one meta row.
4. The existing schema-failure test keeps its setup and assertions and its title says it covers a failure during schema creation.

## Design decisions

- The insert failure is forced by a vitest spy on `Date.prototype.toISOString` that throws once, because `ensureSchema` in `src/memory/store.ts` builds the insert argument with `new Date().toISOString()` after `createMemorySchema` has returned. This is deterministic and does not depend on the wording of any SQLite error. See assumption 1.
- The spy is restored by the file's existing `vi.restoreAllMocks()` in `afterEach`, so it cannot leak into other tests.
- The spy is installed immediately before the open and the thrown error is the test's own error object, so the test asserts the open rethrows that exact error, which shows the failure happened at the insert and not elsewhere.
- The assertions use observable state (the schema catalog and the meta rows) like the existing schema-failure test, so only a rollback that covers the insert's transaction as well as the schema can satisfy them.

## Preserved behavior

1. A first open creates the schema and one meta row with an ISO 8601 UTC creation time. It must not leave a file without a meta row. Pinned by `writes one meta row with an ISO 8601 UTC creation time` in `src/memory/store.test.ts`.
2. A failure during schema creation rolls the schema back. It must not leave tables in the file. Pinned by the existing schema-failure test, whose assertions stay as they are.

## Assumptions

1. `ensureSchema` evaluates `new Date().toISOString()` only after `createMemorySchema` returns and inside the same `runInTransaction` callback, and nothing in the open path before it calls `toISOString`. Anchored at `src/memory/store.ts:39` `handle.database.prepare('INSERT INTO meta (id, created) VALUES (1, ?)').run(new Date().toISOString());`.
2. A throw inside the callback rolls back the schema statements, since SQLite DDL is transactional. Anchored at `src/memory/store.ts:21` `handle.database.exec('ROLLBACK');`.

## Existing functionality

1. The test helpers `open`, `rows`, and the `projectDir` fixture at `src/memory/store.test.ts:37` `function open(id = ID)`.
2. The `afterEach` restore at `src/memory/store.test.ts:68` `vi.restoreAllMocks();`.
3. The existing test to rename at `src/memory/store.test.ts:156` `rolls back the schema and the creation time when the first open fails after creating the schema`.

## Implementation steps

Production code is unchanged. In `src/memory/store.test.ts`, rename the existing schema-failure test so its title says it covers a failure during schema creation, and add a second test after it in the `openMemoryStore` describe block that spies on `Date.prototype.toISOString` with a single throwing call and runs the assertions in the requirements. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change has no user-visible surface.

## Tests

In `src/memory/store.test.ts`:

1. Requirements 1 to 3: with the date's ISO string method set to throw once, the first open rethrows that error; a raw connection to the file finds an empty `sqlite_master`; a following open of the same id succeeds and holds exactly one meta row.
2. Requirement 4: the existing schema-failure test is renamed only.

## Out of scope

Production code in `store.ts` and `schema.ts`, every other existing test, and the spec text stay unchanged. The spec already states the single-transaction behavior, so no spec edit is needed.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: in `src/memory/store.ts`, temporarily move the creation-time insert out of the `runInTransaction` callback in `ensureSchema` (committing the schema first) and confirm the new test fails while the renamed schema-failure test still passes; then restore it.
