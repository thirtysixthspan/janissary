# Never reuse the id of a removed memory record

**Complexity: 2/10** — ~1 added line, 1 file, 3 requirements, 3 scenarios (p=3.52)

## Goal

The memory `records` table declares `id INTEGER PRIMARY KEY` without `AUTOINCREMENT`, so once `removeRecord` deletes the highest-numbered row the next `insertRecord` is given that same id. Agents sharing one store pass record ids to each other and keep them in notes, so a stale id that now names an unrelated record lets one agent's `get`, `update`, or `remove` silently read, overwrite, or delete another agent's memory. This change makes a removed record's id permanent so it is never given to a later record.

## Requirements

1. A record added after the highest-numbered record was removed receives an id greater than the removed record's id.
2. Looking up the removed record's id still finds no record after a later record is added.
3. Ids still ascend by one across consecutive inserts when nothing is removed.

## Design decisions

- The `records` table definition in `createMemorySchema` becomes `id INTEGER PRIMARY KEY AUTOINCREMENT`, so SQLite tracks the highest id ever issued in its `sqlite_sequence` table instead of reading the current maximum row.
- The full-text table and the three triggers key on `records.id` and need no change, and `createMemorySchema` stays the only place the schema is written.
- A store file created by an earlier build keeps its old table definition, because the schema is created only when the table is missing. Such a file keeps reusing ids; migrating it is out of scope.

## Preserved behavior

1. Inserted records receive ascending numeric ids. It must not skip or repeat an id when nothing is removed. Pinned by `returns ascending numeric ids` in `src/memory/records.test.ts`.
2. The schema creates the three triggers, the rank setting, and an index that finds inserted rows. It must not lose any of them. Pinned by `creates the three triggers by name` in `src/memory/schema.test.ts`.
3. A failed first open leaves no schema in the file. It must not leave a partial table. Pinned by the `sqlite_master` empty-list assertions in `src/memory/store.test.ts`.

## Assumptions

1. No existing test asserts the exact `CREATE TABLE` text or the full `sqlite_master` contents of a successfully created schema. Anchored at `src/memory/schema.test.ts:53` `WHERE type = 'trigger'`, which filters to triggers only.
2. The `sqlite_sequence` table SQLite adds for `AUTOINCREMENT` is created inside the same transaction as the schema, so a failed first open still leaves no table. Anchored at `src/memory/schema.ts:53` "whose caller has already opened a transaction".

## Existing functionality

1. The one place the schema is written at `src/memory/schema.ts:3` `const RECORDS_TABLE`.
2. The `removeRecord` describe block to extend at `src/memory/records.test.ts:154` `describe('removeRecord'`.
3. The `add` and `write` helpers at `src/memory/records.test.ts:38` `function add(` for inserting and removing within a transaction.

## Implementation steps

In `src/memory/schema.ts`, change the `RECORDS_TABLE` primary-key line to `id INTEGER PRIMARY KEY AUTOINCREMENT`. In `product/specs/agent-memory.md`, add one sentence to the store paragraph stating that a removed record's id is never given to a later record. Build command for the step: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change has no user-visible surface beyond the ids already shown.

## Tests

In `src/memory/records.test.ts`, in the `removeRecord` describe block:

1. Requirements 1 and 2: add two records, remove the second, add a third, and assert the third id is greater than the second id and that `getRecord` on the removed id is still `undefined`.
2. Requirement 3 is covered by the existing `returns ascending numeric ids`.

## Out of scope

Migrating a store file created by an earlier build, which keeps its old table definition until it is swept. Any change to the full-text table or triggers.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/memory/schema.ts` and confirm `RECORDS_TABLE` carries `AUTOINCREMENT`, and open a fresh store in a scratch script, add and remove the highest record, add another, and confirm the new id exceeds the removed one; before the change it equals it.
