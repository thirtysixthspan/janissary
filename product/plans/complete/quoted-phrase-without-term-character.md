# Drop a quoted search phrase that holds no letter or digit

**Complexity: 3/10** — ~8 added lines, 1 file, 7 requirements, 7 scenarios, 1 new unit (p=4.60)

## Goal

A quoted phrase whose text holds no Unicode letter or number, such as `"&"`, is dropped from a memory search the way a bare word with no letter or number already is. Today the phrase is kept, FTS5 indexes no term for it, and every AND query it joins returns nothing with no error. After this change `alpha "&"` searches for `alpha` alone, so an agent that quotes a symbol gets the rows that contain its other words instead of an empty result that reads as nothing stored.

## Requirements

1. A quoted phrase whose text is non-empty and holds no Unicode letter or number is dropped from the query, as a bare word with no letter or number is dropped, per the search query section of `product/specs/agent-memory.md`.
2. Dropping a quoted phrase still moves past its closing quote and any `*` written directly after it, so the text that follows is read as the next word.
3. `alpha "&"` translates to `"alpha"`, so the dropped phrase does not empty the AND query it joins.
4. A query whose only term is a dropped quoted phrase, such as `"&"`, is refused with `empty query`, the same refusal a query of bare punctuation words gets.
5. A group whose only term is a dropped quoted phrase, such as `("&")`, is refused with `dangling operator`, the same as an empty group.
6. An empty phrase `""` keeps its existing refusal as `empty query`.
7. A quoted phrase that holds a letter or number is translated as before, including `"exact phrase"*` and the `"a"*b` split.

## Design decisions

- The drop rule for quoted phrases is the rule already used for bare words: a text with no Unicode letter or number (`TERM_CHARACTER` in `src/memory/query-tokens.ts`) produces no token. This keeps one definition of a droppable term, as the earlier round's fix for bare punctuation words established.
- An empty `""` is not dropped at tokenizing. It stays a phrase token so `phrase()` in `src/memory/query.ts` keeps refusing it as `empty query`, which preserves the existing refusal. This follows from Assumption 2.
- The translator and parser stay unchanged. Dropping happens in the tokenizer, so `parseMemoryQuery` already handles an emptied query through its existing `tokens.length === 0` refusal.

## Preserved behavior

1. A bare word with no letter or number is dropped, and a query of only such words is refused as `empty query`. Negative assertion: no such word may reach FTS5 as a quoted term. Test: `refuses a query whose words hold no letter or digit` in `src/memory/query.test.ts`.
2. An empty phrase `""` is refused as `empty query`. Negative assertion: `""` must not translate to a match. Test: `reports an empty query for a missing, blank, or empty phrase` in `src/memory/query.test.ts`.
3. A prefix phrase keeps its trailing `*`. Negative assertion: `"exact phrase"*` must not translate without the `*`. Test: `translates "exact phrase"*` row in the `parseMemoryQuery translations` table in `src/memory/query.test.ts`.
4. A phrase directly followed by a word is split at the `*` boundary. Negative assertion: `"a"*b` must not translate to a single prefix term. Test: `translates "a"*b` row in the `parseMemoryQuery translations` table in `src/memory/query.test.ts`.

## Assumptions

1. The phrase branch of `tokenizeMemoryQuery` pushes a `phrase` token for every quoted span and checks nothing about its text: `src/memory/query-tokens.ts:42` reads `tokens.push({ kind: 'phrase', text: query.slice(index + 1, close), prefix });`.
2. `phrase()` refuses an empty or blank phrase as `empty query`: `src/memory/query.ts:91` reads `if (text.trim() === '') throw new QueryProblem('empty query');`.
3. `parseMemoryQuery` refuses a query with no tokens as `empty query`: `src/memory/query.ts:24` reads `if (tokenized.tokens.length === 0) return { error: 'empty query' };`.
4. FTS5 indexes no term for a text with no letter or number, so a phrase of such text matches no row: the existing `wordToken` doc comment at `src/memory/query-tokens.ts:78-80` states this for bare words.
5. The FTS5 assertion `expect(rowids('"-"')).toEqual([])` in `src/memory/query.test.ts:120` runs a raw MATCH string and never touches the translator, so this change leaves it passing unchanged.

