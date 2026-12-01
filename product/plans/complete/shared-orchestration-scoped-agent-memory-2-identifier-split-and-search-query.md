# Add the pure identifier splitter and the safe search-query translator for agent memory

**Complexity: 6/10** — ~200 added lines, 21 requirements, 40 test scenarios, no edited files (p=6.33)

## Goal

This is subplan 2 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It adds two pure modules that the store and the search action use, and that need no database file to test. The first computes the extra index text that lets `question args` find `validateQuestionArgs`. The second turns a user's search string into a safe FTS5 expression, or into one of four refusal reasons. Both sit at the seam the architecture asks for: they return values and do no I/O.

## Requirements

The splitter, which serves source requirement 16 ("A search for one camelCase or snake_case part of an identifier finds a record holding the whole identifier"):

1. `splitIdentifiers(text)` returns one string of lowercase words separated by single spaces, holding the identifiers found in `text`. `validateQuestionArgs` yields `validatequestionargs validate question args`.
2. An identifier is a maximal run that starts with an ASCII letter or underscore and continues with ASCII letters, digits, or underscores. Any other character ends a run. So `src/mcp/handler.ts` yields `src mcp handler ts`, and `2fa` yields `fa`, because a run starts at its first letter or underscore.
3. Each run contributes its whole lowercase form first, with underscores kept. `validateQuestionArgs` contributes `validatequestionargs`, and `snake_case_name` contributes `snake_case_name`.
4. A run that has a boundary also contributes each of its lowercase parts, after its whole form. The boundaries are an underscore, a lowercase letter followed by an uppercase letter, a digit followed by an uppercase letter (requirement 6), and the acronym boundary (requirement 5). Empty parts left by repeated underscores are dropped. A run with no boundary contributes only its whole form, so `handler` yields `handler`, and `snake_case_name` yields `snake_case_name snake case name`.
5. An uppercase letter that is preceded by an uppercase letter and followed by a lowercase letter begins a new part, so `HTTPServer` yields `httpserver http server`.
6. A digit stays with the part before it, and an uppercase letter that follows a digit begins a new part, so `parseV2Frame` yields `parsev2frame parse v2 frame`.
7. Each word appears once in the output, at its first appearance. `handler Handler` yields `handler`.
8. Empty, whitespace-only, and identifier-free input yields the empty string.

The query translator, which serves source requirements 11 to 15 and 17. The feature names "keyword, phrase, prefix, and Boolean searches" and asks for uppercase `AND`, `OR`, and `NOT` with parentheses:

