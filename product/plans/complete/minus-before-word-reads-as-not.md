# Read a minus written before a search word as NOT

**Complexity: 2/10** — ~10 added lines, 1 file, 5 requirements, 5 scenarios, 1 new unit (p=4.34)

## Goal

A word written with a leading minus, the usual exclusion form, is searched as an inclusion today. The tokenizer quotes `-beta` as the word `"-beta"`, which FTS5 tokenizes to `beta`, so `alpha -beta` returns every record holding `beta`, the opposite of what the query says. After this change a minus directly before a word reads as `NOT`, so `alpha -beta` excludes the records holding `beta`, and a minus that has nothing to exclude from is refused with a visible error instead of inverting the search silently. An agent that writes `-term` to drop a topic gets the rows without that topic, and no longer gets the topic back with no signal.

## Requirements

1. A minus written directly before a word that holds a Unicode letter or number reads as `NOT` followed by that word, per the search query section of `product/specs/agent-memory.md`.
2. `alpha -beta` translates to `"alpha" NOT "beta"`, so the records holding `beta` are removed from the records holding `alpha`.
3. A minus with no operand before it, such as `-beta` at the start of a query, is refused as `dangling operator`, the same refusal a leading `NOT` gets.
4. A lone `-` with no letter or number, as in `alpha - beta`, is still dropped as a punctuation word, so the query searches for `alpha` and `beta` as before.
5. The search query section of `product/specs/agent-memory.md` states the minus rule.

## Design decisions

- A minus before a word is the operator `NOT`, not a character of the word. The tokenizer emits a `NOT` operator token before the word's own token, and the existing parser in `src/memory/query.ts` already translates a `NOT` after an operand into `NOT` and refuses one with no left operand. This follows from Assumptions 2 and 3, so the translator and parser stay unchanged.
- The minus is split off only when the run still holds a Unicode letter or number after it. A lone `-` keeps the drop rule, which follows from Assumption 4 and the existing `TERM_CHARACTER` test.
- Only one leading minus is split off. A run such as `--beta` yields `NOT` followed by the word `-beta`, which FTS5 still tokenizes to `beta`, so the query excludes `beta`. Nothing more is decided for repeated minus characters.
- The spec's operator list stays `AND`, `OR`, and `NOT` in capitals, so the minus adds no new operator word. This matches source requirement 14 of the memory feature, cited as item 13 in `product/plans/ready/shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md`, which fixes the Boolean operators to uppercase.

## Preserved behavior

1. A lone `-` with no letter or number is dropped, so `alpha - beta` still searches for both words. Negative assertion: the lone `-` must not become a `NOT` operator, and `alpha - beta` must not translate to `"alpha" NOT "beta"`. Test: the `a - b` row of the `parseMemoryQuery translations` table in `src/memory/query.test.ts`.
2. A query whose words hold no letter or number is refused as `empty query`. Negative assertion: `-` and `- * _` must not translate to a match. Test: `refuses a query whose words hold no letter or digit` in `src/memory/query.test.ts`.
3. A leading `NOT` is refused as `dangling operator`. Negative assertion: `NOT term` must not translate to a match. Test: the `NOT term` line of `reports a dangling operator or an empty group` in `src/memory/query.test.ts`.
4. A `NOT` written as a word between operands still translates as a difference. Negative assertion: `a NOT b` must not translate to an `AND`. Test: the `a NOT b` row of the `parseMemoryQuery translations` table in `src/memory/query.test.ts`.

## Assumptions

1. `runTokens` strips the parentheses from a word run, then passes the remaining text to `wordToken`: `src/memory/query-tokens.ts:74` reads `const word = wordToken(rest.slice(0, end));`.
2. `parseNot` joins each `NOT` operator with its operand: `src/memory/query.ts:59` reads ``text += ` NOT ${parsePrimary(cursor)}`;``, so a `NOT` token after `alpha` yields `"alpha" NOT "beta"`.
3. `parsePrimary` refuses an operator token that reaches it with no operand: `src/memory/query.ts:77` reads `throw new QueryProblem('dangling operator');`, and it is reached when a `NOT` token is the first token of a query or group.
4. A text with no Unicode letter or number produces no token: `src/memory/query-tokens.ts:85` reads `if (!TERM_CHARACTER.test(text)) return undefined;`, and the doc comment above `wordToken` states why.
5. FTS5 treats `"-beta"` as the term `beta`, so the current translation of `alpha -beta` inverts the query. The existing FTS5 test at `src/memory/query.test.ts:120` already relies on `alpha AND NOT beta` returning rows `6` and `8`.

