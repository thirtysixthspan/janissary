# Run the quoted-punctuation memory query assertion through the translator

**Complexity: 1/10** — 0 production lines added, 0 files edited, 2 requirements, 2 scenarios (p=2.76)

## Goal

The FTS5 case in `src/memory/query.test.ts` checks the lone quoted punctuation-only phrase `"-"` by running the raw string through FTS5 with `rowids('"-"')`. That result comes from FTS5 alone, so the test would still pass if the translator stopped dropping the phrase. This plan replaces that raw check with assertions over the translator's own output, so the drop rule the memory search spec describes is pinned where it is implemented. The change is test-only and protects the search behavior against a silent regression.

## Requirements

1. A quoted phrase with no Unicode letter or number, such as `"-"`, is dropped from the query, so `parseMemoryQuery('"-"')` returns `{ error: 'empty query' }`. The spec at `product/specs/agent-memory.md:15` reads "A word or quoted phrase with no letter or digit, such as `-`, `*`, or `"&"`, is dropped from the query before the search runs."
2. A query whose only other word is a quoted punctuation-only phrase searches for that word alone, so the rows matched by `alpha "-"` equal the rows matched by `alpha`. The spec reads "`alpha "&"` searches for `alpha`."

## Design decisions

- The assertions run the translator's output through FTS5 (`translate(...)` into `rowids`) and call `parseMemoryQuery` directly, so a translator change that keeps the phrase fails the test. This follows the Existing functionality helpers, not a raw MATCH string.
- The fix changes only the test file. The translator already drops the phrase (see Assumptions 1 and 2), so no production code moves.
- The work item's Proposal says the current code keeps the phrase and that `alpha "-"` would fail today. Assumption 1 shows that premise is false, so the new assertions pass on the current code and guard against a future regression instead of failing now.

## Preserved behavior

1. The translator drops a quoted phrase with no letter or digit, so `alpha "&"` translates to `"alpha"` and the query keeps only the other word. Negative assertion: the dropped phrase must not appear as a `"&"` term in the translated MATCH string, and the query must not be refused. Existing test that pins it: the `translates %j` case with the `alpha "&"` row in `src/memory/query.test.ts`.
2. A query whose words hold no letter or digit, including a quoted `"&"`, is refused as `empty query` and never emits a match. Negative assertion: such a query must not produce a `match` result. Existing test that pins it: "refuses a query whose words hold no letter or digit" in `src/memory/query.test.ts`.

## Assumptions

1. The tokenizer drops a non-empty quoted phrase with no Unicode letter or number, because `phraseToken` returns `undefined` when `TERM_CHARACTER` finds none. Anchored at `src/memory/query-tokens.ts:111-112`, quoting `if (text !== '' && !TERM_CHARACTER.test(text)) return undefined;`.
2. `parseMemoryQuery` refuses a query whose token list is empty as `empty query`. Anchored at `src/memory/query.ts:24`, quoting `if (tokenized.tokens.length === 0) return { error: 'empty query' };`.
3. Because of Assumptions 1 and 2, `parseMemoryQuery('"-"')` yields `{ error: 'empty query' }` and `translate('alpha "-"')` yields `"alpha"` today. The work item's claim that the phrase is kept, so that `alpha "-"` returns no rows, does not hold for the current code.

## Existing functionality

1. `parseMemoryQuery` exported from `src/memory/query.ts:20`, quoting `export function parseMemoryQuery(query: string | undefined)`, is the translator the new assertion calls.
2. The `translate` helper in `src/memory/query.test.ts:5-9`, quoting `function translate(query: string): string`, unwraps a successful translation to its MATCH string.
3. The `rowids` closure in `src/memory/query.test.ts:115`, quoting `const rowids = (match: string) => statement.all(match).map((row) => row.rowid);`, runs a MATCH string against the in-memory FTS5 table.

## Implementation steps

1. In `src/memory/query.test.ts`, inside the `parseMemoryQuery against FTS5` case, replace the line `expect(rowids('"-"')).toEqual([]);` at line 126 with two assertions: `expect(parseMemoryQuery('"-"')).toEqual({ error: 'empty query' });` and `expect(rowids(translate('alpha "-"'))).toEqual(rowids(translate('alpha')));`. Leave every other assertion in that case unchanged.
2. Run `$janissary/scripts/run.mjs check-diff` after the edit. It is the only build command for this step and must be green before the change is committed.

No production file changes. No new module is created.

## UI design

None. The change touches no user interface.

## Tests

- In the `parseMemoryQuery against FTS5` case of `src/memory/query.test.ts`, one assertion covers Requirement 1: `parseMemoryQuery('"-"')` equals `{ error: 'empty query' }`.
- The same case covers Requirement 2: the rows of `translate('alpha "-"')` equal the rows of `translate('alpha')` in the FTS5 table, which the case builds from the fixture rows in that test.
- The existing translation and refusal tests named under Preserved behavior keep passing unchanged.

## Out of scope

- Any change to `src/memory/query-tokens.ts` or `src/memory/query.ts`. The translator already behaves as the spec describes.
- Any change to `product/specs/agent-memory.md`. The behavior is unchanged, so the spec already matches.
- The second pull-request backlog entry, the combining-mark identifier test in `src/memory/identifiers.test.ts`, which is handled by a separate run.
- Help and user documentation, which are not affected.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass, which proves there is no lint, typecheck, or test regression in `src/memory/query.test.ts`.
2. Reading check: open `src/memory/query.test.ts` at the `parseMemoryQuery against FTS5` case and confirm that no `rowids('"-"')` call remains, and that the two new assertions described in Implementation step 1 are present. A reader should also confirm in `src/memory/query-tokens.ts:111-112` that a punctuation-only quoted phrase still returns `undefined`. If the raw `rowids('"-"')` assertion is still present, or if the new assertions are not in that case, the change was not made correctly.
