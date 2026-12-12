# Correct the generic-instructions spec gap rule for phrase-internal punctuation

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 2 requirements, 3 scenarios, 0 new units (p=2.86)

## Goal

Fix the Generic instructions section in `product/specs/agent-lint.md` so its gap rule no longer contradicts the listed `write clean, maintainable code` phrase or the matching rule already shipped in code, the README, and the tests. The change is spec wording only.

## Requirements

1. The Generic instructions matching sentence in the spec excepts punctuation that belongs to the listed phrase itself: that punctuation must appear in the text followed by whitespace, mirroring the matching bullet in `agent-lint/README.md` for `generic-instruction`, as in the comma in `write clean, maintainable code`.
2. The spec still says any other character between a phrase's words, or a blank line, prevents a match.
3. No code, dictionary entries, or tests change, because the shipped behavior already matches the corrected wording.

## Design decisions

- Amend only the Generic instructions matching sentence in `product/specs/agent-lint.md`, excepting phrase-internal punctuation as in Requirement 1, rather than rewriting the matcher or removing the comma phrase.
- Keep the rest of the sentence and paragraph unchanged, including the spaces, tabs, and at most one line break allowance and the blank-line rule.

## Preserved behavior

1. A listed phrase whose internal punctuation is present and followed by whitespace is still reported, as pinned by `matches punctuation inside the phrase when present and followed by whitespace` in `agent-lint/src/markdown/phrase-matches.test.ts:22` and by `reports one phrase from each group as written` in `agent-lint/src/rules/generic-instruction.test.ts:78`; this guards against rewriting the spec to describe a matcher that rejects the comma phrase.
2. A phrase whose internal punctuation is missing, of the wrong kind, or not followed by whitespace is still not matched, as pinned by `does not match when phrase punctuation is missing, of the wrong kind, or not followed by whitespace` in `agent-lint/src/markdown/phrase-matches.test.ts:28`; this guards against a replacement sentence that drops the followed-by-whitespace condition.
3. Punctuation the phrase does not contain still prevents a match, as pinned by `does not match across punctuation the phrase does not contain` in `agent-lint/src/markdown/phrase-matches.test.ts:18`; this guards against excepting all punctuation between words.

## Assumptions

1. `product/specs/agent-lint.md:77` currently says the words of a phrase may be separated only by spaces, tabs, and at most one line break and that any other character between them prevents a match, with no phrase-internal punctuation exception.
2. `agent-lint/README.md:271` already states "Punctuation inside a phrase, such as the comma in `write clean, maintainable code`, must appear in the text, followed by whitespace."
3. `agent-lint/src/rules/generic-instruction.ts:42` lists `alwaysEntry('write clean, maintainable code')`, so the comma phrase is part of the shipped dictionary.

## Existing functionality

1. The README generic-instruction matching bullet at `agent-lint/README.md:271` is the wording to mirror in the spec.
2. The shared phrase matcher behavior is pinned by `phraseMatches` cases in `agent-lint/src/markdown/phrase-matches.test.ts:22` and `agent-lint/src/markdown/phrase-matches.test.ts:28`, and the rule behavior is pinned by `reports one phrase from each group as written` in `agent-lint/src/rules/generic-instruction.test.ts:78`.

## Implementation steps

Edit only the Generic instructions matching sentence in `product/specs/agent-lint.md` to except punctuation that belongs to the listed phrase itself, which must appear in the text followed by whitespace, while any other character between phrase words still prevents a match. For each implementation step run `$janissary/scripts/run.mjs check-diff` as its build command, and follow it with the existing agent-lint suites named under Tests as the regression check, because the root diff check does not by itself prove the agent-lint wording matches the shipped matcher.

## Tests

No new tests are added, because no code changes. The existing suites are the regression check that the wording now describes the shipped behavior: `agent-lint/src/markdown/phrase-matches.test.ts` (punctuation present and followed by whitespace matches; missing, wrong-kind, or whitespace-less punctuation does not; punctuation the phrase does not contain prevents a match) and `agent-lint/src/rules/generic-instruction.test.ts` (`Write clean, maintainable code always.` is reported as written).

## Out of scope

- Any change to code under `agent-lint/src/`, including the generic-instruction dictionary and the phrase matcher.
- Any change to tests, the README, configuration, or other spec sections, including the Filler phrases gap sentence.
- User and developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and read the edited Generic instructions paragraph in `product/specs/agent-lint.md` side by side with the matching bullet in `agent-lint/README.md:271`: the spec must now except phrase-internal punctuation followed by whitespace and must still say any other character between words prevents a match. Then run the existing `phrase-matches` and `generic-instruction` suites in `agent-lint/` and confirm they pass unchanged; a failure there, or a spec sentence that still bars the comma in `write clean, maintainable code`, shows the edit is incomplete.
