# Share word segmentation between the phrase matcher and the generic-instruction qualifier check

**Complexity: 3/10** — ~20 added lines, 2 files edited, 6 requirements (p=4.74)

## Goal

Remove the duplicated word-segmentation, word-normalization, and gap rules from the generic-instruction rule by sharing the phrase matcher's implementation, and stop re-segmenting text for every qualified match. This is an internal refactor with no intended user-visible behavior change: the same phrases are reported or spared with the same messages as before.

## Requirements

1. The word-segment list helper from `agent-lint/src/markdown/phrase-matches.ts` — normalized word, index, and end for each word-like segment — is exported from that module and imported by `agent-lint/src/rules/generic-instruction.ts`, replacing the duplicated segmenter, normalization, and segment collection there.
2. The generic rule's check segments the masked text once and passes that segment list into the qualifier check, instead of the qualifier check re-segmenting the whole masked text for every qualified match.
3. Each dictionary entry's matched word count is precomputed once from its phrase, instead of re-segmenting the match text for every qualified match.
4. The generic rule reuses the matcher's gap validation for the gap before a qualifier word, removing its duplicated gap scanning, with the same rule: spaces and tabs with at most one line break.
5. Every dictionary phrase, qualifier set, the one-intervening-word allowance for `handle errors`, the punctuation qualifier for `follow the style guide`, all report messages, and the registry and config entries stay exactly as they are.
6. `agent-lint/src/rules/generic-instruction.ts` stays within the 200-line limit.

## Design decisions

- Export the existing `wordSegments` helper and its `WordSegment` type from the phrase matcher rather than creating a new module, because the matcher is the existing owner of segmentation and normalization and both rules already import `phraseMatches` from it.
- Export the matcher's existing whitespace-gap validation and call it with no whitespace requirement from the generic rule, because a gap between two consecutive word segments that holds only spaces/tabs and at most one line break is exactly the generic rule's qualifier gap rule.
- Carry each entry's word count on the entry itself, computed once when the entries are built, because the qualifier check needs the number of words in the matched phrase and that never changes per match.
- Pass the masked text's segment list into the qualifier check as a parameter, because the check still needs the raw masked text for gap slices and the punctuation qualifier scan.
- Change no dictionary data, messages, registry entries, or config, because the proposal requires behavior-identical output pinned by the existing suites.

## Preserved behavior

1. Phrase matching through the shared matcher keeps its contract — case-insensitive whole-word matching, phrase-internal punctuation, at most one line break in a gap, longest match at the earliest position — pinned by `agent-lint/src/markdown/phrase-matches.test.ts` ("matches a phrase case-insensitively and returns its offset and as-written text" and the gap and punctuation cases); the regression to avoid is a signature or segmentation change altering filler-phrase matches.
2. Filler-phrase reporting through the matcher is unchanged, pinned by `agent-lint/src/rules/filler-phrase.test.ts`; the regression to avoid is any change to matched text or offsets for listed filler phrases.
3. Qualified generic instructions stay spared — `handle errors` with a following qualifier word directly or after one intervening word, `write tests` with a following qualifier word, and `follow the style guide` with a following qualifier word or `:`, `(`, or `[` — pinned by `agent-lint/src/rules/generic-instruction.test.ts` ("does not report qualified variants and reports unqualified qualified-only phrases"); the regression to avoid is wrongly reporting a qualified variant.
4. Qualifier sparing still respects gap limits — a qualifier after a blank line or after punctuation does not spare, and one intervening word is allowed only for `handle errors` — pinned by `agent-lint/src/rules/generic-instruction.test.ts` ("spares a qualified variant split and followed across one line break, but not across a blank line" and "applies the qualifier gap and intervening-word limits"); the regression to avoid is wrongly sparing an unqualified or over-gap phrase.
5. Generic instructions are still reported at their first character with the matched text as written, line breaks shown as one space, including the comma phrase `write clean, maintainable code`, pinned by `agent-lint/src/rules/generic-instruction.test.ts` ("reports one phrase from each group as written" and "reports a phrase split by one line break with the break shown as one space").

## Assumptions

