# Drop an empty quoted phrase as a blank one is dropped

**Complexity: 2/10** — ~3 added production lines, 2 files, 4 requirements, 5 test scenarios (p=4.15)

## Goal

A memory query drops every quoted phrase that holds no Unicode letter or number, so one rule decides `"&"`, `" "`, and `""`. Today `""` is the one exception: it is kept so `phrase()` refuses the whole query, which makes `a ""` fail as `empty query` while `a " "` searches for `a`. This change removes the exception so the two forms agree. A query whose only term is `""` still ends in `empty query`, because no token is left.

## Requirements

1. A quoted phrase holding no Unicode letter or number, including the empty phrase `""`, yields no token and is dropped, as `"&"` is dropped. Source: the entry's Proposal, "drop an empty quoted phrase as a blank one is dropped".
2. The query `alpha ""` translates to `"alpha"`, as `alpha "&"` does.
3. The query `("")` is refused with `dangling operator`, as `("&")` is refused.
4. A query whose only term is `""` is refused with `empty query`, as a blank or missing query is. The entry's Proposal: "a query whose only term is `""` still ends in `empty query` because no token is left".
5. The `phrase()` function no longer carries a `text.trim() === ''` check, because no phrase token can reach it once requirement 1 holds.
6. The spec sentence in `product/specs/agent-memory.md` that describes dropped words and phrases names `""` as an example, so the spec covers the empty phrase.

## Design decisions

- One predicate, the one `wordToken` already uses (`TERM_CHARACTER`), decides whether a quoted phrase is kept. `phraseToken` drops a phrase by the same test a word run uses, so no phrase-specific exception remains.
- The `empty query` contract stays with `parseMemoryQuery`: it still returns `empty query` when tokenizing leaves no tokens (`src/memory/query.ts`, `tokens.length === 0`). The removed `phrase()` check was a second route to that refusal and is not needed.
- A minus before a dropped phrase does not emit `NOT`, because `phraseToken` returns no token and the `NOT` push in `tokenizeMemoryQuery` is inside the `phrase !== undefined` branch. This matches `alpha -"&"`, which already translates to `"alpha"`.

## Preserved behavior

1. A quoted phrase with no letter or digit such as `"&"` is dropped and never becomes a `&` phrase. Negative assertion: the query `alpha "&"` must not be refused and must not produce a phrase for `&`. Pinned by the `translates` table in `parseMemoryQuery translations` in `src/memory/query.test.ts`, row `alpha "&"`.
2. A query made only of a blank or empty quoted phrase still ends in `empty query`. Negative assertion: the query `""` must not produce a match. Pinned by `reports an empty query for a missing, blank, or empty phrase` in `src/memory/query.test.ts`.
3. A group whose only term is a dropped phrase is refused with `dangling operator`. Negative assertion: `("&")` must not translate to an empty group. Pinned by `refuses a query whose words hold no letter or digit` in `src/memory/query.test.ts`.
4. A minus before a dropped phrase does not read as `NOT`. Negative assertion: `alpha -"&"` must not translate to a `NOT` clause. Pinned by the `translates` table row `alpha -"&"` in `src/memory/query.test.ts`.

## Assumptions

1. `phraseToken` at `src/memory/query-tokens.ts:132` currently reads `if (text !== '' && !TERM_CHARACTER.test(text)) return undefined;`, so the empty phrase is the only phrase kept without a letter or number.
2. `phrase()` at `src/memory/query.ts:91` throws `QueryProblem('empty query')` on `text.trim() === ''`, and that throw is reached only by a phrase token whose text is blank, because `parsePrimary` calls `phrase()` only for tokens of kind `phrase`.
3. `wordToken` at `src/memory/query-tokens.ts:117` returns `undefined` for a run where `TERM_CHARACTER.test(text)` is false, so a word with no letter or number is already dropped.
4. `parseMemoryQuery` at `src/memory/query.ts:23` returns `{ error: 'empty query' }` when `tokenized.tokens.length === 0`, so a query with no tokens left is refused without `phrase()`.
5. No file outside `src/memory/query-tokens.ts`, `src/memory/query.ts`, and `src/memory/query.test.ts` calls `tokenizeMemoryQuery` or `parseMemoryQuery`, as a grep of `src/` and `web/src/` shows.

