# Split a capital that follows a caseless letter so a Latin camelCase part of a mixed-script identifier stays searchable

**Complexity: 2/10** — ~8 added lines, 1 file, 3 requirements (p=3.94)

## Goal

The identifier splitter reads Unicode letters as part of a run, so `漢字Handler` is one run. The capital-letter rule in `startsPart` only starts a new part after a lowercase letter, a digit, or the end of an acronym, so the run yields `漢字handler` alone and the Latin part `handler` is lost from the search index. This plan makes a capital that follows any letter that is not uppercase start a part, so the run yields `漢字handler 漢字 handler` and a search for `handler` finds the record. It matters because a memory that mixes a non-Latin word with a camelCase name stops matching the Latin part with no sign that anything was lost.

## Requirements

1. `splitIdentifiers('漢字Handler')` yields `漢字handler 漢字 handler`: the whole lowercase run first, then the caseless prefix `漢字` as its own part, then `handler`.
2. A capital starts a new part after any letter that is not uppercase, whether that letter is lowercase (as before) or caseless, such as a Han character. The rule covers the letter as a class, not a list of scripts.
3. The output for an identifier with no capital after a caseless letter does not change: `validateQuestionArgs`, `HTTPServer`, `ÉcoleNormale`, and `404Handler` keep their current outputs (see Preserved behavior).
4. The boundary is stated in the doc comment on `startsPart`, so the rule is visible where it is implemented.

## Design decisions

- The new disjunct is "a letter that is not uppercase", which the Unicode-letter change already makes the natural class. Listing caseless scripts would fall behind the run pattern, which reads every `\p{L}` letter.
- A caseless prefix becomes its own part (`漢字`), as the proposal requires. The cost is an extra match: a search for `漢字` now finds a record holding `漢字Handler`, which it did not before. That is the intended reading of a part, and no existing hit is lost.
- The complete plan `./product/plans/complete/shared-orchestration-scoped-agent-memory.md` records the old `漢字Handler` rule as a decision. That record stays as written; the commit body names the change instead of editing the record.
- The fix lives in the splitter only. The query translator and the search action take the splitter's output as given, so they need no change.

## Preserved behavior

1. A capital after an acronym's last capital, followed by a lowercase letter, still starts a part: `HTTPServer` yields `httpserver http server`. Negative assertion: the acronym's own capitals must not split into single letters. Test: `splits an acronym from the word that follows it`.
2. A capital accented letter after a lowercase letter still starts a part: `ÉcoleNormale` yields `écolenormale école normale`. Negative assertion: the lowercase `e` before the `N` must not stop the split at `N`. Test: `splits a capital accented letter that follows a lowercase letter`.
3. A leading digit run stays whole and a capital after it starts a part: `404Handler` yields `404handler 404 handler`. Negative assertion: the digits must not be separated from the run's own whole form. Test: `keeps a leading digit run whole and splits it at a camelCase boundary`.
4. A run of caseless letters with no capital stays one word: `漢字` yields `漢字`. Negative assertion: the run must not split between its characters. Test: `reads accented and non-Latin letters as part of a run`.
5. A camelCase identifier keeps its whole lowercase form ahead of its parts: `validateQuestionArgs` yields `validatequestionargs validate question args`. Negative assertion: the whole form must not be dropped in favor of the parts. Test: `yields the whole camelCase identifier followed by its parts`.
6. A run of 100000 decimal digits yields the empty string. Negative assertion: the splitter must not return a non-empty string or take a quadratic path for it. Test: `yields the empty string for a run of 100000 decimal digits`.
7. A combining mark at the start of a run stays inside it: `́abc` yields `́abc`. Negative assertion: the mark must not be dropped or start a separate run. Test: `keeps a combining mark or a non-decimal number inside a run that opens with it`.

## Assumptions

1. `src/memory/identifiers.ts:34-38`: `startsPart` returns false for a non-uppercase character, and otherwise returns true for `isLower(before) || isDigit(before) || (isUpper(before) && isLower(after))`. The lowercase disjunct is the one that must widen.
2. `src/memory/identifiers.ts:4`: `const LOWER_LETTER = /\p{Ll}/u;`. A caseless letter such as `字` is in `\p{L}` but in neither `\p{Lu}` nor `\p{Ll}`, so the existing lowercase test rejects it, which is the gap this plan closes.
3. `src/memory/identifiers.ts:1`: `const IDENTIFIER_RUN = /[\p{L}\p{M}\p{N}_]+/gu;` keeps `漢字Handler` as one run, so the split happens inside `splitRun`, not in run detection.
4. `src/memory/identifiers.test.ts:34`: `expect(splitIdentifiers('漢字')).toBe('漢字');` pins that caseless letters with no capital do not split. The change does not touch that path because `startsPart` returns false before it reads the neighbors of a non-capital.
5. `product/specs/agent-memory.md` has a single `## Search queries` section that describes the query language. It says nothing about identifier splitting, so no spec sentence describes the boundary this plan changes.

## Existing functionality

1. `isLower`, `isUpper`, and `isDigit` in `src/memory/identifiers.ts` (the helper functions near the end of the file) test one character against a regex; the new check reuses that pattern rather than a new mechanism.
2. `UPPER_LETTER` in `src/memory/identifiers.ts:3`, `const UPPER_LETTER = /\p{Lu}/u;`, already names the uppercase class the not-uppercase test negates.
3. The `it('...')` plus `expect(splitIdentifiers(...)).toBe(...)` style in `src/memory/identifiers.test.ts` is the existing pattern for the new case.

## Implementation steps

1. In `src/memory/identifiers.ts`, add a letter regex for `\p{L}` beside the existing character-class constants, and a helper that returns true for a letter that `isUpper` does not accept. Use the helper in place of `isLower` in the first disjunct of `startsPart`. Keep `isLower` for the `after` check, which still needs a lowercase letter. Write a doc comment on `startsPart` that states the boundary: a capital starts a part after any non-uppercase letter, a digit, or the end of an acronym, and never at the start of a run. The file stays well under the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/memory/identifiers.test.ts`, add the `漢字Handler` case as its own `it` block, placed after the accented-capital test so the boundary cases stay together. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Leave `src/memory/query-tokens.ts`, `src/memory/query.ts`, and the store untouched. Leave the complete plan record untouched.

## UI design

None. The change alters only the text the splitter returns, and no surface displays that text directly.

## Tests

In `src/memory/identifiers.test.ts`:

- Requirement 1: one new case, `splits a capital that follows a caseless letter so its Latin part stays searchable`, asserting `splitIdentifiers('漢字Handler')` is `漢字handler 漢字 handler`.
- Requirement 3: the existing cases listed under Preserved behavior 1 through 7 keep passing without edits. No new test is needed for them.
- Requirement 2, lowercase letters: the existing `validateQuestionArgs` case already pins a lowercase-before-capital split, so it covers the widened disjunct's lowercase path.

No test is added for requirement 4, which is a comment.

## Out of scope

- The search spec: `product/specs/agent-memory.md` describes only the query language and has no identifier-splitting section (Assumption 5), so this fix changes no sentence the spec holds.
- A combining mark before a capital, such as an accent drawn as a separate mark. A mark is not a letter, so the new rule does not start a part there, and the current behavior stays.
- The query translator, the search action, and the store.
- The complete plan record of the old rule and the other pull-request backlog entries.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is green.

Then run `npx vitest run src/memory/identifiers.test.ts` from the project directory and confirm the new case passes. To see the case fail before the change, revert only `src/memory/identifiers.ts` (for example, by stashing that file), rerun the same command, and confirm the new case reports the output `漢字handler` with no `handler` part.
