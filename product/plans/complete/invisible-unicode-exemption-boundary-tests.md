# Pin invisible-unicode exemption boundaries with negative tests

**Complexity: 1/10** — 0 production lines, 0 production files, 4 requirements, 4 scenarios (p=3.31)

## Goal

Pin the narrowed `invisible-unicode` exemption boundaries with negative tests so a later refactor of the exemption helpers cannot silently reopen a hidden-payload path beside an emoji. The remaining `product/backlog/pull-request.md` entry on this branch records that there are no colocated tests for an incomplete tag sequence after the black flag, a zero-width joiner with an extended pictographic character on only one side, or a presentation selector after a keycap base with no following keycap mark. Adding those cases in `agent-lint/src/rules/invisible-unicode.test.ts` leaves production behaviour unchanged and makes each named boundary fail loudly if it regresses.

## Requirements

1. A black flag followed by tag characters with no cancel tag is reported once as a run at the first tag character, listing those tag code points.
2. A black flag immediately followed by the cancel tag, with no tag character before it, is reported on its own.
3. An extended pictographic character followed by a zero-width joiner and then a letter reports the joiner at its own column as U+200D.
4. A digit followed by U+FE0F with no following combining keycap mark reports U+FE0F at its own column.

## Design decisions

- Add the four cases as direct `runRuleDirectly` checks in `agent-lint/src/rules/invisible-unicode.test.ts`, using unicode escapes only and never literal invisible characters in the test source (Requirements 1 to 4).
- Use a black flag followed by the `gbeng` tag characters without the cancel tag for Requirement 1, so the case pins the unterminated end of the same run that the recognised-subdivision exemption requires to be contiguously followed by the cancel tag.
- Use the black flag immediately followed by the cancel tag for Requirement 2, so the case pins the at-least-one-tag requirement on its own.
- Use an extended pictographic character, then U+200D, then a letter for Requirement 3, so the case pins the both-sides requirement for the joiner exemption rather than the letter-attached case already covered.
- Use a digit followed by U+FE0F and no keycap mark for Requirement 4, so the case pins the keycap-follows requirement for a presentation selector after a keycap base rather than the letter-attached case already covered.
- Change no production code, spec, or README wording, because the behaviour being pinned is already the behaviour the code implements and the specs describe (Requirements 1 to 4).

## Preserved behavior

1. Recognised subdivision flags, the family joiner sequence, the check-mark presentation selector, and the keycap sequence still pass unreported. Representative test: `agent-lint/src/rules/invisible-unicode.test.ts` "does not report invisible characters inside emoji grapheme clusters". Regression never allowed: any of those recognised sequences reported after this change.
2. Tag characters after a general emoji and after a regional indicator, a variation-supplement selector after an emoji, and a joiner or variation selector after a letter are still reported. Representative tests: "reports tag characters after a general emoji as one run at the first tag character", "reports tag characters after a regional indicator as one run at the first tag character", "reports a variation-supplement selector after an emoji", and "reports a ZWJ and a variation selector after a letter" in `agent-lint/src/rules/invisible-unicode.test.ts`. Regression never allowed: any of those payloads passing unreported, or the new one-sided cases displacing them.
3. Run grouping, run breaking at an exempt character, UTF-16 columns after an astral character, fence reporting, later-line runs, leading-BOM handling, clean-text silence, and the single seven-field registry NDJSON line stay unchanged. Representative tests: "breaks a run at an invisible character skipped inside an emoji cluster", "counts columns in UTF-16 code units after an astral character", "reports invisible characters inside a fence", "does not report a leading BOM but reports a later BOM and a second leading BOM", and "reports exactly one seven-field NDJSON line through the registry and exits 1" in `agent-lint/src/rules/invisible-unicode.test.ts`. Regression never allowed: a changed message, column, or run count for any existing expectation.

## Assumptions