9. `parseMemoryQuery(query)` takes a `string` or `undefined`. It returns either `{ match }`, a string holding the FTS5 expression for the caller to bind, or `{ error }`, one of the four problem names `unbalanced quote`, `unbalanced parentheses`, `dangling operator`, or `empty query`. It returns no refusal sentence, because subplan 7 wraps the problem (`shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md`).
10. Each keyword becomes one quoted FTS5 string holding the word (source requirement 11). The translator doubles any `"` inside a word. A word cannot hold one, because requirement 11 makes every `"` open a phrase, so the rule costs nothing and keeps the output safe if the grammar grows.
11. A `"` always opens a phrase, even in the middle of a word, and the phrase ends at the next `"`. The text between the quotes becomes one quoted FTS5 string with its spaces kept, and it is not split into operators or parentheses (source requirement 12). A phrase that never closes returns `unbalanced quote`. A phrase that is empty or only whitespace returns `empty query`.
12. A word whose only `*` is its last character, with at least one character before it, becomes its quoted stem followed by `*`, so `prefix*` yields `"prefix"*` (source requirement 13). Any other word containing `*`, including a lone `*` or `foo**`, is literal: the whole word is quoted with its `*` inside the quotes. FTS5 accepts `"*"` and `"foo**"`.
13. Uppercase `AND`, `OR`, and `NOT` are operators when they are the whole token left after requirement 17 splits off parentheses. Two terms with no operator between them are an implicit AND. Lowercase `and`, `or`, and `not` are ordinary words (source requirement 14).
14. Precedence from loosest to tightest is `OR`, then `AND` (explicit or implicit), then `NOT`. This is the order FTS5 applies (Assumption 3). The emitted string writes each implicit AND as `AND`, keeps each user parenthesis as a parenthesis, and adds no parentheses of its own. So `a OR b AND c` yields `"a" OR "b" AND "c"`.
15. `AND NOT` is one connector that means `NOT`, so `X AND NOT Y` and `X NOT Y` both yield `X NOT Y`. The feature's example `"exact phrase" OR prefix* AND NOT term` yields `"exact phrase" OR "prefix"* NOT "term"` and parses without error.
16. Parentheses group operands (source requirement 14). A `(` with no matching `)`, or a `)` with no matching `(`, returns `unbalanced parentheses`. An empty group `()` returns `dangling operator`.
17. A word holding FTS5 punctuation is searched as a literal term, not refused (source requirement 15, "a search term holding FTS5 punctuation, such as `src/mcp/handler.ts` or `foo()`, is searched as a literal term rather than failing"). A word is a run of characters with no whitespace and no `"`, and its text becomes one quoted FTS5 string, so `/`, `:`, `(`, `)`, and `*` inside it are text. Parentheses at the ends of a word are the only exception. First, every leading `(` becomes a group open. Then, while the rest of the token ends in `)` and holds more `)` than `(`, its last `)` becomes a group close. What remains is the word, and a `(` or `)` left inside it is literal. So `foo()` is one word, `(a` is a group open and the word `a`, `b)` is the word `b` and a group close, and `(foo())` is a group open, the word `foo()`, and a group close.
18. The output carries user text only inside quotes. The only unquoted text is `AND`, `OR`, `NOT`, parentheses, and the `*` that ends a prefix term. The caller binds the returned string as the `MATCH` parameter of `searchRecords` (`shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md`) and never concatenates it into SQL.
19. The problem names follow the classes. An unclosed quote returns `unbalanced quote`. A missing, blank, or whitespace-only query returns `empty query`. An operator with no term on one side returns `dangling operator`. That covers a leading `NOT`, a trailing `AND`, `OR`, or `NOT`, and `OR NOT` (source requirement 17).
20. When a query has more than one problem, the tokenizer checks the whole input first, so an unclosed quote wins. The parser then reports the first problem it meets scanning left to right, and a group still open at the end returns `unbalanced parentheses`.
21. The function never falls back to plain keywords for a query it cannot parse. Every refusal above returns `{ error }`, never `{ match }` (source requirement 17, "An unparseable search is refused, never degraded to keywords").

## Design decisions

- Both modules are pure, as `ai/guidelines/architecture-principles.md` section 4 requires: "A parser returns a value; it never spawns a process, touches the filesystem, mutates state, or writes to a transcript." Their tests need no temporary directory. The query test opens one in-memory database (`:memory:`) to run translated matches, and that touches no disk.
- The splitter's output is stored by the caller. Subplan 4 (`shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md`) writes it to the `identifiers` column, and subplan 3 (`shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md`) weights that column at 0.5, below the original columns. This subplan only computes the text.
- The translator is a tokenizer in `src/memory/query-tokens.ts` followed by a recursive-descent check in `src/memory/query.ts`. The split is made from the start, so no file's size depends on a later count. The check has one function per grammar level (OR, AND, NOT, operand), which keeps each function well under the `sonarjs/cognitive-complexity` warning limit of about 15 in `AGENTS.md`.
- The query side walks characters and uses no regular expression. The splitter may use one regex with no nested quantifiers, because `security/detect-unsafe-regex` is an error for `src/` (Assumption 6).
- Camel and snake splitting happens in JavaScript, because `node:sqlite` cannot register a tokenizer (Assumption 4). The feature settled this with "Adopt for the whole feature" (source requirement 16).
- The translator's precedence matches FTS5's (Assumption 3), so the output needs no parentheses of its own. The rewrite of `AND NOT` to `NOT` follows FTS5's binary `NOT` (Assumption 2).
- This subplan depends on no earlier subplan. Subplan 1 (`shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md`) is independent of it. Subplans 4 and 6 (`shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md`) import `splitIdentifiers`, and subplan 7 imports `parseMemoryQuery`.

## Preserved behavior

None found

## Assumptions