## Existing functionality

1. The `TERM_CHARACTER` regular expression, `const TERM_CHARACTER = /[\p{L}\p{N}]/u;` at `src/memory/query-tokens.ts:27`, already defines what counts as a term, and the drop rule for bare words uses it at `src/memory/query-tokens.ts:83`.
2. The `wordToken` drop, `if (!TERM_CHARACTER.test(text)) return undefined;` at `src/memory/query-tokens.ts:83`, is the pattern the phrase branch mirrors.
3. The `phrase()` refusal, `if (text.trim() === '') throw new QueryProblem('empty query');` at `src/memory/query.ts:91`, keeps refusing `""` without change.
4. The `tokens.length === 0` check, `if (tokenized.tokens.length === 0) return { error: 'empty query' };` at `src/memory/query.ts:24`, turns a query emptied by the drop into `empty query`.

## Implementation steps

1. In `src/memory/query-tokens.ts`, add a small helper that returns a `phrase` token for a quoted text, or `undefined` when the text is non-empty and `TERM_CHARACTER` finds no letter or number in it. Place it beside `wordToken`, which it mirrors.
2. In the phrase branch of `tokenizeMemoryQuery` in `src/memory/query-tokens.ts`, call that helper with the quoted text and the `prefix` flag, and push its token only when it is defined. Keep `index = close + (prefix ? 2 : 1);` so the closing quote and any trailing `*` are still skipped whether or not a token is pushed.
3. Update the doc comment on `wordToken` in `src/memory/query-tokens.ts` to state that a quoted phrase follows the same rule, and that an empty `""` is kept so `phrase()` refuses it.
4. Add the tests listed under Tests in `src/memory/query.test.ts`.
5. Update the dropped-words paragraph in `product/specs/agent-memory.md`.
6. Run `$janissary/scripts/run.mjs check-diff` after each step and fix any failure before the next.

Each step is small and no step leaves the tree red at its own commit, because the single commit at the end carries the code, tests, and spec together.

## UI design

None. The change alters the search query translator only and adds no visible surface.

## Tests

In `src/memory/query.test.ts`:

1. Add `['alpha "&"', '"alpha"']` to the `parseMemoryQuery translations` table, covering Requirement 3.
2. Add `'"&"'` to the list in `refuses a query whose words hold no letter or digit`, expecting `empty query`, covering Requirement 4.
3. Leave the `foo*`, `"exact phrase"*`, and `"a"*b` rows of the translations table unchanged, covering Requirement 7.
4. Leave the `""` assertion in `reports an empty query for a missing, blank, or empty phrase` unchanged, covering Requirement 6.
5. Add `'("&")'` as a `dangling operator` refusal in `refuses a query whose words hold no letter or digit`, beside the existing `(-)` refusal, covering Requirement 5. The `reports a dangling operator or an empty group` refusals stay unchanged.
6. Leave the `"-"` assertion in `parseMemoryQuery against FTS5` unchanged, because it runs a raw MATCH string and Assumption 5 says it still passes.

No new test file is needed.

## Out of scope

- Changing how a quoted phrase with a letter or number is translated.
- Changing the `"-"` assertion in the FTS5 test. The separate pull-request backlog entry on running that assertion through the translator covers it.
- Changing the minus operator, the identifier splitter, or any other backlog entry.
- Any change to `help/` or to `documentation/`. The fix changes no command, flag, or key binding that help describes.
- Changing the PR title or description. The entry does not name a description correction.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass with the new rows and refusals in place.
2. Read `src/memory/query-tokens.ts` and confirm the phrase branch pushes a token only when the helper returns one, and that `index` still advances by `close + (prefix ? 2 : 1)` in every case.
3. Run a manual check against the parser: `parseMemoryQuery('alpha "&"')` returns `{ match: '"alpha"' }`, and `parseMemoryQuery('"&"')` returns `{ error: 'empty query' }`. A failure shows up as a `match` containing `"&"` or as an `empty query` for `alpha "&"`.
4. Read the dropped-words paragraph in `product/specs/agent-memory.md` and confirm it names quoted phrases alongside bare words, with `alpha "&"` as the example.
