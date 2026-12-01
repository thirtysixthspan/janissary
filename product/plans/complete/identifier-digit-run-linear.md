# Make the identifier splitter linear in the length of a digit run

**Complexity: 2/10** — ~3 added production lines, 1 file, 5 requirements, 9 test scenarios (p=4.29)

## Goal

`splitIdentifiers` in `src/memory/identifiers.ts` matches its identifier runs with `/\p{Nd}*[\p{L}_][\p{L}\p{M}\p{N}_]*/gu`. A run of n decimal digits with no letter costs about n squared steps, because the engine retries from every start position and backtracks through every digit at each one, and nothing bounds the input length. Once the memory store passes record and update content through this splitter, one stored memory holding a long digit run stalls the synchronous event loop for every tab and agent. This plan replaces the pattern with a single linear scan for maximal runs of letters, marks, numbers, and underscores, and keeps a run only when a plain test finds a letter or underscore in it. The result is linear in the input length, and every identifier the splitter already yields stays the same.

## Requirements

1. `splitIdentifiers` on a string of 100000 decimal digits returns the empty string. The check runs inside the normal vitest timeout, which the current pattern would exceed (source: the entry "a long run of decimal digits makes the identifier splitter's regex take quadratic time").
2. A maximal run of letters, combining marks, numbers, and underscores that holds no letter and no underscore yields nothing, so `123` and `123 -- ()` yield nothing (source: `src/memory/identifiers.test.ts`, the test "yields the empty string for empty, blank, or identifier-free input").
3. A digit-only run beside a word yields only the word, so `123 handler` yields `handler`.
4. A run holding a letter or underscore stays whole and is split by the existing rules, so `2fa` yields `2fa` and `404Handler` yields `404handler 404 handler`.
5. A run that opens with a combining mark or a non-decimal number keeps that character inside its run, so `́abc` yields `́abc` and `²fa` yields `²fa`. The entry asks for the chosen result to be pinned where it differs from the current pattern, which starts a run at the first letter and so yields `abc` and `fa`.

## Design decisions

- The run pattern drops its leading `\p{Nd}*` alternative and becomes a maximal `[\p{L}\p{M}\p{N}_]+` run, so the engine performs one left-to-right scan with no retry from inner positions (Assumption 1).
- The letter-or-underscore requirement moves out of the pattern into a plain `test` on each run, the style `UPPER_LETTER`, `LOWER_LETTER`, and `DECIMAL_DIGIT` already use, so the pattern carries no second quantified part (Assumption 2).
- A run that opens with a combining mark or a non-decimal number keeps that character, because the maximal-run rule has no start rule. This is the chosen result for requirement 5. It differs from the current pattern for runs that start with such a character, and the difference is pinned by a test.
- Splitting within a kept run reuses `splitRun` unchanged, so the camelCase, acronym, digit-boundary, and underscore rules are not touched.

## Preserved behavior

1. A camelCase identifier yields its whole lowercase form and then its parts. Negative assertion: `validateQuestionArgs` must not yield the whole form alone or drop any of its parts. Pinning test: "yields the whole camelCase identifier followed by its parts".
2. A digit-led token that holds a letter stays one whole word. Negative assertion: `2fa` must not split into a digit and a letter or drop its letter. Pinning test: "splits on punctuation and keeps a digit-led token whole".
3. A leading digit run before a camelCase boundary stays whole and then splits at the boundary. Negative assertion: `404Handler` must not lose its digit prefix or fail to split at `Handler`. Pinning test: "keeps a leading digit run whole and splits it at a camelCase boundary".
4. Identifier-free input, including a digit-only run such as `123 -- ()`, yields the empty string. Negative assertion: a digit-only run must not yield itself as a word. Pinning test: "yields the empty string for empty, blank, or identifier-free input".
5. An underscore run keeps its whole form and splits on each underscore. Negative assertion: `snake_case_name` must not lose the underscores from its whole form or drop a part. Pinning test: "keeps underscores in the whole form and splits on them".

## Assumptions

