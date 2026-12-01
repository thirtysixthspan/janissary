# Assert FTS5 row matches for the translated boolean operators

**Complexity: 2/10** — 0 production lines added, 0 files edited, 6 requirements, 4 scenarios, 0 new units, all test and spec work (p=3.54)

## Goal

The `parseMemoryQuery against FTS5` case in `src/memory/query.test.ts` only checks that a handful of translated queries do not throw in FTS5. A precedence mistake in the AND, OR, and NOT translation would return the wrong memories while every test stayed green, and this translator is the path every memory search uses. This plan makes that case assert the exact rows FTS5 returns for the translated boolean operators, so the grouping the translator encodes is checked against real matches.

## Requirements

1. The translation of `alpha OR beta AND gamma` returns exactly the rows that `alpha OR (beta AND gamma)` matches, which is rowids 1, 6, 8, and 9, and not the rows that `(alpha OR beta) AND gamma` matches, which are rowids 8 and 9.
2. The translation of `alpha OR beta NOT gamma` returns exactly rowids 1, 6, 7, and 8, the rows that `alpha OR (beta NOT gamma)` matches, and not rowids 1, 6, 7, which `(alpha OR beta) NOT gamma` matches.
3. The translation of `alpha AND NOT beta` returns exactly rowids 6 and 8, the rows that hold `alpha` and not `beta`, and not rowids 1, 6, and 8 that an `alpha` reading with the `NOT` dropped would return.
4. The translation of `alpha beta` returns exactly rowid 1, the one row holding both words, and not rowids 1, 6, 7, 8, and 9 that an `OR` reading would return.
5. The case name describes row matching, for example "matches the rows FTS5 returns for translated boolean operators", and no longer describes only the absence of a syntax error.
6. The `translates` table keeps every existing expected translation string unchanged.

## Design decisions

