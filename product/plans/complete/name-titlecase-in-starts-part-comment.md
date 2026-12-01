# Name titlecase letters in the startsPart doc comment

**Complexity: 1/10** — ~3 added lines, 1 file, 2 requirements (p=3.21)

## Goal

The doc comment above `startsPart` in `src/memory/identifiers.ts` says a capital starts a part after "a lowercase letter or a caseless letter such as Han", but the code splits after every letter that is not uppercase, which also includes titlecase letters such as `ǅ` (U+01C5). The comment should describe the rule the code applies so a maintainer does not narrow it to the two named classes.

## Requirements

1. The doc comment says a capital starts a part after any letter that is not uppercase, namely a lowercase, titlecase, or caseless letter such as Han.
2. A capital that follows a titlecase letter starts a new part, pinned by a test.

## Design decisions

- The code is correct and stays as is: `startsPart` and `isNotUpperLetter` are not changed, so no runtime behavior changes.
- Only the first sentence of the comment changes; the digit and acronym sentence stays as written.

## Preserved behavior

1. A capital splits after a caseless letter, and it must not stop splitting there. Test: `splits a capital that follows a caseless letter so its Latin part stays searchable`.

## Assumptions

1. `isNotUpperLetter` accepts every letter that is not uppercase. `src/memory/identifiers.ts:49` `return LETTER.test(char) && !isUpper(char);`

## Existing functionality

1. The identifier splitter that the new test exercises. `src/memory/identifiers.ts:8` `export function splitIdentifiers`
2. The existing caseless-letter case the new test sits beside. `src/memory/identifiers.test.ts:45` `splits a capital that follows a caseless letter`

## Implementation steps

Rewrite the first sentence of the doc comment above `startsPart` in `src/memory/identifiers.ts` to name lowercase, titlecase, and caseless letters, then add one case to `src/memory/identifiers.test.ts` after the caseless-letter case. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No user-visible surface changes.

## Tests

Requirement 2: one case in `src/memory/identifiers.test.ts` that splits a capital after `ǅ` and asserts the words `splitIdentifiers` returns. Requirement 1 is a comment and needs no test.

## Out of scope

Any change to `startsPart`, `isNotUpperLetter`, or the other doc comment sentences. No spec change, since the spec does not describe the capital-splitting rule.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the doc comment above `startsPart` and confirm it names lowercase, titlecase, and caseless letters and that the digit and acronym sentence is unchanged; a failure would be a comment that still names only two classes.
