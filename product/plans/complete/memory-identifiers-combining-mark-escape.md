# Escape the combining mark in the identifier test input

**Complexity: 1/10** — 0 production lines added, 0 files edited, 2 requirements, 2 scenarios (p=2.76)

## Goal

The test "keeps a combining mark inside its run" in `src/memory/identifiers.test.ts` spells its input with a literal U+0301 that the source shows as a plain `café`. It reads like a duplicate of the precomposed accented-letter case two tests above, and an editor or formatter that normalizes the file to precomposed form would quietly turn it into that duplicate. The `\p{M}` class in the run pattern would then have no coverage and no failure to show it. This plan spells the decomposed input with an explicit escape so the source shows the plain `e` and the combining accent, and the value cannot change under normalization. The change is test-only.

## Requirements

1. The test "keeps a combining mark inside its run" uses `'cafe\u{301}'`, a plain `e` followed by the combining acute accent, for both its input and its expected value, so `splitIdentifiers('cafe\u{301}')` returns `'cafe\u{301}'`. The work item asks for exactly this: the source shows a plain `e` followed by the combining acute accent.
2. The test "keeps a combining mark or a non-decimal number inside a run that opens with it" uses `'\u{301}abc'` for both its input and its expected value, so `splitIdentifiers('\u{301}abc')` returns `'\u{301}abc'`. The user's override asks that any combining character in the test carry an explicit escape, and this line holds the same invisible character.

## Design decisions

- The escape is a JavaScript string escape, so the runtime value is the same code point sequence as the literal it replaces. No production behavior is involved (see Assumptions 1 and 2).
- The test names stay unchanged, so the preserved-behavior pins and the test history keep pointing at the same tests.
- The accented-letter test keeps its precomposed `'café'` expectations unchanged, because the work item asks for that and because those are visible precomposed letters, not invisible characters (see Assumption 3).
- The second test is escaped too, because Assumption 4 shows it carries the same invisible U+0301 in its source, and the work item asks that no invisible character remain in the test.

## Preserved behavior

1. A combining mark stays inside the identifier run it belongs to, so `cafe` followed by U+0301 yields one whole word and not a split at the mark. Negative assertion: the combining mark must not become its own token, and must not be dropped from the word. Existing test that pins it: "keeps a combining mark inside its run" in `src/memory/identifiers.test.ts`, which keeps passing with the escaped spelling.
2. A run that opens with a combining mark stays whole, so `\u{301}abc` yields `\u{301}abc` and is not split or dropped at the mark. Negative assertion: the leading mark must not be discarded, and the run must not be split into a mark token and a word. Existing test that pins it: "keeps a combining mark or a non-decimal number inside a run that opens with it" in `src/memory/identifiers.test.ts`, which keeps passing with the escaped spelling.

## Assumptions

1. The run pattern includes the mark class, so a combining mark stays inside a run. Anchored at `src/memory/identifiers.ts:1`, quoting `const IDENTIFIER_RUN = /[\p{L}\p{M}\p{N}_]+/gu;`.
2. `splitIdentifiers` takes each run from that pattern and keeps it whole when it has no uppercase boundary. Anchored at `src/memory/identifiers.ts:5-6`, quoting `const runs = text.match(IDENTIFIER_RUN) ?? [];` and `words.add(run.toLowerCase());`, with `startsPart` returning false for a combining mark because `isUpper` is false for it.
3. The precomposed `é` in `src/memory/identifiers.test.ts:31` and `src/memory/identifiers.test.ts:38` is not the invisible character, and stays as written in the accented-letter test. Anchored at `src/memory/identifiers.test.ts:31`, quoting `expect(splitIdentifiers('café')).toBe('café');`, where the code point scan shows U+00E9 and no U+0301.
4. Lines 38 and 72 of `src/memory/identifiers.test.ts` each hold a literal U+0301 in both input and expected value. Anchored at `src/memory/identifiers.test.ts:72`, quoting `expect(splitIdentifiers('\u{301}abc')).toBe('\u{301}abc');`, and at line 38, quoting `expect(splitIdentifiers('cafe\u{301}')).toBe('cafe\u{301}');` in the test "keeps a combining mark inside its run".

## Existing functionality

1. `splitIdentifiers` exported from `src/memory/identifiers.ts:5`, quoting `export function splitIdentifiers(text: string): string`, is the function under test and needs no change.
2. The `\p{M}` class in `IDENTIFIER_RUN` at `src/memory/identifiers.ts:1` already keeps the mark inside a run, so the escaped tests exercise existing behavior.

## Implementation steps

1. In `src/memory/identifiers.test.ts`, in the test "keeps a combining mark inside its run", replace the decomposed input and expected value on line 38 with `'cafe\u{301}'` in both places, leaving the test name and the assertion shape unchanged.
2. In the same file, in the test "keeps a combining mark or a non-decimal number inside a run that opens with it", replace the leading combining character on line 72 with `'\u{301}abc'` in both the input and the expected value. Leave line 73 (`'²fa'`) unchanged.
3. Run `$janissary/scripts/run.mjs check-diff` after the edit. It is the build command for this change and must be green before commit.

No production file changes. No new module is created.

## UI design

None. The change touches no user interface.

## Tests

- The test "keeps a combining mark inside its run" in `src/memory/identifiers.test.ts` covers Requirement 1 with the escaped spelling.
- The test "keeps a combining mark or a non-decimal number inside a run that opens with it" in the same file covers Requirement 2 with the escaped spelling.
- The accented-letter test, the non-Latin test, and every other test in the file keep their existing assertions unchanged.

## Out of scope

- Any change to `src/memory/identifiers.ts`. The run pattern already keeps the mark inside a run, as Assumption 1 shows.
- Any change to `product/specs/`. No spec describes identifier splitting, and the behavior is unchanged.
- Any change to help or user documentation. Neither describes this behavior.
- Normalizing or rewriting the precomposed `'café'` expectations in the accented-letter test.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass, which proves there is no lint, typecheck, or test regression in `src/memory/identifiers.test.ts`.
2. Reading check: open `src/memory/identifiers.test.ts` and confirm that the test "keeps a combining mark inside its run" reads `'cafe\u{301}'` on both its input and expected lines, and that the test "keeps a combining mark or a non-decimal number inside a run that opens with it" reads `'\u{301}abc'` on its first line. Confirm that `src/memory/identifiers.ts:1` still contains `\p{M}`. If a literal combining character remains on either test line, or if the escapes are not in those two tests, the change was not made correctly.
