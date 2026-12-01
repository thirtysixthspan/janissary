# Pin the memory record store's malformed-row guards and give a corrupt references column the same descriptive error

**Complexity: 4/10** — ~6 added production lines, 1 file, 11 requirements, 11 scenarios (p=4.97)

## Goal

The record reader in `src/memory/records.ts` refuses a stored row whose columns have the wrong type, with an error that names the column. None of those guards has a test, and the references column does not follow the pattern: a value that is not valid JSON escapes as the parser's raw `SyntaxError` instead of `A stored record has malformed references.`. The memory directory is meant to be opened in an SQL browser, so a damaged or hand-edited row is a real input, and `get` and `search` should fail on it with one clear message. This change makes the references column fail the same way as its siblings and adds tests that pin every guard a stored row can reach.

## Requirements

1. A stored references value that is not valid JSON makes `getRecord` throw `A stored record has malformed references.`.
2. The same value makes `searchRecords` throw `A stored record has malformed references.`.
3. A stored references value that is valid JSON but not an array makes both functions throw that message.
4. A stored references array holding a non-string makes both functions throw that message.
5. A stored references column that is not text makes both functions throw that message.
6. A stored title that is not text makes `getRecord` throw `A stored record has a malformed title.`.
7. A stored content that is not text makes `getRecord` throw `A stored record has a malformed content.`.
8. A stored created timestamp that is not text makes `getRecord` throw `A stored record has a malformed created.`.
9. A stored updated timestamp that is not text makes `getRecord` throw `A stored record has a malformed updated.`.
10. A stored title that is not text makes `searchRecords` throw `A stored record has a malformed title.`.
11. A stored updated timestamp that is not text makes `searchRecords` throw `A stored record has a malformed updated.`.

## Design decisions

- `JSON.parse` moves into a small `parseJson` helper whose try/catch returns `undefined`, so `parseRefs` rejects a parse failure through its existing malformed-references check and every references failure shares one message and one code path. The helper keeps `parseRefs` at one branch point. The exported functions and their signatures do not change.
- The tests corrupt a row by writing it directly through `handle.database` after adding a valid record through `insertRecord`. The `records_au` update trigger keeps the full-text index consistent, so the corrupted row is still found by `searchRecords`.
- A non-text value is stored as a `Uint8Array`, which SQLite keeps as a BLOB. This corrects the proposal's example: the columns are declared `TEXT`, which gives them text affinity, so an integer written to `title` is converted to the text `'5'` and `requireString` accepts it. A BLOB is never converted. A manual run of the real schema confirmed that a BLOB in `title`, `created`, `updated`, or `refs` is stored as a blob, reads back as a `Uint8Array`, and still joins into the search result.
- A BLOB in `content` is covered through `getRecord` only. The index then holds a blob, so `searchRecords` simply finds no row for it, and that path asserts nothing about the guard.
- The `id` guard in `searchRecords` and the `snippet` guard are not reachable from a real store. `records.id` is an `INTEGER PRIMARY KEY` that SQLite always returns as a number, and `snippet()` always returns text from a `NOT NULL` content column. They stay in the code as defensive type narrowing and get no test.
- All new tests go in `src/memory/records.test.ts`, which is exempt from the 200-line limit, reusing its `add`, `read`, `write`, and `search` helpers.

## Preserved behavior

1. A valid row reads back with its title, content, refs, created, and updated, and without an id. It must not gain or lose a key. Pinned by `round-trips title, content, and refs without an id key` in `src/memory/records.test.ts`.
2. A search hit carries exactly id, title, refs, updated, and snippet. It must not carry content. Pinned by `returns hits with exactly the five keys and no content` in `src/memory/records.test.ts`.
3. A missing id reads as `undefined`. It must not throw. Pinned by `returns undefined for a missing id` in `src/memory/records.test.ts`.

## Assumptions

1. The references column is the only one parsed rather than type-checked, so it is the only one that can leak a raw parser error. Anchored at `src/memory/records.ts:53` `const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : undefined;`.
2. An existing row may be updated directly without breaking the index, because the update trigger deletes the old entry and inserts the new one. Anchored at `src/memory/schema.ts:35` `CREATE TRIGGER IF NOT EXISTS records_au AFTER UPDATE ON records BEGIN`.
3. The `title`, `content`, `created`, and `updated` columns have text affinity, so only a BLOB survives as a non-string. Anchored at `src/memory/schema.ts:5` `title TEXT NOT NULL,`.
4. `node:sqlite` returns a BLOB as a `Uint8Array`, so `typeof` is `'object'` and the string guards reject it. Anchored at `src/memory/records.ts:59` `if (typeof value !== 'string') throw new Error(`A stored record has a malformed ${column}.`);`.

## Existing functionality

1. The sibling guard that names the column. `src/memory/records.ts:58` `function requireString(value: unknown, column: string): string`.
2. The existing malformed-references message and array check. `src/memory/records.ts:54` `throw new Error('A stored record has malformed references.')`.
3. The test helpers and fixtures. `src/memory/records.test.ts:41` `function add(overrides: Partial<NewRecord> = {}): number`.
4. The row inspector that reads the raw row. `src/memory/records.test.ts:49` `function rowOf(id: number)`.

## Implementation steps

In `src/memory/records.ts`, add a `parseJson` helper that returns `undefined` when its input is not text or does not parse, and have `parseRefs` call it, leaving the array-of-strings check and its message as they are. Then, in `src/memory/records.test.ts`, add one describe block for the malformed-row guards with a small helper that adds a valid record, overwrites one column of its row with a given value, and returns the id. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change has no user-visible surface beyond the error message text.

## Tests

In `src/memory/records.test.ts`, a describe block `malformed stored rows`:

1. Requirements 1 to 4: a table of references values (`'not json'`, `'{}'`, `'[1]'`) that asserts both `getRecord` and `searchRecords` throw `A stored record has malformed references.`.
2. Requirement 5: a BLOB in `refs` makes both functions throw the same message.
3. Requirements 6 to 9: a BLOB in each of `title`, `content`, `created`, and `updated` makes `getRecord` throw that column's malformed message.
4. Requirements 10 and 11: a BLOB in `title` and in `updated` makes `searchRecords` throw that column's malformed message.
5. A valid record in the same store still reads and searches normally after the guards are added, covered by the existing tests listed under Preserved behavior.

## Out of scope

The `id` and `snippet` guards, the schema, the other record functions, and the callers of `getRecord` and `searchRecords` stay unchanged. Mapping the error to a clean refusal at the command layer is not part of this change. The AUTOINCREMENT entry in the pull request backlog is a separate item.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the server tests pass. Then run `npx vitest run src/memory/records.test.ts --project server` and confirm the new `malformed stored rows` block passes. To see the fix itself, temporarily revert the try/catch in `parseRefs`: the non-JSON references case must then fail with a `SyntaxError` instead of the malformed-references message, and nothing else in the block should change.