## Existing functionality

1. The `TERM_CHARACTER` regular expression, `const TERM_CHARACTER = /[\p{L}\p{N}]/u;` at `src/memory/query-tokens.ts:17`, is the letter-or-number test the phrase rule reuses.
2. The `wordToken` function, `function wordToken(text: string)` at `src/memory/query-tokens.ts:117`, already drops a run with no `TERM_CHARACTER`, and the new phrase rule matches it.
3. The `NOT` push guarded by `phrase !== undefined` in `tokenizeMemoryQuery`, `if (phrase !== undefined) {` at `src/memory/query-tokens.ts:43`, already keeps a dropped phrase from emitting a stray `NOT`.

## Implementation steps

1. In `src/memory/query-tokens.ts`, change `phraseToken` so it returns `undefined` whenever `TERM_CHARACTER` does not match the phrase text. Remove the `text !== ''` exception. Rewrite its doc comment so the sentence about `""` being kept is replaced by a sentence stating that `""` is dropped with `"&"` and `" "`. Keep the file under the 200-line limit (it is 142 lines today).
2. In `src/memory/query.ts`, remove the `text.trim() === ''` check and its `empty query` throw from `phrase()`. `phrase()` then returns the quoted text, with the `*` suffix for a prefix phrase, and nothing else.
3. Run `$janissary/scripts/run.mjs check-diff` after each step. Step 1 and step 2 are one behavior change, so check them together before the tests in the next section are added.
4. Update `product/specs/agent-memory.md` at the sentence beginning "A word or quoted phrase with no letter or digit" so the example list reads `-`, `*`, `"&"`, or `""`, and add that `alpha ""` searches for `alpha`. No other spec sentence changes.
5. Build command for every step: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change alters the query parser used by the agent memory tool and command, with no visible surface of its own.

## Tests

In `src/memory/query.test.ts`:

1. Add `['alpha ""', '"alpha"']` to the `translates %j` table of `parseMemoryQuery translations`, beside `['alpha "&"', '"alpha"']`. Covers requirement 2.
2. Add `expect(parseMemoryQuery('("")')).toEqual({ error: 'dangling operator' });` to the refusal test `refuses a query whose words hold no letter or digit`, beside the `("&")` assertion. Covers requirement 3.
3. Leave the `reports an empty query for a missing, blank, or empty phrase` assertions unchanged. The `'""'` row there already covers requirement 4 and must keep passing.

The FTS5 test `matches the rows FTS5 returns for translated boolean operators` in the same file is not changed.

## Out of scope

- The `startsPart` doc comment in `src/memory/identifiers.ts`, which is the second entry in `product/backlog/pull-request.md` and is handled by a separate run.
- A test pairing `alpha ""` with `alpha " "`. The proposal adds only the `alpha ""` row, so the pair is not pinned beyond that row.
- Any change to `wordToken`, `wordTokens`, the minus handling, or the `memory` command parser.
- User and developer documentation under `documentation/`, which `update-documentation.md` owns.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it is green.
2. Read `src/memory/query-tokens.ts` `phraseToken` and confirm it contains no `text !== ''` test and calls `TERM_CHARACTER.test(text)` only. A file that still keeps `""` would still contain that test, and the change was not made.
3. Read `src/memory/query.ts` `phrase()` and confirm it has no `trim()` check and no `empty query` throw. A file that still has either means requirement 5 was not made.
4. Run the vitest file `src/memory/query.test.ts` through `$janissary/scripts/run.mjs check-diff` and confirm the new `alpha ""` and `("")` rows appear and pass. The row `alpha ""` failing with `empty query` would show the phrase still throws.
