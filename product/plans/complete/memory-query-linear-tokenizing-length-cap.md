# Make memory query tokenizing linear and cap the query length

**Complexity: 3/10** — ~10 added lines, 1 production file, 6 requirements, 6 test scenarios (p=4.48)

The trailing-close loop in `runTokens` recounts the `(` and `)` characters of the shrinking run on every pass, so a run of `n` closing parentheses costs about `n` squared work, and `tokenizeMemoryQuery` applies no length bound before doing it. This plan replaces the loop with one balance computed for the run and an index walk from its end, so each character is visited once, and adds a maximum query length checked before any tokenizing, refused with a new problem name, `query too long`. The parser has no caller outside its own tests at HEAD, so no user can reach the new refusal yet.

## Requirements

1. A query longer than 1000 characters is refused with `{ error: 'query too long' }` before any word is tokenized. Source: the entry's Proposal, "Add a maximum query length checked at the top of `tokenizeMemoryQuery`, returning a new problem name".
2. The new name `query too long` is a member of the `TokenizeResult` error union and of the `MemoryQueryProblem` union, both declared in `src/memory/query-tokens.ts`. Source: the entry's Proposal, "returning a new problem name that is added to the `TokenizeResult` error union and to `MemoryQueryProblem`, both in the same file".
3. A query of exactly 1000 characters is not refused for its length, so `'a'.repeat(1000)` translates to `"aaa…"` with the same 1000 letters. Source: the entry's Proposal, "a maximum query length", which makes the cap an inclusive bound.
4. The unmatched closing parentheses at the end of a word run are stripped by one walk from the run's end that visits each character once, and the walk strips no more `)` than the run's count of `)` exceeds its count of `(`. Source: the entry's Proposal, "replace it with one count of `(` and `)` for the run and an index walk from the end that decrements a balance, so each character is visited once".
5. A run of several tens of thousands of `)` characters is refused as `{ error: 'query too long' }` without tokenizing. Source: the entry's Proposal, "a run of several tens of thousands of `)` characters and asserts a refusal returned promptly".
6. The refusal for `b)`, the translations of `(foo())` and `foo()`, and the other existing translations and refusals stay unchanged. Source: the entry's Proposal, "keep the `b)`, `(foo())`, and `foo()` translations passing unchanged".

## Design decisions

- Measure the cap in `query.length`, which counts UTF-16 code units, and set it to 1000. The entry names no value. A person's search phrase is far shorter than 1000 characters, and at that bound even the old quadratic walk costs about a million steps, so the cap also bounds the worst case (Assumption 3).
- Name the refusal `query too long`. The entry asks for a new name but gives no string, so this plan picks one in the style of the existing `nested too deeply` refusal, which is a short phrase naming the limit that was passed.
- Check the length once at the top of `tokenizeMemoryQuery`, before the loop, so an oversized query produces no tokens and costs constant time to refuse.
- In `runTokens`, keep the leading-open loop as it is. Replace only the trailing loop: compute the balance of `)` minus `(` over the run once with the existing `countOf` helper, then walk from the end while the character is `)` and the balance is positive, decrementing the balance each time. The number of stripped closes is the number of characters the walk removed.
- Leave `group` and `parseOr`, `parseAnd`, and `parseNot` in `src/memory/query.ts` untouched. The nested-open recursion has its own entry, and the entry's Proposal excludes it.

## Preserved behavior

1. The translation of `foo()` keeps `"foo()"`. The negative assertion is that the walk must not strip the `)` of a word whose parentheses are already balanced. The pinning test is the `translates "foo()"` case in `src/memory/query.test.ts`.
2. The translation of `(foo())` keeps `("foo()")`. The negative assertion is that the walk must not strip the inner `)` of the balanced word, nor drop the surrounding group. The pinning test is the `translates "(foo())"` case in `src/memory/query.test.ts`.
3. The refusal for `b)` keeps `{ error: 'unbalanced parentheses' }`. The negative assertion is that a single unmatched `)` must not be reported as `query too long` or as a dangling operator. The pinning test is `reports unbalanced parentheses` in `src/memory/query.test.ts`.
4. The refusal for `()` keeps `{ error: 'dangling operator' }`. The negative assertion is that an empty group must not start reporting the new name. The pinning test is `reports a dangling operator or an empty group` in `src/memory/query.test.ts`.

## Assumptions

1. The parser has no caller outside its own tests. `src/memory/query.test.ts:3` "import { parseMemoryQuery } from './query.js';" is the only import of `parseMemoryQuery` anywhere in `src/`, `web/src/`, or `scripts/`, so the new refusal reaches no user yet.
2. Every tokenized word run goes through `runTokens`. `src/memory/query-tokens.ts:43` "tokens.push(...runTokens(query.slice(index, end)));" is the only call, so rewriting `runTokens` changes every word in the query and nothing else.
3. Legitimate search queries are short. The entry's Proposal Risk accepts that a legitimately long query is refused, and a memory search takes "a short query" as `specs/agent-memory.md` states in its opening paragraph, so a 1000-character bound refuses no real search.
4. `countOf` counts code points equal to `(` or `)`. `src/memory/query-tokens.ts:87` "return [...text].filter((candidate) => candidate === char).length;" counts only those two ASCII characters, which surrogate pairs never equal, so a balance computed from it matches a count over UTF-16 code units.

