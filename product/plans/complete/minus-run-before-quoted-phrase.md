# Read a run of minus characters before a quoted phrase as NOT

**Complexity: 2/10** — ~6 added production lines, 1 file, 5 requirements, 6 scenarios (p=4.28)

## Goal

A memory search query that writes a doubled minus before a quoted phrase, `alpha --"beta"`, returns the rows holding `beta`, while `alpha --beta` excludes them. The run `--` holds no letter or number, so the tokenizer drops it, and `opensNegation` accepts only a single minus before the quote, so the phrase reads as one more required term. The query raises no error that would reveal the inversion. This plan makes a run made only of minus characters before a quoted phrase read as `NOT`, as a run of minus characters before a word already does.

## Requirements

1. `alpha --"beta"` translates to `"alpha" NOT "beta"`, as the entry's proposal states.
2. `alpha ---"beta"`, a longer run of minus characters, translates to `"alpha" NOT "beta"`, because the translation no longer depends on how many minus characters precede the quote.
3. `alpha --"beta"` returns the same FTS5 rows as `alpha AND NOT beta`.
4. A run that holds a letter before the quote, such as `alpha -x"beta"`, keeps its current translation, because the proposal says a segment that holds a letter stays unchanged.
5. `--"beta"` at the start of a query and `alpha (--"beta")` are refused with `dangling operator`, as their single-minus forms are today.

## Design decisions

- `opensNegation` reads the segment from the run start to the quote, removes its leading `(` characters, and reports a negation when what remains is non-empty and holds only `-` characters. This follows the entry's proposal and Assumption 2.
- Only leading `(` characters are removed, because `runTokens` strips only leading `(` characters before `wordTokens` reads a minus. This follows Assumption 3.
- The doc comment on `opensNegation` is rewritten to state the run-of-minus rule, because its current text names a single minus.
- No change to `runTokens`, `wordTokens`, or the parser in `src/memory/query.ts`. The dropped `--` run already yields no token, so the fix stays in `opensNegation`. This follows Assumption 1.

## Preserved behavior

1. `alpha -"beta"` keeps translating to `"alpha" NOT "beta"`. Negative assertion: a single minus before a quote must not stop reading as `NOT`. Named test: the `translates` row `alpha -"beta"` in `src/memory/query.test.ts`.
2. `alpha - "beta"` keeps translating to a match of both words. Negative assertion: a minus separated from the quote by whitespace must not read as `NOT`. Named test: the FTS5 row check `alpha - "beta"` in `src/memory/query.test.ts`.
3. `"x"-"beta"` keeps translating to `"x" NOT "beta"`. Negative assertion: a minus that opens its run after a quoted phrase must not stop reading as `NOT`. Named test: the `translates` row `"x"-"beta"` in `src/memory/query.test.ts`.
4. `alpha-"beta"` keeps translating to `"alpha-" AND "beta"`. Negative assertion: a minus written inside a word must not read as `NOT`. Named test: the `translates` row `alpha-"beta"` in `src/memory/query.test.ts`.
5. `alpha (-"beta")` stays refused as `dangling operator`. Negative assertion: the single minus after an open group must not gain a different reading. Named test: the `reports a dangling operator or an empty group` case in `src/memory/query.test.ts`.
6. `alpha -("beta")` keeps translating to `"alpha" NOT ("beta")`. Negative assertion: a minus before an open group must not be read by the quoted-phrase path. Named test: the `translates` row `alpha -("beta")` in `src/memory/query.test.ts`.

## Assumptions

1. `src/memory/query-tokens.ts:117-122` defines `wordTokens`, which drops a run with no letter or number, so the run `--` before a quote yields no token today.
2. `src/memory/query-tokens.ts:66-73` defines `opensNegation`, which requires `query.charAt(minusAt) === '-'` for the single character before the quote and an empty remainder once `(` characters are removed from the segment before it.
3. `src/memory/query-tokens.ts:81-84` defines `runTokens`, which strips only leading `(` characters before `wordTokens` reads a minus.
4. `src/memory/query-tokens.ts:47` calls `opensNegation(query, runStart, index)` only when `phraseToken` returned a phrase, so a dropped phrase such as `--"&"` gains no `NOT`.
5. `alpha --beta` translates to `"alpha" NOT "-beta"` today, because `wordTokens` reads one leading minus as `NOT` and keeps the second in the word.

## Existing functionality

1. `opensNegation` at `src/memory/query-tokens.ts:66`, which this plan changes in place.
2. The `translates` table at `src/memory/query.test.ts:11` and the `parseMemoryQuery against FTS5` case at `src/memory/query.test.ts:121`, which already hold the single-minus rows and row checks.
3. The agent memory spec paragraph on a minus before a word or phrase at `product/specs/agent-memory.md:11`.

## Implementation steps

1. In `src/memory/query-tokens.ts`, rewrite `opensNegation` so it reads the slice from the run start to the quote, removes its leading `(` characters, and returns whether the remainder is non-empty and holds only `-` characters. Rewrite its doc comment to match. `src/memory/query-tokens.ts` is 155 lines and stays under the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/memory/query.test.ts`, add the translation rows, refusal cases, and FTS5 row check listed in Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-memory.md`, extend the minus sentence in the Search queries section so a run of minus characters before a quoted phrase reads as `NOT`. No source file changes in this step.

## User interface

None. The change alters the parser's output for memory search queries, and no surface renders or operates it yet.

## Tests

In `src/memory/query.test.ts`:

1. Add `['alpha --"beta"', '"alpha" NOT "beta"']` to the `translates` table. Covers Requirement 1.
2. Add `['alpha ---"beta"', '"alpha" NOT "beta"']` to the `translates` table. Covers Requirement 2.
3. Add `['alpha -x"beta"', '"alpha" NOT "x" AND "beta"']` to the `translates` table. Covers Requirement 4.
4. In the `parseMemoryQuery against FTS5` case, add `expect(rowids(translate('alpha --"beta"'))).toEqual(rowids(translate('alpha AND NOT beta')))`. Covers Requirement 3.
5. Add `'--"beta"'` and `'alpha (--"beta")'` to the `reports a dangling operator or an empty group` case. Covers Requirement 5.

The existing rows named under Preserved behavior stay untouched.

## Out of scope

- Sharing one predicate for whether a minus opens a run between the word and quoted-phrase paths, which is a separate backlog entry.
- Changing how a minus run before a word is read, including `alpha --beta`.
- Help pages and user or developer documentation, because no command, flag, or key binding changes.
- The memory search command or tool, which do not yet call the parser.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it reports no lint, typecheck, or test failure.

Then run this check, which drives the parser that the search tool will call:

```
npx tsx -e "import('./src/memory/query.ts').then((m) => { for (const q of ['alpha --\"beta\"', 'alpha ---\"beta\"', 'alpha -\"beta\"', 'alpha -x\"beta\"', '--\"beta\"', 'alpha (--\"beta\")']) console.log(q, JSON.stringify(m.parseMemoryQuery(q))) })"
```

A reader should see `alpha --"beta"` and `alpha ---"beta"` return a match of `"alpha" NOT "beta"`, `alpha -"beta"` unchanged, `alpha -x"beta"` return `"alpha" NOT "x" AND "beta"`, and `--"beta"` and `alpha (--"beta")` return `dangling operator`. A failure looks like `alpha --"beta"` returning `"alpha" AND "beta"`, which is the bug this plan fixes.