## Existing functionality

1. The `NOT` operator token and its `OPERATORS` list, `const OPERATORS = ['AND', 'OR', 'NOT'] as const;` at `src/memory/query-tokens.ts:13`, already define the operator that the minus maps to.
2. The `wordToken` function, `function wordToken(text: string): MemoryToken | undefined {` at `src/memory/query-tokens.ts:84`, already maps a word to its token and drops a run without a letter or number, so the minus split can reuse it for the text after the minus.
3. The `TERM_CHARACTER` regular expression, `const TERM_CHARACTER = /[\p{L}\p{N}]/u;` at `src/memory/query-tokens.ts:27`, already decides whether a run has a term.
4. The `repeat` helper and the `OPEN` and `CLOSE` tokens, `const OPEN: MemoryToken = { kind: 'open' };` at `src/memory/query-tokens.ts:23`, show how `runTokens` builds the token list for one run.

## Implementation steps

1. In `src/memory/query-tokens.ts`, add a function beside `wordToken` that maps one word run to a token list. When the run starts with `-` and holds a Unicode letter or number, it returns a `NOT` operator token followed by the token of the text after the minus, and otherwise it returns the same single token `wordToken` gives the whole run, or an empty list when `wordToken` drops it. Keep the `NOT` token as a named constant beside `OPEN` and `CLOSE`, following the same pattern.
2. In `runTokens` in `src/memory/query-tokens.ts`, replace the single `word` token at `src/memory/query-tokens.ts:74-75` with the list the new function returns, keeping the open and close token spreads in the same order.
3. Add the tests listed under Tests in `src/memory/query.test.ts`.
4. Update the search query section of `product/specs/agent-memory.md` to define the minus rule.
5. Run `$janissary/scripts/run.mjs check-diff` after each step and fix any failure before the next.

The change is one code commit with its tests and spec, and it leaves the tree green at that commit.

## UI design

None. The change alters the search query translator and its spec, and adds no visible surface.

## Tests

In `src/memory/query.test.ts`:

1. Add `['alpha -beta', '"alpha" NOT "beta"']` to the `parseMemoryQuery translations` table, covering Requirement 2.
2. Add `['alpha - beta', '"alpha" AND "beta"']` to the same table, covering Requirement 4.
3. Add `expect(parseMemoryQuery('-beta')).toEqual({ error: 'dangling operator' });` to `reports a dangling operator or an empty group`, covering Requirement 3.
4. In `parseMemoryQuery against FTS5`, add `expect(rowids(translate('alpha -beta'))).toEqual([6, 8]);` beside the `alpha AND NOT beta` assertion, covering Requirement 2 against FTS5 rows. The existing `alpha - beta` assertion stays unchanged and covers Requirement 4.
5. Leave the `a - b`, `a NOT b`, `refuses a query whose words hold no letter or digit`, and `NOT term` assertions unchanged, covering the Preserved behavior entries.

No new test file is needed.

## Out of scope

- A minus written before a quoted phrase, such as `alpha -"beta"`. The lone minus there is still dropped by the run rule, so the phrase is still searched as an inclusion. This is a separate gap that the proposal does not cover.
- Parentheses inside a word, such as `-(beta)`. The minus reads as `NOT` and the text inside the parentheses stays part of the word, as the tokenizer already keeps `foo()` whole. Splitting parentheses out of a word is not part of this proposal.
- Repeated minus characters beyond the first.
- The `"-"` assertion in the FTS5 test, which belongs to the separate pull-request backlog entry on running that assertion through the translator.
- Any change to `help/` or to `documentation/`. The fix changes no command, flag, or key binding that help describes.
- Changing the PR title or description. The entry does not name a description correction.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass with the new rows and assertions in place.
2. Read `src/memory/query-tokens.ts` and confirm that a run starting with `-` produces a `NOT` operator token only when a letter or number follows the minus, and that a lone `-` still produces no token.
3. Run a manual check against the parser: `parseMemoryQuery('alpha -beta')` returns `{ match: '"alpha" NOT "beta"' }`, `parseMemoryQuery('-beta')` returns `{ error: 'dangling operator' }`, and `parseMemoryQuery('alpha - beta')` returns `{ match: '"alpha" AND "beta"' }`. A failure shows up as a `match` containing `"beta"` without `NOT` for `alpha -beta`, or as a `match` for `-beta`.
4. Read the search query section of `product/specs/agent-memory.md` and confirm it defines the minus before a word as `NOT`, with `alpha -beta` as the example, and keeps the lone-minus rule.