## Existing functionality

1. The `countOf` helper in `src/memory/query-tokens.ts:87` "function countOf(text: string, char: string): number {" already counts a character in a string, so the balance reuses it.
2. The `repeat` helper in `src/memory/query-tokens.ts:91` "function repeat(token: MemoryToken, count: number): MemoryToken[] {" already builds the open and close token runs, so the walk's result feeds it unchanged.
3. The `QueryProblem` path in `src/memory/query.ts:28` "return cursor.index < cursor.tokens.length ? { error: 'unbalanced parentheses' } : { match };" already turns a tokenizer error into a returned refusal through `if ('error' in tokenized) return tokenized;` at `src/memory/query.ts:23`, so the new length refusal needs no change in the parser.
4. The `translates` table in `src/memory/query.test.ts:12` "it.each([" already holds the translations that must keep passing, so the regression rows need no new fixture.

## Implementation steps

1. In `src/memory/query-tokens.ts`, add `'query too long'` to the `MemoryQueryProblem` union on lines 1 to 6, and extend the `TokenizeResult` error union on line 20 to `{ error: 'unbalanced quote' | 'query too long' }`. Declare a module-level constant of 1000 next to the other module-level constants. Run `$janissary/scripts/run.mjs check-diff`.
2. In `tokenizeMemoryQuery` on line 28, before the loop, return `{ error: 'query too long' }` when `query.length` exceeds the constant. Add the tests for requirements 1, 3, and 5 described under Tests. Run `$janissary/scripts/run.mjs check-diff`.
3. In `runTokens` on lines 56 to 70, keep the leading-open loop, and replace the trailing loop on lines 63 to 67 with one balance computed from the remaining run and an index walk from its end. Derive the word text from the run without the stripped closes, and leave the return statement's shape unchanged. Add the test for requirement 4 described under Tests. Run `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/agent-memory.md` by adding one paragraph to its Search queries section, after the paragraph about nesting depth. The paragraph states that a query longer than 1000 characters is refused with `query too long`, and that such a query gets no partial result while a shorter query is unaffected. Run `$janissary/scripts/run.mjs check-diff`.

The file list is `src/memory/query-tokens.ts`, `src/memory/query.test.ts`, and `product/specs/agent-memory.md`. Each step leaves the tree green, because the new name is only added to the unions in step 1, and the new check and walk are each covered by their own tests in the step that introduces them.

## User interface

None. The parser has no caller at HEAD, so the change adds no surface the user sees or operates.

## Tests

All new cases go in `src/memory/query.test.ts`, mirroring the existing `it(...)` and `toEqual` style. The timing of the long run is not asserted, because a wall-clock limit is flaky on CI. The length refusal is what makes the long run cheap, and the within-cap case below exercises the new walk.

1. Requirement 1: a case in the `parseMemoryQuery refusals` block that expects `parseMemoryQuery('a'.repeat(1001))` to equal `{ error: 'query too long' }`.
2. Requirement 3: a case in the `parseMemoryQuery translations` block, or beside it, that expects `translate('a'.repeat(1000))` to be the quoted word of the same 1000 letters.
3. Requirement 5: a case in the `parseMemoryQuery refusals` block that expects `parseMemoryQuery(')'.repeat(50000))` to equal `{ error: 'query too long' }`.
4. Requirement 4: a case in the `parseMemoryQuery refusals` block that feeds `'a' + ')'.repeat(999)`, a run inside the cap whose 999 closes the walk must all strip, and expects `{ error: 'unbalanced parentheses' }`. If the walk stripped none of them, the word would keep its `)` characters and the query would translate instead of being refused, so the case fails.
5. Requirement 2 is covered by the type check of step 1 and by the literal name in the cases in Tests 1 and 3.
6. Requirement 6: the existing `translates` rows for `foo()` and `(foo())`, the `b)` case in `reports unbalanced parentheses`, and the `()` case in `reports a dangling operator or an empty group` stay unchanged and must keep passing. The existing depth case `refuses a query nested past the depth limit instead of overflowing the stack` feeds 5000 `(` characters, which now exceed the length cap and would be refused as `query too long` before the depth check runs. Its input is reduced to 500 `(` characters, which is still past the 100-group limit and within the cap, so its expected `nested too deeply` refusal and its name stay unchanged.

## Out of scope

- The recursion on nested `(` in `group`. It has its own pull request backlog entry, and this plan does not touch `src/memory/query.ts`.
- Any change to how `(` characters are tokenized, to the leading-open loop, or to the operator and word rules.
- Wiring the parser into a search path, or any change to `searchMemory` or the MCP tool.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`. The refusal is internal until a search path uses the parser.
- Help pages. `help/` describes no memory query syntax, so no help changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `npx vitest run src/memory/query.test.ts --reporter verbose` and confirm that the length refusal, the boundary case at 1000, the 50000-character refusal, and the 999-close case all pass with their names listed. To confirm the walk is exercised, temporarily change the walk so that it strips one `)` fewer than the balance allows, rerun the same command, and confirm the `unbalanced parentheses` case or the `foo()` translation fails, then restore the walk. A reader who sees the cases pass with the walk in place and fail without it has verified the change.
