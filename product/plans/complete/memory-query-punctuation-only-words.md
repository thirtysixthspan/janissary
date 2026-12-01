# Keep punctuation-only query words from emptying AND queries

**Complexity: 4/10** — ~15 added lines, 2 production files, 7 requirements, ~14 test scenarios (p=5.13)

Today a memory query word with no letter or digit, such as `-` or `*`, is quoted into an FTS5 phrase that holds no token. FTS5 matches no row for that phrase, so every AND query that joins it returns nothing, and nothing reports an error. This plan drops such words, attaches a `*` that directly follows a closing quote to that phrase as a prefix, and refuses a query left with no word as `empty query`. The parser has no caller at HEAD, so the change lands before any search path uses it.

## Requirements

1. A word whose run holds no letter or digit produces no token, so `alpha - beta` translates to `"alpha" AND "beta"`. Source: the entry's Proposal, "make a word with no letter or digit produce no `word` or `prefix` token, either by dropping it".
2. A query whose words are all dropped is refused with `{ error: 'empty query' }`, so `*`, `-`, and `- * _` each return that refusal. Source: the entry's Proposal, "either by dropping it or by returning a new problem name", where this plan chooses the dropping branch and reuses the existing `empty query` name.
3. A group whose only word is dropped is refused with `dangling operator`, as the empty group `()` already is, so `(-)` returns `{ error: 'dangling operator' }`. Source: the same dropping rule applied inside parentheses.
4. A `*` directly after a closing quote makes that phrase a prefix, so `"exact phrase"*` translates to `"exact phrase"*`. Source: the entry's Proposal, "make a `*` run that directly follows a closing quote attach to that phrase as a prefix".
5. Only the one `*` directly after the closing quote attaches to the phrase, and any text that follows it is read as its own word, so `"a"*b` translates to `"a"* AND "b"`. Source: the Proposal's "a `*` run", read as the single character that directly follows the quote.
6. A lone `"-"` phrase matches no FTS5 row, including a row whose text holds a hyphen, and `alpha - beta` matches the row holding `alpha beta`. Source: the Proposal's "a fixture row that a lone `"-"` phrase must not match".
7. The translations `foo*`, `"exact phrase" OR prefix* AND NOT term`, `src/mcp/handler.ts`, and `foo()`, and the refusal for `b)`, keep their current output. Source: the Proposal's list of translations that must not change.

## Design decisions

- Drop a punctuation-only word instead of refusing it. A stray symbol is most likely noise between real words, so `alpha - beta` should search for `alpha` and `beta`, and refusing it would fail a harmless typo. The cost is that the query narrows without saying so, which the entry's Proposal Risk accepts.
- Refuse a query with no words as `empty query`, not as `dangling operator`. Once the dropped words are gone, the query has no terms at all, the same state as a blank query (Assumption 4), and `dangling operator` would name an operator the user never typed.
- Attach a `*` after a closing quote instead of dropping it. Dropping it would silently remove the prefix the user asked for, which the entry's Proposal Risk calls out. FTS5 reads `"phrase"*` as a prefix on the phrase's last token, and Assumption 3 confirms the form.
- Count a word as having a letter or digit when it holds a Unicode letter or number, not only ASCII ones. Words in other scripts then survive, which matches what FTS5's default tokenizer indexes. This keeps the drop rule aligned with the index, and the identifier entries cover the identifier splitter separately.
- Create `product/specs/agent-memory.md` now with its title, an introductory paragraph, and a `## Search queries` section, because no spec covers the query syntax and Step 5 of the work task requires one. Subplan 3 plans to create that file with `# Agent memory` (Assumption 5), so its implementer extends this file instead of replacing it. The file name and title are the ones subplan 3 uses.

## Preserved behavior

1. The translation `foo*` keeps its output `"foo"*`. The negative assertion is that a single-word prefix must not gain a different form or lose its `*`. The pinning test is the `translates "foo*"` row in `src/memory/query.test.ts`.
2. The translation of `"exact phrase" OR prefix* AND NOT term` keeps `"exact phrase" OR "prefix"* NOT "term"`. The negative assertion is that a phrase followed by an operator must not lose its quotes or gain a prefix. The pinning test is the `translates` row for that query in `src/memory/query.test.ts`.
3. The translation of `foo()` keeps `"foo()"`, and the refusal for `b)` keeps `unbalanced parentheses`. The negative assertion is that a run of parentheses around a word must not lose the word or the parentheses. The pinning test is `never emits a match for a refused query` together with the `foo()` row in `src/memory/query.test.ts`.
4. The translation of `src/mcp/handler.ts` keeps `"src/mcp/handler.ts"`. The negative assertion is that a word holding a dot or slash must not be dropped. The pinning test is the `translates` row for that path in `src/memory/query.test.ts`.

## Assumptions

1. `wordToken` quotes every run into a word token, including punctuation-only runs. `src/memory/query-tokens.ts:65` "function wordToken(text: string): MemoryToken" has no check for a letter or digit, and `src/memory/query-tokens.ts:61` "const word = rest === '' ? [] : [wordToken(rest)]" passes every non-empty run to it.
2. The parser has no caller outside its own tests, so no user can reach this change yet. `src/memory/query.test.ts:3` "import { parseMemoryQuery } from './query.js'" is the only import of `parseMemoryQuery` in `src/`, and `src/memory/query.ts:20` "const tokenized = tokenizeMemoryQuery(query)" is the only use of the tokenizer.
3. FTS5 accepts a prefix marker after a quoted phrase, and a phrase with no token matches nothing. Checked in planning on v24.22.2 with `node:sqlite`: `"-"` and `"*"` each return no rows over a table holding `plain - dash`, `"exact phrase"*` returns the row `exact phrase here`, and the existing single-word form `src/memory/query.test.ts:15` "['foo*', '\"foo\"*']" uses the same marker.
4. A query with no searchable words is refused as `empty query`. `./product/plans/ready/shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md:27` "Source requirement 17, \"no terms\"" makes the no-terms case the `empty query` refusal.
5. `product/specs/agent-memory.md` does not exist at HEAD, and subplan 3 is the one that creates it. `./product/plans/ready/shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:69` "Add `product/specs/agent-memory.md` with the title `# Agent memory`" names it as the spec's creator.