1. The rule under test is `invisibleUnicode` at `agent-lint/src/rules/invisible-unicode.ts:141` `export const invisibleUnicode`, with its exemption helpers `recognisedSubdivisionFlagExemptions` at `agent-lint/src/rules/invisible-unicode.ts:48` and `isExemptCharacter` at `agent-lint/src/rules/invisible-unicode.ts:75`.
2. The tag-run exemption requires at least one tag character and a contiguous cancel tag, in the condition at `agent-lint/src/rules/invisible-unicode.ts:62` `end > index + 1` with `codePoints[end] === CANCEL_TAG` at `agent-lint/src/rules/invisible-unicode.ts:64`, so an unterminated run and an immediately-cancelled run both receive no exemption.
3. The presentation-selector exemption after a keycap base requires the next code point to be the keycap mark, at `agent-lint/src/rules/invisible-unicode.ts:90` `isKeycapBase(previous)` with `codePoints[index + 1] === KEYCAP` at `agent-lint/src/rules/invisible-unicode.ts:92`, so a digit followed by U+FE0F alone is not exempt.
4. The zero-width joiner exemption requires an extended pictographic character on both sides, at `agent-lint/src/rules/invisible-unicode.ts:95` `codePoint === ZERO_WIDTH_JOINER` with the before-and-after checks at `agent-lint/src/rules/invisible-unicode.ts:97` and `agent-lint/src/rules/invisible-unicode.ts:100`, so a pictographic character followed by a joiner and a letter is not exempt.
5. Columns are UTF-16 code units via `positionAt` at `agent-lint/src/markdown/position.ts:1` `export function positionAt`, applied in `invisibleUnicode` at `agent-lint/src/rules/invisible-unicode.ts:153`, so the first tag character after the astral black flag is at column 3.
6. The spec already states these boundaries at `product/specs/agent-lint.md:55` "a zero-width joiner with an extended pictographic character on both sides in the same cluster" and "tag characters that decode to a recognised subdivision identifier (`gbeng`, `gbsct`, or `gbwls`) following the black flag character and ending with the cancel tag", so no spec change is required for a test-only pin.
7. The root diff check does not cover the `agent-lint` package, whose own scripts are `typecheck`, `test`, and `lint` at `agent-lint/package.json:6`, so those runs plus the root `lint:agents` script at `package.json:28` must also pass.

## Existing functionality

1. The direct test helper `runRuleDirectly` at `agent-lint/src/rules/invisible-unicode.test.ts:25`, reused for the new direct checks with exact `{line, column, message}` assertions.
2. The recognised-flag and other exempt-cluster expectations at `agent-lint/src/rules/invisible-unicode.test.ts:74` "does not report invisible characters inside emoji grapheme clusters", left unchanged and kept green beside the new negative cases.
3. The terminated-tag-sequence expectations at `agent-lint/src/rules/invisible-unicode.test.ts:95` "reports a terminated tag sequence spelling an ordinary word after the black flag" and at `agent-lint/src/rules/invisible-unicode.test.ts:110` "reports a recognised subdivision identifier with an extra tag character after the black flag", whose run-at-first-tag-character shape the incomplete-sequence case mirrors.
4. The letter-attached joiner and selector expectations at `agent-lint/src/rules/invisible-unicode.test.ts:151` "reports a ZWJ and a variation selector after a letter", whose one-sided shapes the new pictographic-side joiner and keycap-base selector cases complement.

## Implementation steps

1. In `agent-lint/src/rules/invisible-unicode.test.ts`, add direct `runRuleDirectly` cases using unicode escapes only: a black flag followed by tag characters with no cancel tag reported once as a run at the first tag character listing those code points; a black flag immediately followed by the cancel tag reported on its own; an extended pictographic character, a zero-width joiner, and a letter with the joiner reported at its own column as U+200D; and a digit followed by U+FE0F with no keycap mark reported as U+FE0F. Leave every existing expectation unchanged. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification.
2. Confirm `product/specs/agent-lint.md` already describes these boundaries and change no spec, README, help, or production file. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification.

## Tests

All tests are in `agent-lint/src/rules/invisible-unicode.test.ts`, using the existing `runRuleDirectly` helper with unicode escapes only, never literal invisible characters in the test source.

- New case (Requirement 1): a black flag followed by tag characters with no cancel tag is reported once as a run at the first tag character, with the run count and code points in the message.
- New case (Requirement 2): a black flag immediately followed by the cancel tag is reported on its own at the first tag character.
- New case (Requirement 3): an extended pictographic character, a zero-width joiner, and a letter report the joiner at its own column as U+200D.
- New case (Requirement 4): a digit followed by U+FE0F with no keycap mark reports U+FE0F at its own column.
- Preserved cases: the family, check-mark, keycap, recognised-flag, general-emoji tag, regional-indicator tag, variation-supplement, letter-attached, run-breaking, column, fence, BOM, later-line, clean-text, and registry NDJSON expectations stay unchanged.

## Out of scope

- Any production change to the exemption helpers, the rule registry, the explanation, the message format, run grouping, or column counting.
- Negative tests for any other exemption boundary beyond the four named here.
- Any spec, README, or help wording change, since the pinned behaviour is already described at `product/specs/agent-lint.md:55` and help describes no agent-lint command, flag, or key binding affected here.
- Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root diff check does not cover this package. No source file exceeds the 200-line limit; the test file is exempt from that limit.
2. `npm run lint:agents` from the repository root prints nothing and exits 0 on the current tree.
3. The direct checks in the Tests section are the concrete verification: each new payload produces exactly the stated column and message, while the recognised flags and other exempt clusters produce none. A failure shows as a missing report for a payload case, an extra report for a recognised sequence, or a wrong column or code-point list.
