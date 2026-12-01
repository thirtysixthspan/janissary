# Read a minus before a quoted phrase as NOT

**Complexity: 3/10** — ~14 added lines, 1 file, 7 requirements, 8 scenarios (p=4.76)

## Goal

A minus written directly before a quoted phrase is dropped as punctuation today, so `alpha -"beta"` translates to `"alpha" AND "beta"` and returns the rows holding `beta`. The same minus before a word, as in `alpha -beta`, excludes those rows. This plan makes a minus that opens a token read as `NOT` for the phrase after it, so an agent that writes `-"term"` to drop a phrase gets back the rows without it. The change stays inside the memory query tokenizer and its tests and spec.

## Requirements

1. A `-` written directly before a quoted phrase that opens a token reads as `NOT` for that phrase, so `alpha -"beta"` translates to `"alpha" NOT "beta"` and finds the same rows as `alpha AND NOT beta`. (Source: the work item "read a minus written directly before a quoted phrase as NOT, as it already is before a word".)
2. A `-` opens a token when it is the first character of the query.
3. A `-` opens a token when the nearest whitespace or closing quote before it is followed only by opening parentheses up to the `-`, so `alpha (-"beta"` and `"x"-"beta"` each read the minus as `NOT`.
4. A `-` inside a word run does not open a token, so `alpha-"beta"` translates to `"alpha-" AND "beta"`, keeping `alpha-` as a word and `"beta"` positive.
5. A minus before a quoted phrase that holds no letter or digit is dropped together with the phrase, so `alpha -"&"` translates to `"alpha"` and the minus adds no operator.
6. A minus before a quoted phrase with no operand before it is refused with `dangling operator`, so the query `-"beta"` is refused with `dangling operator`, the same as `-beta`.
7. A spaced minus, as in `alpha - "beta"`, is a lone `-` that is dropped, so the query searches for `alpha` and `beta` together and finds the same rows as `alpha AND beta`.

## Design decisions

- The quote branch of `tokenizeMemoryQuery` decides the minus by the same token-start rule that `wordTokens` applies to a word run, so a minus before a phrase and a minus before a word read the same way. See Assumptions 1 and 2.
- The token start is measured from the start of the current run, which begins at the query start, after whitespace, or after a quoted phrase, not from the previous character alone. This extends the proposal's list of starts (query start, whitespace, `(`) with the closing quote, because `"x"-beta` already reads as `NOT beta` through the word run that begins after the quote (Assumption 3). Without it, `"x"-"beta"` would keep the bug the work item describes for the phrase form only.
- A phrase that is dropped for holding no letter or digit pushes neither the `NOT` nor the phrase, so the minus disappears with it, as a lone `-` does for a word (Assumption 1).

## Preserved behavior

1. A minus before a word still reads as `NOT`, so `alpha -beta` still excludes `beta`. Negative assertion: `alpha -beta` must not translate to an AND of both words. Test: `translates "alpha -beta"` in `src/memory/query.test.ts`.
2. A spaced minus still reads as a dropped lone `-`, so `a - b` still translates to an AND of both words and must not translate to a `NOT`. Test: `translates "a - b"` in `src/memory/query.test.ts`.
3. A phrase with no letter or digit is still dropped, so `alpha "&"` still translates to `"alpha"` and must not refuse the query. Test: `translates "alpha \"&\""` in `src/memory/query.test.ts`.
4. A minus with no operand before it is still refused, so `-beta` still refuses with `dangling operator` and must not translate. Test: `reports a dangling operator or an empty group` in `src/memory/query.test.ts`.

## Assumptions

1. `src/memory/query-tokens.ts:83-88` (`wordTokens`) reads a run that starts with `-` and holds a letter or number as `NOT` followed by the word, using `const minus = run.startsWith('-') && TERM_CHARACTER.test(run);`, and drops a run with no letter or number, so a lone `-` yields no token.
2. `src/memory/query-tokens.ts:26` (`const WORD_BREAK = /[\s"]/;`) and `src/memory/query-tokens.ts:45` (`index = close + (prefix ? 2 : 1);`) mean a word run starts at the query start, after whitespace, or after a quoted phrase, and ends at whitespace or a quote.
3. `"x"-beta` already translates to `"x" NOT "beta"`, because the run `-beta` after the closing quote is read by `wordTokens` as a minus run. The existing row `alpha -beta` shows only the whitespace case, and the closing-quote case rests on the same word-run path at `src/memory/query-tokens.ts:48`, `tokens.push(...runTokens(query.slice(index, end)));`.