- The four new fixture rows (`alpha`, `beta`, `alpha gamma`, `beta gamma`) are appended to the existing `docs` table in the same `INSERT`, so they receive rowids 6 to 9 and leave the existing rowids 1 to 5 unchanged. This follows the proposal's request for one row per reading. See Assumptions 3.
- The existing row `alpha beta` (rowid 1) serves as the row holding both words for requirement 4, so no fixture is added for it.
- The row-match statement adds `ORDER BY rowid` so each expected list is a stable ordering rather than an order the engine happens to return. See Assumptions 4.
- Each expected list was computed from the two candidate groupings and confirmed against FTS5 before being written. Both groupings return different row sets for requirements 1 and 2.
- The existing non-throwing loop stays in the renamed case, because it covers queries the new assertions do not.
- The precedence the tests pin (NOT binds tightest, then AND, then OR, as FTS5 applies it to the translator's output) is user-visible search behavior, so the spec gains one paragraph that states it. See Assumptions 5.

## Preserved behavior

1. The `translates` table keeps every expected translation string. Negative: no translation string in that table changes, and no entry is removed. Pinning test: `translates "a OR b AND c"`.
2. Existing rowid assertions keep their results after the new rows are appended. Negative: the new rows add no match to the existing `alpha - beta` assertion, so it still returns `[1]`, and do not add a match to `"exact phrase"*`, so it still returns `[5]`. Pinning test: the renamed case itself, through its existing `alpha - beta` assertion.

## Assumptions

1. FTS5 treats `NOT` as binding tighter than `AND`, and `AND` tighter than `OR`. This is anchored to `src/memory/query.ts:41` `operands.join(' OR ')` and `src/memory/query.ts:50` `` `${text} AND ${parseNot(cursor)}` ``, which emit the translator's output this grouping relies on, and confirmed by a probe of `node:sqlite` against the fixture rows, which returned `1,6,8,9` for `"alpha" OR "beta" AND "gamma"` and `8,9` for `("alpha" OR "beta") AND "gamma"`.
2. The translator emits `NOT` binding tighter than `OR`, so `a OR b AND NOT c` becomes `"a" OR "b" NOT "c"`. This is anchored to `src/memory/query.ts:55` `function parseNot(cursor: Cursor, left?: string)` and the `translates` row `'a OR b AND NOT c'` at `src/memory/query.test.ts:24`.
3. The `docs` table fixture is `CREATE VIRTUAL TABLE docs USING fts5(body)` at `src/memory/query.test.ts:105`, and an `INSERT` with multiple `VALUES` tuples assigns rowids in tuple order, so appended tuples receive rowids 6 to 9.
4. FTS5 returns MATCH results in rowid order for these queries, as the probe showed, and `ORDER BY rowid` makes that explicit. This is anchored to `src/memory/query.test.ts:109` `const statement = db.prepare('SELECT rowid FROM docs WHERE docs MATCH ?');`.
5. The spec at `product/specs/agent-memory.md:7` describes the operators but not their precedence, so the precedence statement is a new paragraph and is not a restatement of existing text.

## Existing functionality

1. The `translate` helper at `src/memory/query.test.ts:5` `function translate(query: string): string` already turns a query into its FTS5 `MATCH` string, so each new assertion reuses it.
2. The `rowids` helper at `src/memory/query.test.ts:110` `const rowids = (match: string) => statement.all(match).map((row) => row.rowid)` already maps a MATCH to a rowid list, so each new assertion reuses it.
3. The existing `expect(rowids(...)).toEqual([...])` assertions at `src/memory/query.test.ts:114` and `src/memory/query.test.ts:115` are the pattern the new assertions follow.

## Implementation steps

1. In `src/memory/query.test.ts`, change the case name of `describe('parseMemoryQuery against FTS5')`'s `it` to describe row matching, and append the four fixture tuples `('alpha'), ('beta'), ('alpha gamma'), ('beta gamma')` to the existing `INSERT` so they become rowids 6 to 9.
2. Add `ORDER BY rowid` to the `statement` `SELECT` so every rowid list is ordered.
3. Keep the existing non-throwing loop. After the existing `alpha - beta` and `"exact phrase"*` assertions, add the four row assertions: `alpha OR beta AND gamma` returns `[1, 6, 8, 9]`, `alpha OR beta NOT gamma` returns `[1, 6, 7, 8]`, `alpha AND NOT beta` returns `[6, 8]`, and `alpha beta` returns `[1]`, each through `translate` and `rowids`.
4. Edit `product/specs/agent-memory.md` in the `## Search queries` section, after the paragraph about parentheses, with one paragraph stating that without parentheses `NOT` binds tightest, then `AND`, then `OR`, with a single example such as `a OR b AND c` finding `a`, or a record holding both `b` and `c`.
5. Run `$janissary/scripts/run.mjs check-diff` after the test change and again after the spec change. It must be green.

No production code changes. `src/memory/query.ts` and `src/memory/query-tokens.ts` stay as they are.

## UI design

No user interface surface changes. The feature adds no screen, command, or key binding.

## Tests

Every test lives in `src/memory/query.test.ts`, in the existing `parseMemoryQuery against FTS5` case.

- Requirement 1: `alpha OR beta AND gamma` returns rowids `[1, 6, 8, 9]`.
- Requirement 2: `alpha OR beta NOT gamma` returns rowids `[1, 6, 7, 8]`.
- Requirement 3: `alpha AND NOT beta` returns rowids `[6, 8]`.
- Requirement 4: `alpha beta` returns rowids `[1]`.
- Requirement 5: the case name is checked by reading the file, since no test asserts a title.
- Requirement 6: the existing `translates` table runs unchanged and is the pinning test in Preserved behavior.

The existing `alpha - beta` (`[1]`) and `"exact phrase"*` (`[5]`) assertions keep running and pin Preserved behavior entry 2.

## Out of scope

- No change to the translator, the tokenizer, or any production file.
- No change to the `translates` table or the refusal tests.
- No new grammar, no new operator, and no change to how a NOT with no left operand is refused.
- The spec change documents only the precedence the tests pin, and adds no other query behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It must pass with the four new row assertions in place.

Manual reading-based check: open `src/memory/query.test.ts` and confirm that the `INSERT` ends with `('alpha'), ('beta'), ('alpha gamma'), ('beta gamma')`, that the statement reads `ORDER BY rowid`, and that the four expected lists are `[1, 6, 8, 9]`, `[1, 6, 7, 8]`, `[6, 8]`, and `[1]`. Then open `product/specs/agent-memory.md` and confirm the precedence paragraph sits under `## Search queries`. A wrong change shows up as either a missing fixture tuple, which turns the first assertion into `[1, 6, 8]`, or an expected list that matches the other grouping, `[8, 9]` or `[1, 6, 7]`, which means the assertion no longer separates the two readings.
