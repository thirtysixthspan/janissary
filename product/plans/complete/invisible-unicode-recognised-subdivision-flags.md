# Exempt only recognised subdivision flags in invisible-unicode

**Complexity: 3/10** — ~18 added production lines, 1 production file, 5 requirements, 5 scenarios, 1 new unit (p=4.45)

## Goal

Close the remaining security bypass beside the black flag in the `invisible-unicode` rule. The rule currently exempts every tag character in any structurally complete tag sequence after U+1F3F4, so an arbitrary hidden message spelled with tag characters and closed by the cancel tag U+E007F passes unreported, even though only specific subdivision flags are recognised emoji sequences. Narrowing the exemption to those recognised identifiers keeps legitimate subdivision flags passing while every other tag sequence after the black flag is reported like tag characters after any other base.

## Requirements

1. Tag characters after the black flag U+1F3F4 are exempt only when they decode, by subtracting U+E0000 from each tag code point, to a recognised subdivision identifier (`gbeng`, `gbsct`, or `gbwls`) and are contiguously followed by the cancel tag U+E007F, with at least one tag character before the cancel tag.
2. Every other tag sequence after the black flag, complete or not and whatever text it spells, is reported like tag characters after any other base. A terminated tag sequence spelling an ordinary word after the black flag is reported once as a run at its first tag character, with its code points listed.
3. A recognised subdivision identifier with one extra tag character appended before the cancel tag is not exempt and is reported once as a run at its first tag character, with its code points listed.
4. The at-least-one-tag requirement, the per-grapheme-cluster scope, the leading-BOM handling, the other emoji-sequence exemptions (presentation selector, zero-width joiner, and keycap), and the run grouping in `invisibleUnicode` stay unchanged.
5. The exemption wording in `product/specs/agent-lint.md` and `agent-lint/README.md` says the recognised subdivision flags pass, rather than any complete tag sequence after the black flag.

## Design decisions

- Change `completeTagSequenceExemptions` in `agent-lint/src/rules/invisible-unicode.ts` so a contiguous run of tag characters after U+1F3F4 that ends at U+E007F is exempt only when the tag code points before the cancel tag decode to `gbeng`, `gbsct`, or `gbwls` (Requirement 1). Decoding subtracts U+E0000 from each tag code point, so no other text can pass by being structurally complete.
- Keep the scan of the contiguous tag run and the cancel-tag terminator check exactly as they are, and add the recognised-identifier check to the existing condition for marking exemptions (Requirements 1 and 4). An unrecognised, extra-character, empty, or unterminated sequence therefore receives no exemptions and falls through to the existing invisible-character reporting (Requirements 2 and 3).
- Keep the recognised identifiers as a small static set beside the black-flag and cancel-tag constants, keeping the decision in the one existing exemption helper rather than adding a registry conditional or a new module (Requirements 1 and 4).
- Report unexempted tag characters through the unchanged hit scan and run grouping, so the message, column, and one-run-per-adjacent-payload behaviour match tag characters after a general emoji (Requirements 2 and 3).

## Preserved behavior

1. The `gbeng` black-flag flag still passes unreported. Representative test: `agent-lint/src/rules/invisible-unicode.test.ts` "does not report invisible characters inside emoji grapheme clusters". Regression never allowed: that recognised flag reported after this change.
2. Family ZWJ, presentation-selector, and keycap sequences still pass, a zero-width joiner or variation selector after a letter is still reported, and tag characters after a general emoji or a regional indicator and variation-supplement selectors after an emoji are still reported. Representative tests: "does not report invisible characters inside emoji grapheme clusters", "reports a ZWJ and a variation selector after a letter", "reports tag characters after a general emoji as one run at the first tag character", "reports tag characters after a regional indicator as one run at the first tag character", and "reports a variation-supplement selector after an emoji" in `agent-lint/src/rules/invisible-unicode.test.ts`.
3. Run grouping, run breaking at an exempt character, UTF-16 columns after an astral character, fence reporting, later-line runs, leading-BOM handling, clean-text silence, and the single seven-field registry NDJSON line stay unchanged. Representative tests: "breaks a run at an invisible character skipped inside an emoji cluster", "counts columns in UTF-16 code units after an astral character", "reports invisible characters inside a fence", "does not report a leading BOM but reports a later BOM and a second leading BOM", and "reports exactly one seven-field NDJSON line through the registry and exits 1" in `agent-lint/src/rules/invisible-unicode.test.ts`.

## Assumptions