1. The matcher's `wordSegments` already returns normalized word, index, and end per word-like segment at `agent-lint/src/markdown/phrase-matches.ts:23` (`function wordSegments(text: string): WordSegment[]`), so exporting it satisfies requirement 1 without new segmentation logic.
2. The matcher's whitespace-gap validation at `agent-lint/src/markdown/phrase-matches.ts:63` (`function isWhitespaceGap(gap: string, requireWhitespace: boolean): boolean`) with `requireWhitespace` false implements spaces/tabs with at most one line break and rejects any other character, matching the generic rule's current `isValidGap` at `agent-lint/src/rules/generic-instruction.ts:102`.
3. The number of word-like segments in an entry's phrase equals the number in any text that phrase matched, because matching is whole-word over those same segments and the returned text is the matched slice; this is what lets a precomputed per-entry word count replace per-match re-segmentation of the match text.
4. The current `agent-lint/src/rules/generic-instruction.ts` is 195 raw lines, so deleting the duplicated segmenter, normalization, segment collection, and gap scan and adding a segment-list parameter and a word-count field keeps it within the 200-line limit without a new module.

## Existing functionality

1. `phraseMatches` in `agent-lint/src/markdown/phrase-matches.ts:142` is the shared matcher used by both the filler-phrase and generic-instruction rules; its internal `wordSegments`, `normalizeWord`, and `isWhitespaceGap` are the pieces to export and reuse.
2. `maskCode` in `agent-lint/src/markdown/mask-code.ts` blanks code so masked offsets equal raw offsets, and the generic rule already scans `maskCode(file.text)`; segmenting that masked text once in the check reuses the same offsets the matches already carry.
3. The agent-lint package verifies with its own typecheck, lint, and vitest run from `agent-lint/package.json`, because the root diff check does not cover `agent-lint/`.

## Implementation steps

1. In `agent-lint/src/markdown/phrase-matches.ts`, export the `WordSegment` type, the `wordSegments` helper, and the whitespace-gap validation so the generic rule can import them; change no matching logic. Run `$janissary/scripts/run.mjs check-diff` and the agent-lint typecheck, lint, and the phrase-matches suite.
2. In `agent-lint/src/rules/generic-instruction.ts`, delete the local segmenter, `normalizeWord`, word-segment type, `wordSegments`, and gap scan; import the shared helpers from the phrase matcher. Add a precomputed matched word count to each entry, computed from its phrase when the entries are built. Change the qualifier check to take the masked text's segment list and the entry's word count, using the shared gap validation for the gaps before a qualifier word and before the word after one intervening word. In the rule's check, segment the masked text once and pass that list to the qualifier check for each match. Keep the punctuation-qualifier scan, dictionary, messages, and registry/config untouched. Run `$janissary/scripts/run.mjs check-diff` and the agent-lint typecheck, lint, and the phrase-matches, filler-phrase, and generic-instruction suites.
3. Confirm `agent-lint/src/rules/generic-instruction.ts` stays within the 200-line limit under the agent-lint lint run.

## Tests

No new tests: this refactor preserves behavior and the proposal requires the existing suites to pass unchanged. The named scenarios are the existing cases in `agent-lint/src/markdown/phrase-matches.test.ts` (matcher contract, gaps, punctuation, line breaks), `agent-lint/src/rules/filler-phrase.test.ts` (filler reporting through the matcher), and `agent-lint/src/rules/generic-instruction.test.ts` (qualified spared variants, one-intervening-word allowance, punctuation qualifier, blank-line and gap limits, comma phrase, line-break splits), tied to requirements 1–5 and the preserved behaviors above.

## Out of scope

- Any change to dictionary phrases, qualifier sets, report messages, the rule registry, or `agent-lint.config.json`.
- Any change to matching behavior, including the separate backlog entry about the generic-instructions spec's gap-rule wording for phrase-internal punctuation.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`; no functional-spec change, because user-visible behavior is unchanged.

## Verification

- `$janissary/scripts/run.mjs check-diff` after each implementation step.
- The agent-lint package's own `typecheck`, `lint`, and `test` scripts, which cover the phrase-matches, filler-phrase, and generic-instruction suites that the root diff check does not reach; a failure such as a qualified variant being reported, or a filler match changing offset or text, is the visible failure.
- Read the generic-instruction rule after the change and confirm the duplicated segmenter, normalization, segment collection, and gap scan are gone and the file is within the 200-line limit.