## Existing functionality

1. The phrase branch of `tokenizeMemoryQuery` in `src/memory/query-tokens.ts:32` "tokens.push({ kind: 'phrase', text: query.slice(index + 1, close) })" is where a following `*` is read, and it already moves the cursor past the closing quote.
2. `runTokens` in `src/memory/query-tokens.ts:49` "function runTokens(run: string): MemoryToken[]" already builds the token list from the open, word, and close parts of a run, so a dropped word needs only an empty part.
3. `MemoryQueryProblem` in `src/memory/query-tokens.ts:1` "export type MemoryQueryProblem" already includes `empty query` and `dangling operator`, and the `QueryProblem` class in `src/memory/query.ts` throws them, so no new problem name is needed.
4. `phrase` in `src/memory/query.ts:86` "function phrase(text: string): string" already rejects a blank phrase with `empty query`, and it is the one place a phrase becomes FTS5 text.

## Implementation steps

1. In `src/memory/query-tokens.ts`, add a `prefix` flag to the phrase token type declared at line 10, set it in the phrase branch of `tokenizeMemoryQuery` when the character after the closing quote is `*`, and advance the cursor past that `*`. Then change `wordToken` so it returns no token for a run with no Unicode letter or number, and make `runTokens` add nothing for that case. Write the doc comment on `wordToken` stating that such a run is dropped because FTS5 indexes no term for it, and that a query left with no words is refused as `empty query`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/memory/query.ts`, give `phrase` a prefix argument that appends `*` after the quoted text, pass the token's flag from `parsePrimary`, and make `parseMemoryQuery` return `{ error: 'empty query' }` when tokenizing leaves no tokens. Run `$janissary/scripts/run.mjs check-diff`.
3. Update `src/memory/query.test.ts` as described under Tests. Run `$janissary/scripts/run.mjs check-diff`.
4. Create `product/specs/agent-memory.md` as described in the design decisions. Run `$janissary/scripts/run.mjs check-diff`.

The file list is `src/memory/query-tokens.ts`, `src/memory/query.ts`, `src/memory/query.test.ts`, and the new `product/specs/agent-memory.md`. Each step leaves the tree green, because no other code imports the parser.

## User interface

None. The parser has no caller at HEAD, so the change adds no surface the user sees or operates.

## Tests

All tests go in `src/memory/query.test.ts`, mirroring its existing `it.each` and `expect(...).toEqual` style.

1. Requirement 1: a translates row for `a - b` expecting `"a" AND "b"`.
2. Requirement 2: a refusal case that expects `empty query` for `*`, `-`, and `- * _`.
3. Requirement 3: the same refusal case expects `dangling operator` for `(-)`.
4. Requirement 4: a translates row for `"exact phrase"*` expecting `"exact phrase"*`. The existing `['*', '"*"']` row is removed, since it pins the old output.
5. Requirement 5: a translates row for `"a"*b` expecting `"a"* AND "b"`.
6. Requirement 6: the existing FTS5 case gains a fixture row `plain - dash`, and it asserts the matched rowid list for `alpha - beta`, for `"exact phrase"*` against a fixture row `exact phrase here`, and for the raw lone phrase `"-"`, which must return an empty list. The row ids are computed from the fixture order when the case is written.
7. Requirement 7: the existing rows for `foo*`, `"exact phrase" OR prefix* AND NOT term`, `src/mcp/handler.ts`, `foo()`, `(foo())`, and the `b)` refusal stay unchanged and must keep passing.

## Out of scope

- Refusing a `*` after a closing quote. The plan attaches it as a prefix instead.
- Adding a new problem name to `MemoryQueryProblem`.
- Wiring the parser into a search path, or any change to `searchMemory` or the MCP tool.
- Changing the precedence of AND, OR, and NOT, or the precedence assertions, which belong to a separate pull request backlog entry.
- The nested-parenthesis recursion, the quadratic tokenizing, and the query length cap, which have their own entries.
- Identifier splitting, which the identifier entries cover.
- Any file under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page, since `help/` has no memory page yet.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it reports no lint, typecheck, or test failure.

Then run the parser on the changed inputs from the repository root with `node --import tsx --input-type=module -e` and a dynamic import of `./src/memory/query.ts`, passing it `alpha - beta`, `*`, `"exact phrase"*`, and `"a"*b` through `parseMemoryQuery`. The printed JSON should be the match for `alpha - beta` as `"alpha" AND "beta"`, the refusal `empty query` for `*`, the match `"exact phrase"*` for the phrase, and the match `"a"* AND "b"` for the last input. A failure looks like `"-"` appearing in any match, `*` returning a match instead of a refusal, or the trailing `*` on the phrase being missing.

Then open `product/specs/agent-memory.md` and confirm that the `## Search queries` section states the drop rule, the `empty query` refusal, and the `*` after a closing quote, and that the title is `# Agent memory`. A failure looks like a second title, or a section that says a punctuation-only word is searched.