1. The current run pattern is the only matcher for identifier runs. `src/memory/identifiers.ts:1` `const IDENTIFIER_RUN = /\p{Nd}*[\p{L}_][\p{L}\p{M}\p{N}_]*/gu;` is read only at `src/memory/identifiers.ts:8` `const runs = text.match(IDENTIFIER_RUN) ?? [];`.
2. The run-level test follows the existing plain-test helpers. `src/memory/identifiers.ts:2` `const UPPER_LETTER = /\p{Lu}/u;` is a regex used with `.test` and no quantifier chain, so a sibling `const` tested per run adds no nested quantifier.
3. No caller of the splitter exists at HEAD. `grep` of `./src` finds `splitIdentifiers` only in `src/memory/identifiers.ts:6` `export function splitIdentifiers(text: string): string {` and its test file, so a change to the run rule has no other consumer to update in this branch.
4. The lint gate does not flag the quadratic shape. `eslint.config.mjs:109` `'security/detect-unsafe-regex': 'error',` flags nested quantifiers, and the current pattern has none, so the lint gate passes it. The new pattern has one `+` over one class, so it is accepted too.
5. The old pattern is quadratic on digit runs. Measured in planning on the Node runtime of this checkout, `/\p{Nd}*[\p{L}_][\p{L}\p{M}\p{N}_]*/gu` matched a run of 20000 digits in about 203 ms and a run of 100000 digits in about 5009 ms, while the new pattern matched a run of 100000 digits in under 1 ms.

## Existing functionality

1. `splitRun` at `src/memory/identifiers.ts:14` `function splitRun(run: string): string[] {` splits one kept run into lowercase parts, and the change reuses it unchanged.
2. `UPPER_LETTER` at `src/memory/identifiers.ts:2` `const UPPER_LETTER = /\p{Lu}/u;` is the plain-test pattern the new run-level check follows.
3. The vitest case style at `src/memory/identifiers.test.ts` `describe('splitIdentifiers', () => {` with one `it(...)` per behavior and `expect(splitIdentifiers(...)).toBe(...)` assertions is reused for the new cases.

## Implementation steps

1. In `src/memory/identifiers.ts`, replace `IDENTIFIER_RUN` with a pattern matching each maximal run of letters, combining marks, numbers, and underscores, with no leading digit alternative. Add a sibling constant that matches one letter or underscore, the plain test used for the filter. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. In `splitIdentifiers`, skip any run for which the letter-or-underscore test fails, before the run's whole form is added and before it is split. Leave `splitRun`, `startsPart`, and the helper predicates unchanged. Run `$janissary/scripts/run.mjs check-diff` after this step.
3. In `src/memory/identifiers.test.ts`, add the tests listed under Tests, using escapes such as `'́abc'` for the combining mark so the source shows the character. Run `$janissary/scripts/run.mjs check-diff` after this step, and confirm every existing case still passes with its current expectation.
4. The change touches no spec and no help page, because `product/specs/agent-memory.md` describes the query language and does not describe identifier splitting, and no command, flag, or key binding changes.

## User interface

This change adds and changes no user interface. The splitter is a pure function with no caller at HEAD, so no screen, panel, key binding, or message changes.

## Tests

In `src/memory/identifiers.test.ts`, under the `splitIdentifiers` describe block:

- Requirement 1: a case `splitIdentifiers('1'.repeat(100000))` expecting `''`, named for a run of 100000 decimal digits yielding the empty string.
- Requirement 3: a case `splitIdentifiers('123 handler')` expecting `'handler'`, named for a digit-only run beside a word.
- Requirement 5: a case `splitIdentifiers('́abc')` expecting `'́abc'`, and a case `splitIdentifiers('²fa')` expecting `'²fa'`, named for a run that opens with a combining mark or a non-decimal number keeping that character in its run.

Requirements 2 and 4 are already pinned by the existing cases named in Preserved behavior, so they need no new case. The existing `2fa`, `404Handler`, and identifier-free cases must keep their current expectations unchanged.

## Out of scope

- Changing how a capital after a caseless-script letter splits, which the separate backlog entry "a capital that follows a caseless-script letter" covers.
- Changing the query translator in `src/memory/query-tokens.ts` or `src/memory/query.ts`.
- Changing the expected output of any existing test, including the decomposed `café` case, which the separate combining-mark test entry covers.
- Changing `splitRun`, `startsPart`, or the digit and acronym boundary rules.
- Adding a timing assertion or a benchmark. The 100000-digit case is the regression check.
- Editing `product/specs/agent-memory.md` or any help page, since neither describes identifier splitting.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, which must be green. Then run `npx vitest run src/memory/identifiers.test.ts` and confirm the 100000-digit case passes with the whole file green, and that the `'́abc'` and `'²fa'` cases pass with the chosen results. Manual check: read the `IDENTIFIER_RUN` line in `src/memory/identifiers.ts` and confirm it has no `\p{Nd}*` prefix and no second quantified part, and that the filter in `splitIdentifiers` tests `[\p{L}_]` on each run. A failure looks like a `\p{Nd}*` prefix left in the pattern, a run without a letter or underscore still producing a word, or the 100000-digit case timing out.
