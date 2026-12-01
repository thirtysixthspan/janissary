# Read a minus before an opening parenthesis as NOT for the group it opens

**Complexity: 3/10** — ~14 added production lines, 1 file, 7 requirements, 8 scenarios, 2 new units (p=4.77)

## Goal

A memory search query such as `alpha -("beta")` is a valid query that asks for records holding `alpha` but not the group `beta`. Today the tokenizer drops the `-(` run because it holds no letter or digit, takes its open parenthesis with it, and refuses the query as `unbalanced parentheses`, a problem that names the wrong fault. An agent that wraps a negated phrase in a group then drops the parentheses and retries with a query whose meaning has changed. This plan makes a minus before an opening parenthesis read as `NOT` for the group that follows, and keeps every unbalanced query refused.

## Requirements

1. `alpha -("beta")` translates to `"alpha" NOT ("beta")`, as the entry's proposal states: a word, `NOT`, an open group, a phrase, and a close group.
2. `-("beta")` at the start of a query is refused with `dangling operator`, because the `NOT` has no operand before it.
3. `alpha -("beta" OR "gamma")` translates to `"alpha" NOT ("beta" OR "gamma")`, so the negated group holds a whole `OR` expression.
4. `alpha -(beta OR gamma)`, the word form of the same query, translates to `"alpha" NOT ("beta" OR "gamma")` rather than being refused as `unbalanced parentheses`. The entry says the change must cover it too.
5. `alpha -(beta)` keeps its current translation, `"alpha" NOT "(beta)"`, because its parentheses close inside the same run.
6. `alpha -(beta` leaves a group unclosed, so it is refused with `unbalanced parentheses`. This follows from requirement 4 and from the rule that only genuinely unbalanced input is refused.
7. A query whose negated group matches FTS5 rows returns those rows: `alpha -("beta")` returns the same rows as `alpha AND NOT beta`, and `alpha -("beta" OR "gamma")` returns only the row holding `alpha` and neither word.

## Design decisions

- A run that begins with `-(` reads its minus as `NOT` and its parenthesis as an open group only when the run itself holds more `(` characters than `)` characters. This follows Assumption 1, where `runTokens` already decides a trailing `)` from the run's own balance. It keeps `alpha -(beta)` on its current word form, as Requirement 5 requires.
- The `NOT` for a `-(` run comes from the run path in `runTokens`, not from `opensNegation`. The quoted-phrase path is left unchanged, because `opensNegation` reads the character before a quote and a `(` there never holds a minus. This follows Assumption 3.
- The run path keeps its current treatment of leading `(` characters, which become `OPEN` tokens, so the negated form reuses that rule rather than a second copy of it. This follows Assumption 1.
- No change to `wordTokens`, `opensNegation`, or the parser in `src/memory/query.ts`. The fix stays in the tokenizer, where the entry locates the fault.

## Preserved behavior

1. `alpha -"beta"` and `alpha -beta` keep translating to `"alpha" NOT "beta"`. Negative assertion: a minus before a quote or a word must not emit an `open` token or a `(` in the output. Named test: the `translates` row `alpha -"beta"` in `src/memory/query.test.ts`.
2. `alpha (-"beta")` stays refused as `dangling operator`. Negative assertion: the run `(-` must not gain a `NOT` that follows an open group and parses as a match. Named test: the `reports a dangling operator or an empty group` case in `src/memory/query.test.ts`.
3. `alpha - beta` keeps translating to `"alpha" AND "beta"`. Negative assertion: a lone `-` with no letter or digit must not become a `NOT` operator. Named test: the `translates` row `alpha - beta` in `src/memory/query.test.ts`.
4. `-beta` stays refused as `dangling operator`. Negative assertion: a leading minus must not translate to a match. Named test: the `reports a dangling operator or an empty group` case in `src/memory/query.test.ts`.
5. `alpha-"beta"` keeps translating to `"alpha-" AND "beta"`. Negative assertion: a minus written inside a word must not read as `NOT`. Named test: the `translates` row `alpha-"beta"` in `src/memory/query.test.ts`.
6. `(a OR b` and `b)` stay refused as `unbalanced parentheses`. Negative assertion: an unmatched parenthesis must not translate to a match. Named test: the `reports unbalanced parentheses` case in `src/memory/query.test.ts`.

## Assumptions

1. `src/memory/query-tokens.ts:81-96` defines `runTokens`, which strips every leading `(` into `OPEN` tokens with `while (rest.startsWith('('))`, and strips a trailing `)` only while `balance > 0`, where `balance` is `countOf(rest, ')') - countOf(rest, '(')` for that run alone.
2. `src/memory/query-tokens.ts:103-108` defines `wordTokens`, which reads a leading `-` as `NOT` only when `TERM_CHARACTER.test(run)` holds, so the run `-(` yields no `NOT` today.
3. `src/memory/query-tokens.ts:66-73` defines `opensNegation`, which requires `query.charAt(minusAt) === '-'` for the character directly before a quote, so a `-(` run before a quote gets its `NOT` only from the run path.
4. `src/memory/query.ts:85` throws `unbalanced parentheses` when `group` finds no `close` token after its inner expression, which is why the open group of Requirement 4 must be matched by a close token.
5. `src/memory/query.ts:57-59` (`parseNot`) accepts any operand after `NOT`, including an `open` token through `parsePrimary` at `src/memory/query.ts:76`, so `NOT (` parses as a negated group.
6. Today `alpha -(beta)` translates to `"alpha" NOT "(beta)"`, confirmed by calling `parseMemoryQuery` on the branch head. Its `(` stays inside the word because `runTokens` at `src/memory/query-tokens.ts:84` sees no leading `(`.
7. Today `alpha -("beta")` and `alpha -(beta OR gamma)` are refused as `unbalanced parentheses`, confirmed the same way.