## Existing functionality

1. `src/memory/query-tokens.ts:25` `const NOT: MemoryToken = { kind: 'operator', name: 'NOT' };` is the token to push before the phrase.
2. `src/memory/query-tokens.ts:28` `const TERM_CHARACTER = /[\p{L}\p{N}]/u;` is the letter-or-number predicate that decides whether a phrase is kept.
3. `src/memory/query-tokens.ts:111-114` `function phraseToken(text: string, prefix: boolean)` already drops a non-empty phrase with no `TERM_CHARACTER`, so the dropped-phrase rule needs no new predicate.
4. `src/memory/query-tokens.ts:83-88` `function wordTokens(run: string)` already implements the minus-before-word rule that this plan mirrors.

## Implementation steps

All changes land in one step, so one commit leaves the tree green. Run `$janissary/scripts/run.mjs check-diff` after the step.

1. In `src/memory/query-tokens.ts`, `tokenizeMemoryQuery` tracks a `runStart` index. It is set to `0` at the start, to the index after each skipped whitespace character, and to the index after each quoted phrase, including a phrase with a `*` suffix.
2. A new function in `src/memory/query-tokens.ts`, named for its job (it reports whether the `-` directly before a quote opens its run), takes the query, `runStart`, and the quote index. It returns true when the character before the quote is `-`, that minus sits at or after `runStart`, and the text from `runStart` up to the minus holds only `(` characters. It carries a short doc comment in the same style as `wordTokens`.
3. In the quote branch, when `phraseToken` returns a token, the branch pushes `NOT` first when the new function returns true, then pushes the phrase token. When `phraseToken` returns undefined, nothing is pushed.
4. No change is made to `phraseToken`, `wordTokens`, `wordToken`, or `src/memory/query.ts`.
5. The file stays well under the 200-line `max-lines` limit, so no new module is needed.

## User interface

None found. The query language is not yet reachable from a UI.

## Tests

In `src/memory/query.test.ts`, following the existing `translates` table and the `FTS5` describe block.

1. Requirement 1: add the `translates` row `alpha -"beta"` with output `"alpha" NOT "beta"`.
2. Requirement 5: add the `translates` row `alpha -"&"` with output `"alpha"`.
3. Requirement 3: add the `translates` row `"x"-"beta"` with output `"x" NOT "beta"`, which covers a minus after a closing quote.
4. Requirement 4: add the `translates` row `alpha-"beta"` with output `"alpha-" AND "beta"`.
5. Requirements 2, 3, and 6: add `-"beta"` and `alpha (-"beta")` to the refusals block that expects `dangling operator`, beside `-beta`. The second query is refused because the `(` group opens with `NOT`, the same as `alpha (-beta)`.
6. Requirement 1 against FTS5: in the `FTS5` test, assert that `rowids(translate('alpha -"beta"'))` equals `rowids(translate('alpha AND NOT beta'))`, which is `[6, 8]` for the existing fixture.
7. Requirement 7: in the same FTS5 test, assert that `rowids(translate('alpha - "beta"'))` equals `[1]`, the rows of `alpha AND beta`.

## Out of scope

- An empty `""` phrase, which the second backlog entry covers. It keeps its current `empty query` behavior here.
- The `startsPart` doc comment, which the third backlog entry covers.
- Double minus before a quote, as in `alpha --"beta"`, which stays a positive phrase, because the run `--` does not start with a single minus that opens a token.
- Any change to `wordTokens`, `wordToken`, or the spaced-minus rule.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`. The agent-memory spec under `product/specs/` is updated because the query rule changes.
- Any help page, since the memory command has no help page yet.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no lint, typecheck, or test regression.
2. Manual check: run `npx tsx -e` against the parser and an in-memory FTS5 table, as in the test file, and confirm `alpha -"beta"` returns the row ids `[6, 8]`, the same as `alpha AND NOT beta`, and that `alpha -"&"` translates to `"alpha"`. A failure looks like `alpha -"beta"` returning `[1]`, the rows of `alpha AND "beta"`, or a `dangling operator` refusal for `alpha -"beta"`.
