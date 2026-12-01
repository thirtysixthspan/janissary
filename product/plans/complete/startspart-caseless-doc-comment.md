# Name the caseless letters in the startsPart doc comment

**Complexity: 2/10** — ~5 added lines, 1 file, 5 requirements, 1 scenario (p=3.78)

## Goal

The doc comment above `startsPart` in `src/memory/identifiers.ts` says a capital starts a part after "any letter that is not uppercase, lowercase or caseless such as Han". A literal reader takes that list as excluding lowercase and caseless letters, which is the opposite of the rule the code applies. This plan rewords that one sentence so it names both included letter classes, so the comment states the rule the code implements. No behavior changes.

## Requirements

1. The doc comment above `startsPart` says a capital starts a part after any letter that is not uppercase, and names a lowercase letter as one such letter.
2. The doc comment above `startsPart` names a caseless letter, such as Han, as one such letter.
3. The sentence about digits and acronyms in the doc comment above `startsPart` stays as written.
4. `startsPart`, `isNotUpperLetter`, and every other line of code in `src/memory/identifiers.ts` stay unchanged.
5. The existing test `splits a capital that follows a caseless letter so its Latin part stays searchable` in `src/memory/identifiers.test.ts` keeps passing without edits.

## Design decisions

- The fix is a comment-only edit to the first sentence of the doc comment, because the code is already correct and only the wording misleads a literal reader.
- The reworded sentence names both included classes, lowercase and caseless, because a reader who sees only the class names can then match the comment to `isNotUpperLetter` (see Assumptions 1 and 2).
- No new tests are added, because the behavior is already pinned by the existing test (see Assumptions 3).

## Assumptions

1. The sentence "any letter that is not uppercase, lowercase or caseless such as Han" at `src/memory/identifiers.ts:36-37` reads, on a literal reading, as excluding lowercase and caseless letters.
2. `isNotUpperLetter` at `src/memory/identifiers.ts:48-50`, through `return LETTER.test(char) && !isUpper(char);`, includes lowercase and caseless letters, so the code does split after both.
3. The test `splits a capital that follows a caseless letter so its Latin part stays searchable` at `src/memory/identifiers.test.ts:45-47`, through `expect(splitIdentifiers('漢字Handler')).toBe('漢字handler 漢字 handler');`, already pins the caseless case.

## Existing functionality

1. `isNotUpperLetter` at `src/memory/identifiers.ts:48-50`, through `LETTER.test(char) && !isUpper(char)`, is the rule the comment must describe. It is used unchanged.
2. The doc comment above `startsPart` at `src/memory/identifiers.ts:35-40` is the single comment that describes the mixed-script rule. It is edited in place.

## Implementation steps

1. In `src/memory/identifiers.ts`, reword the first sentence of the doc comment above `startsPart` (lines 35-40) so that after "not uppercase" it names a lowercase letter and a caseless letter such as Han as the letters a capital splits after. Keep the trailing clause about the Latin camelCase part after a non-Latin word. Keep the sentence about digits and acronyms unchanged. Rewrap the comment lines naturally within the existing comment style.
2. Make no change to `startsPart`, `isNotUpperLetter`, the regular expressions, or any other code.
3. Run `$janissary/scripts/run.mjs check-diff` after the edit. It must pass.

Build command for every step: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change touches no user interface.

## Tests

No new tests. The change alters no application behavior and adds no code, so no test case is added. The existing test `splits a capital that follows a caseless letter so its Latin part stays searchable` in `src/memory/identifiers.test.ts` must keep passing unchanged, tying to Requirement 5. The `check-diff` run covers lint and typecheck of the edited file.

## Preserved behavior

1. A capital that follows a caseless letter still starts a new part, so `漢字Handler` yields `漢字handler 漢字 handler`. Negative assertion: a capital after a caseless letter must not stop starting a part and must not be merged into the preceding word. Existing test: `splits a capital that follows a caseless letter so its Latin part stays searchable`.
2. A capital accented letter that follows a lowercase letter still starts a new part, so `ÉcoleNormale` yields `écolenormale école normale`. Negative assertion: such a capital must not be merged into the preceding word. Existing test: `splits a capital accented letter that follows a lowercase letter`.

## Out of scope

- Any change to the splitting rule, to `startsPart`, or to `isNotUpperLetter`.
- Any change to the test file.
- Any change to `product/specs/agent-memory.md`. That spec describes search query syntax and does not describe identifier splitting, and this change alters no behavior.
- Any change under `documentation/`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass.
2. Reading check: open `src/memory/identifiers.ts` and confirm the doc comment above `startsPart` names a lowercase letter and a caseless letter such as Han as the letters a capital splits after, and that the sentence about digits and acronyms is unchanged. Then confirm `isNotUpperLetter` at lines 48-50 still returns `LETTER.test(char) && !isUpper(char)`, so the comment matches the code. A failure would be a comment that still lists "lowercase or caseless" as excluded, or any diff line outside the doc comment.