1. Janissary's Node runtime compiles FTS5 in. The repo's SQLite module is `src/connections.ts:1` `import { DatabaseSync } from 'node:sqlite';`, and on Node v24.22.2 `pragma compile_options` lists `ENABLE_FTS5` (checked in planning; source: https://sqlite.org/fts5.html).
2. FTS5's `NOT` is binary. At `src/connections.ts:1` the same `node:sqlite` runtime rejects `"alpha" AND NOT "beta"` and a leading `NOT "beta"` with `fts5: syntax error near "NOT"`, while `"alpha" NOT "beta"` runs (checked in planning on v24.22.2; source: https://sqlite.org/fts5.html, the NOT section). So the translator rewrites `AND NOT` to `NOT` and refuses a leading `NOT`.
3. FTS5 binds NOT tighter than AND, and AND tighter than OR. At `src/connections.ts:1`, on v24.22.2, `"alpha" OR "beta" NOT "gamma"` matched as `alpha OR (beta NOT gamma)`, `"alpha" NOT "beta" AND "gamma"` as `(alpha NOT beta) AND gamma`, and `"alpha" OR "beta" AND "gamma"` as `alpha OR (beta AND gamma)` (checked in planning against an in-memory FTS5 table).
4. `node:sqlite` has no tokenizer hook. The `DatabaseSync` prototype at `src/connections.ts:1` exposes `open`, `prepare`, `exec`, `function`, `aggregate`, and no method that registers a tokenizer (checked in planning on v24.22.2).
5. The question parser refuses by returning a value. `src/question-command.ts:24` `export function parseQuestionCommand(input: string): ParsedQuestionCommand | { error: string } {` returns `{ error: QUESTION_USAGE }` at `src/question-command.ts:26` instead of throwing.
6. The security regex rule covers `src/`. `eslint.config.mjs:109` `'security/detect-unsafe-regex': 'error',` sits in the block whose `files` at `eslint.config.mjs:106` are `src/**/*.ts` and `src/**/*.tsx`.
7. The 200-line limit applies to production files only. `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],` applies, and `eslint.config.mjs:116` `files: ['**/*.test.ts', '**/*.test.tsx'],` with `eslint.config.mjs:117` `rules: { 'max-lines': 'off' },` exempts the test files.

## Existing functionality

1. The pure parser that returns an error object: `src/question-command.ts:24` `export function parseQuestionCommand(input: string): ParsedQuestionCommand | { error: string } {`. `parseMemoryQuery` uses the same shape, a value or `{ error }`, with no I/O.
2. Identifier splitting and FTS5 query translation: None found. No camelCase or snake_case splitter exists under `src/`, so `splitIdentifiers` and the translator are new code.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`, and each step leaves the tree green on its own. Import every symbol from its defining module with a `.js` extension, and add no re-export.

1. Add `src/memory/identifiers.ts`, which exports `splitIdentifiers` as Requirements 1 to 8 describe. It has one private helper that splits a single identifier run at its boundaries, and it does no I/O. Add `src/memory/identifiers.test.ts` as described under Tests. Nothing imports the module yet, so no caller changes. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `src/memory/query-tokens.ts`, the tokenizer. It walks the input once and returns a token list: a word, a prefix word, a phrase, an `AND`, `OR`, or `NOT` operator, a group open, or a group close. It applies the phrase rule of Requirement 11, the prefix rule of Requirement 12, and the parentheses rule of Requirement 17. An unclosed phrase makes it return the `unbalanced quote` problem. Then add `src/memory/query.ts`, which exports `parseMemoryQuery`. It returns `empty query` for a missing, blank, or whitespace-only input before tokenizing. Otherwise it runs the tokenizer, then one recursive-descent function per level (OR, AND, NOT, operand) that checks the grammar and emits the FTS5 string. It imports the tokenizer from `./query-tokens.js`. Add `src/memory/query.test.ts` as described under Tests. Run `$janissary/scripts/run.mjs check-diff`.
3. Run `$janissary/scripts/run.mjs check-diff` once more after both modules and their tests are in. Nothing outside `src/memory/` changes, so the existing server and web suites are unaffected.

The file list is `src/memory/identifiers.ts`, `src/memory/identifiers.test.ts`, `src/memory/query-tokens.ts`, `src/memory/query.ts`, and `src/memory/query.test.ts`. All five are new, and no existing production file is edited. Nothing imports them yet, so check-diff passes at this subplan's own commit.

## UI design

None. Neither module is user-visible.

## Tests

- `src/memory/identifiers.test.ts`, colocated and pure, with no temporary directory. `validateQuestionArgs` yields `validatequestionargs validate question args` (Requirements 1 and 3). `snake_case_name` yields `snake_case_name snake case name` (Requirements 3 and 4). `handler` yields `handler` (Requirement 4). `HTTPServer` yields `httpserver http server` (Requirement 5). `parseV2Frame` yields `parsev2frame parse v2 frame` (Requirement 6). `src/mcp/handler.ts` yields `src mcp handler ts`, and `2fa` yields `fa` (Requirement 2). `handler Handler` yields `handler` (Requirement 7). The empty string and a whitespace-only string each yield the empty string (Requirement 8). Source requirement 16 is tested end to end by subplan 7 (`shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md`), not here.
- `src/memory/query.test.ts`, colocated and pure, asserting the exact emitted strings. `hello` yields `"hello"` (Requirement 10). `"exact phrase"` yields `"exact phrase"` (Requirement 11). `foo*` yields `"foo"*`, and `*` yields `"*"` (Requirement 12). `a AND (b OR c)` yields `"a" AND ("b" OR "c")` (Requirements 13 and 14). `a OR b AND c` yields `"a" OR "b" AND "c"` (Requirement 14). `a b` yields `"a" AND "b"`, and `and or not` yields `"and" AND "or" AND "not"` (Requirement 13). `a OR b AND NOT c` yields `"a" OR "b" NOT "c"`, and both `a AND NOT b` and `a NOT b` yield `"a" NOT "b"` (Requirements 14 and 15). The feature's example `"exact phrase" OR prefix* AND NOT term` yields `"exact phrase" OR "prefix"* NOT "term"` (Requirement 15).
- The same file pins the punctuation and group rules. `src/mcp/handler.ts` yields `"src/mcp/handler.ts"`, `foo()` yields `"foo()"`, and `(foo())` yields `("foo()")` (Requirements 16 and 17). `(a OR b)` yields `("a" OR "b")` (Requirement 16). `(NOT a)` refuses with `dangling operator`, because the parentheses split off first.
- Refusal cases, each asserting `{ error }` and no `match` (Requirements 9, 19, and 21). `"unbalanced` returns `unbalanced quote` (Requirements 11 and 19). `AND "unclosed` returns `unbalanced quote`, because the tokenizer runs first (Requirement 20). `(a OR b` and `b)` return `unbalanced parentheses` (Requirements 16 and 19). `()` returns `dangling operator` (Requirement 16). `AND b`, `a OR`, `NOT term`, `a OR NOT b`, and `a AND NOT` return `dangling operator` (Requirement 19). A missing, empty, or whitespace-only query returns `empty query`, and so does `""` (Requirements 11 and 19).
- One test in the same file runs five representative translations, including `src/mcp/handler.ts`, `foo*`, and `a OR b AND NOT c`, against an in-memory FTS5 table (`new DatabaseSync(':memory:')` from `node:sqlite`) and asserts that no query raises a syntax error (Requirements 12 and 18). It touches no file on disk.
- The refusal sentence is not tested here. Subplan 7 tests it, and subplan 4 tests the index behavior of the split column.

## Out of scope

- The refusal sentence `Invalid memory search: <problem>. Example: ...`, which subplan 7 builds (`shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md`).
- Binding the query to SQL and running it (subplan 4).
- Ranking. Ordering comes from BM25 in subplan 4.
- A configurable tokenizer, stemming, and any language handling beyond the ASCII grammar above. Non-ASCII letters are not identifier characters here.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes. This proves only that lint, typecheck, and the touched tests are green, so it is not sufficient proof on its own.
2. Reading check: open `src/memory/query-tokens.ts` and `src/memory/query.ts` and confirm that user text reaches a returned string only inside quotes, or as `AND`, `OR`, `NOT`, parentheses, and the trailing `*` of a prefix term, and that neither file builds a `MATCH` or SQL string. A failure looks like a template literal that interpolates a raw word, or any SQL text in these two files.
3. Concrete manual check: run `npx vitest run src/memory/query.test.ts src/memory/identifiers.test.ts`. Confirm that the case for `"unbalanced` reports `unbalanced quote`, and that the case for `src/mcp/handler.ts` reports `"src/mcp/handler.ts"` as one quoted string. A failure looks like an FTS5 syntax error text, a column filter, or a refusal where a quoted term is expected.