## Existing functionality

1. `runTokens` at `src/memory/query-tokens.ts:81`, whose leading-`(` and run-balance logic the negated form reuses by calling it on the run after the minus.
2. `wordTokens` at `src/memory/query-tokens.ts:103`, which keeps its existing `NOT` rule for a minus before a word.
3. `countOf` at `src/memory/query-tokens.ts:135`, which counts `(` and `)` characters in a run.
4. The `NOT` and `OPEN` token constants at `src/memory/query-tokens.ts:23` and `:25`.
5. `src/memory/query.test.ts` `translates` table at line 12 and the `parseMemoryQuery against FTS5` case at line 115, which already check translations and FTS5 row sets for minus forms.

## Implementation steps

1. In `src/memory/query-tokens.ts`, split `runTokens` into two functions. The new `runTokens` checks whether the run opens a negated group and, if so, emits `NOT` followed by the tokens of the run without its leading minus. Otherwise it returns the tokens of the run as today. The existing body moves unchanged into a helper that strips leading `(` characters, balances trailing `)` characters, and maps the middle through `wordTokens`. Add one predicate beside them that reports whether a run starts with `-(` and holds more `(` than `)` characters. Keep the doc comment on the predicate short and state the run-local balance rule. Add no comment beyond that. Run `$janissary/scripts/run.mjs check-diff` after this step; the existing tests must stay green because no existing run changes shape except `-(` runs.
2. In `src/memory/query.test.ts`, add the translation rows, refusal cases, and FTS5 row checks listed in Tests. Run `$janissary/scripts/run.mjs check-diff` after this step.
3. In `product/specs/agent-memory.md`, extend the minus paragraph in the Search queries section with one sentence for a minus before an opening parenthesis. Run `$janissary/scripts/run.mjs check-diff` after this step if any file under `src/` or `web/src/` changed; otherwise the spec edit needs no check run.

`src/memory/query-tokens.ts` is 141 lines today and stays well under the 200-line `max-lines` limit after the split. The file must not be compacted to make room.

## User interface

None. The change alters the parser's output for memory search queries. No surface renders or operates it yet, so no UI surface is modified or created.

## Tests

In `src/memory/query.test.ts`:

1. Add `['alpha -("beta")', '"alpha" NOT ("beta")']` to the `translates` table. Covers Requirement 1.
2. Add `['alpha -("beta" OR "gamma")', '"alpha" NOT ("beta" OR "gamma")']` to the `translates` table. Covers Requirement 3.
3. Add `['alpha -(beta OR gamma)', '"alpha" NOT ("beta" OR "gamma")']` to the `translates` table. Covers Requirement 4.
4. Add `['alpha -(beta)', '"alpha" NOT "(beta)"']` to the `translates` table. Covers Requirement 5.
5. Add `'-("beta")'` to the `reports a dangling operator or an empty group` case, asserting `dangling operator`. Covers Requirement 2.
6. Add `'alpha -(beta'` to the `reports unbalanced parentheses` case, asserting `unbalanced parentheses`. Covers Requirement 6.
7. In the `parseMemoryQuery against FTS5` case, add `expect(rowids(translate('alpha -("beta")'))).toEqual(rowids(translate('alpha AND NOT beta')))`, covering Requirement 7 for the single-word group.
8. In the same case, add `expect(rowids(translate('alpha -("beta" OR "gamma")'))).toEqual([6])`, covering Requirement 7 for the `OR` group. Row 6 is the one row that holds `alpha` and neither word.

The existing rows `alpha -"beta"`, `alpha-"beta"`, `alpha - beta`, `alpha (-"beta")`, `-beta`, `(a OR b`, and `b)` stay unchanged, as Preserved behavior requires.

## Out of scope

- The doubled minus before a quoted phrase, `alpha --"beta"`, which is a separate backlog entry.
- Consolidating the minus-opens-a-run rule shared by `opensNegation` and `runTokens`, which is a separate backlog entry.
- Changing how a balanced `-(beta)` is written. It keeps its word form, `"(beta)"`, because the entry says its translation stays as it is.
- Any change to `wordTokens`, `opensNegation`, or the parser in `src/memory/query.ts`.
- Help pages and user or developer documentation. No command, flag, or key binding changes, and `documentation/` is owned by `update-documentation.md`.
- The memory search command or tool, which do not yet call the parser.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it reports no lint, typecheck, or test failure.

Then run this check, which drives the parser that the search tool will call:

```
npx tsx -e "import('./src/memory/query.ts').then((m) => { for (const q of ['alpha -(\"beta\")', 'alpha -(beta OR gamma)', 'alpha -(beta)', '-(\"beta\")', 'alpha -(beta', 'alpha (-\"beta\")']) console.log(q, JSON.stringify(m.parseMemoryQuery(q))) })"
```

A reader should see `alpha -("beta")` and `alpha -(beta OR gamma)` both return a match of `"alpha" NOT ("beta")` and `"alpha" NOT ("beta" OR "gamma")` respectively, `alpha -(beta)` returns `"alpha" NOT "(beta)"`, `-("beta")` returns `dangling operator`, `alpha -(beta` returns `unbalanced parentheses`, and `alpha (-"beta")` still returns `dangling operator`. A failure looks like `alpha -("beta")` returning `unbalanced parentheses`, which is the bug this plan fixes, or `alpha -(beta)` returning a `("beta")` group, which would mean a balanced group was changed.