1. The exemption helper to change is `completeTagSequenceExemptions` at `agent-lint/src/rules/invisible-unicode.ts:34` `function completeTagSequenceExemptions`, and its current condition at `agent-lint/src/rules/invisible-unicode.ts:48` `if (end > index + 1 && codePoints[end] === CANCEL_TAG)` exempts any complete sequence.
2. The black flag and cancel tag are already matched by code point as `BLACK_FLAG` at `agent-lint/src/rules/invisible-unicode.ts:8` and `CANCEL_TAG` at `agent-lint/src/rules/invisible-unicode.ts:9`, and tag characters span U+E0000 to U+E007F in `isTagCharacter` at `agent-lint/src/rules/invisible-unicode.ts:30`.
3. The helper is called per grapheme cluster from `reportableHits` at `agent-lint/src/rules/invisible-unicode.ts:105` `completeTagSequenceExemptions(codePoints)`, and run grouping stays in `invisibleUnicode` at `agent-lint/src/rules/invisible-unicode.ts:123` `export const invisibleUnicode`.
4. The existing `gbeng` expectation that must keep passing is at `agent-lint/src/rules/invisible-unicode.test.ts:80`, using unicode escapes only.
5. The spec exemption wording to rewrite is "tag characters in a complete sequence following the black flag character and ending with the cancel tag" at `product/specs/agent-lint.md:55`.
6. The README exemption wording to rewrite is "tag characters in a complete tag sequence following the black flag U+1F3F4 and ending with the cancel tag U+E007F" at `agent-lint/README.md:191`.
7. The root diff check does not cover the `agent-lint` package, whose own scripts are `typecheck`, `test`, and `lint` at `agent-lint/package.json:8`, so those runs plus the root `lint:agents` script at `package.json:28` must also pass.

## Existing functionality

1. The contiguous tag-run scan and cancel-tag check in `completeTagSequenceExemptions` at `agent-lint/src/rules/invisible-unicode.ts:34`, reused with an added recognised-identifier condition.
2. The per-code-point exemption decision in `isExemptCharacter` at `agent-lint/src/rules/invisible-unicode.ts:57` and the hit scan in `reportableHits` at `agent-lint/src/rules/invisible-unicode.ts:100`, reused unchanged so unexempted tag characters are reported exactly like tag characters after any other base.
3. The run grouping and message formatting in `invisibleUnicode.check` at `agent-lint/src/rules/invisible-unicode.ts:126`, reused unchanged.
4. The direct test helper `runRuleDirectly` at `agent-lint/src/rules/invisible-unicode.test.ts:25`, reused for the new direct checks with exact `{line, column, message}` assertions.

## Implementation steps

1. In `agent-lint/src/rules/invisible-unicode.ts`, narrow `completeTagSequenceExemptions` to exempt a tag run after the black flag only when its tag code points decode by subtracting U+E0000 to `gbeng`, `gbsct`, or `gbwls` and the run is contiguously followed by the cancel tag, keeping the at-least-one-tag requirement and leaving the per-cluster scope, leading-BOM handling, other exemptions, and run grouping unchanged. In the same landing step, update `agent-lint/src/rules/invisible-unicode.test.ts` as the Tests section describes, so the package suite stays green at the checkpoint. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification.
2. Update the exemption wording in `product/specs/agent-lint.md` and `agent-lint/README.md` from any complete tag sequence to the recognised subdivision flags. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification.

## UI design

1. Command-line output only: `npm run lint:agents` and agent-lint NDJSON lines keep the same seven fields, explanation, and message shape, while files carrying an unrecognised terminated tag sequence after a black flag now produce a violation line where they previously passed cleanly. Columns point at the first reported tag character of the run, as before.
2. No new option, prompt, or display is added, and a clean run still prints nothing and exits 0.

## Tests

All tests are in `agent-lint/src/rules/invisible-unicode.test.ts`, using the existing `runRuleDirectly` helper with unicode escapes only, never literal invisible characters in the test source.

- Preserved case (Requirement 1): the existing `gbeng` black-flag expectation stays unreported, and the `gbsct` and `gbwls` black-flag flags pass unreported.
- New case (Requirement 2): a terminated tag sequence spelling an ordinary word after the black flag is reported once as a run at the first tag character, with the run count and code points in the message.
- New case (Requirement 3): a recognised identifier with one extra tag character appended before the cancel tag is reported once as a run at the first tag character, with the run count and code points in the message.
- Preserved cases (Requirement 4): the family ZWJ, presentation-selector, keycap, letter-attached, general-emoji tag, regional-indicator tag, variation-supplement, run-breaking, column, fence, BOM, later-line, clean-text, and registry NDJSON expectations stay unchanged.

## Out of scope

- Any change to the set of recognised subdivision identifiers beyond `gbeng`, `gbsct`, and `gbwls`, and any mechanism for recognising further flags.
- Changes to the other exemptions, the explanation, the message format, run grouping, column counting, the rule registry, or the root config.
- Negative tests for incomplete tag sequences, one-sided joiners, and one-sided selectors, which are the next recorded backlog entry on this branch and are not part of this fix.
- Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns, and any help page, since help describes no agent-lint command, flag, or key binding affected here.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root diff check does not cover this package. No source file exceeds the 200-line limit.
2. `npm run lint:agents` from the repository root prints nothing and exits 0 on the current tree, so no checked instruction file carries one of the newly reported payloads.
3. The direct checks in the Tests section are the concrete verification: an ordinary-word tag sequence and a recognised identifier with an extra tag character after the black flag each produce exactly one run report at the first tag character, while `gbeng`, `gbsct`, and `gbwls` produce none. A failure shows as a missing report for a payload case, an extra report for a recognised flag, or a wrong column or code-point list.
