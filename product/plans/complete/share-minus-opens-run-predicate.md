# Share one predicate for whether a minus opens a run between the word and quoted-phrase paths

**Complexity: 3/10** — ~15 added lines, 1 file, 3 requirements, 5 scenarios (p=4.14)

## Goal

The memory query tokenizer decides whether a minus reads as `NOT` in two places that must agree: the word path (`runTokens`, `groupTokens`, `wordTokens`) and the quoted-phrase path (`opensNegation`). The quoted-phrase path strips leading `(` characters with its own `replaceAll` and the agreement is held only by a comment. This refactor makes both paths call the same helpers so the rule lives once and the tokens produced do not change.

## Requirements

1. `opensNegation` strips the leading `(` characters of the run before a quote with the same helper `groupTokens` uses for a word run, not with its own `replaceAll`.
2. `opensNegation` and `wordTokens` decide whether a leading minus reads as `NOT` with one shared predicate, taking whether a letter or number follows the minus as its input.
3. The tokens produced for every query stay identical.

## Design decisions

- Extract `splitOpens(run)`, returning the count of leading `(` and the remainder, from the loop in `groupTokens`, and call it from `opensNegation`.
- Extract `readsMinusAsNot(run, termFollows)` from the `startsWith('-') && TERM_CHARACTER.test(run)` test in `wordTokens`. `opensNegation` passes `true` because the quoted phrase it precedes already holds a letter or number, and it keeps `MINUS_RUN` because a run holding any other character was already tokenized as a word.
- Update the doc comment above `opensNegation` so it names the shared helpers instead of asserting agreement by comment.

## Preserved behavior

1. A run of any number of minus characters before a quoted phrase reads as one `NOT`, with no extra token. The negation must not be lost or doubled. Test: `alpha --"beta"` row in `src/memory/query.test.ts`.
2. A minus after a leading `(` before a quote reads as `NOT` for the group's term, and a minus glued to a word before the quote does not. Test: `alpha (-"beta")` and `alpha -x"beta"` rows in `src/memory/query.test.ts`.
3. A minus that follows a word or a quoted phrase with no space stays literal text and does not read as `NOT` before a quote. Test: `alpha-"beta"` row in `src/memory/query.test.ts`.
4. A minus after a closing quote reads as `NOT` before the next quote. Test: `"x"-"beta"` row in `src/memory/query.test.ts`.

## Assumptions

1. `groupTokens` strips every leading `(` before `wordTokens` reads the minus: `src/memory/query-tokens.ts` `while (rest.startsWith('('))`.
2. A phrase that reaches `opensNegation` holds a letter or number: `src/memory/query-tokens.ts` `if (phrase !== undefined)`.

## Existing functionality

1. The table rows covering each run shape: `src/memory/query.test.ts` `alpha -"beta"`.
2. The FTS5 row checks: `src/memory/query.test.ts` `rowids(translate('alpha -"beta"'))`.

## Implementation steps

In `src/memory/query-tokens.ts`, add `splitOpens` and `readsMinusAsNot`, have `groupTokens` call `splitOpens`, have `wordTokens` call `readsMinusAsNot`, and have `opensNegation` call both on the slice from the run start to the quote. Update the doc comment above `opensNegation`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No user-visible surface changes.

## Tests

No application behavior changes, so no new tests are added. Requirement 3 is held by the existing rows named under `Preserved behavior`, which must pass untouched.

## Out of scope

The tokens produced, `opensNegatedGroup`, and the spec, which describes no change.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/memory/query-tokens.ts` and confirm no `replaceAll` remains in `opensNegation`, `LEADING_OPENS` is used only by `splitOpens`, and the file is under 200 lines of code.
