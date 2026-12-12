# Close the invisible-unicode emoji-cluster bypass

**Complexity: 5/10** — ~60 added production lines, 1 production file, 7 requirements, 14 scenarios, 3 new units (p=5.26)

## Goal

Close a security bypass in the `invisible-unicode` rule by reporting hidden tag and variation-selector payloads attached to an emoji instead of exempting the whole grapheme cluster. The recorded finding states that the rule skips every invisible code point in a cluster containing an extended pictographic character, a regional indicator, or a keycap mark, so tag characters and variation-supplement selectors appended to any emoji pass unreported. The source plan's Requirement 12 and subplan 5 Requirement 4 used that broad cluster wording, which allowed the exemption to cover every invisible character in such a cluster. That broad wording is deliberately superseded for this repair by the recorded finding: valid emoji sequences need only specific code points in specific positions, and only those positions stay exempt, so invisible content hidden beside an emoji is reported while legitimate emoji sequences keep passing.

## Requirements

1. A presentation selector, U+FE0E or U+FE0F, is exempt only when it immediately follows an extended pictographic character in the same cluster, or when it sits between a keycap base (a digit, `#`, or `*`) and its combining keycap mark U+20E3.
2. A zero-width joiner U+200D is exempt only when an extended pictographic character precedes it in the same cluster and another extended pictographic character follows it in the same cluster.
3. Tag characters in the Unicode Tags block U+E0000 to U+E007F are exempt only as a complete tag sequence that follows the black flag character U+1F3F4 contiguously and ends with the cancel tag U+E007F, with at least one tag character before the cancel tag. Every other tag character is reported, including a tag sequence after a general emoji or after a regional indicator and an incomplete tag sequence after the black flag.
4. The combining keycap mark U+20E3 is exempt only after a digit, `#`, or `*`, with at most one presentation selector between the base and the mark.
5. Every other invisible code point in an emoji-containing cluster is reported, including tag letters after a general emoji, tag letters after a regional indicator, and a variation-supplement selector (U+E0100 to U+E01EF) after an emoji. Each such payload is reported once as a run at its first character, using the existing run grouping, message format, and UTF-16 columns.
6. The leading byte-order mark handling stays unchanged: a BOM at string index 0 is not reported, and the same character anywhere later is reported. The rule keeps scanning the raw text, fences included, and keeps grouping adjacent reported characters into runs across cluster boundaries.
7. The exemption statements in `product/specs/agent-lint.md` and `agent-lint/README.md` describe the narrowed sequences in Requirements 1 to 4 rather than any cluster containing an emoji-like character.

## Design decisions

- Replace the cluster-wide skip with a per-code-point exemption decision inside `reportableHits` in `agent-lint/src/rules/invisible-unicode.ts`. The leading-BOM handling and the run grouping in `invisibleUnicode` stay unchanged, so only which code points become hits changes.
- Exempt a presentation selector by its immediate neighbours: an extended pictographic predecessor in the same cluster, or a keycap base before it and the keycap mark after it (Requirement 1).
- Exempt a zero-width joiner when any extended pictographic character appears earlier in the same cluster and any extended pictographic character appears later in the same cluster (Requirement 2). Searching the whole cluster on each side keeps sequences whose joiner follows a presentation selector or a modifier after an extended pictographic base exempt, while a joiner with no pictographic character on either side stays reported.
- Exempt tag characters only inside a contiguous run of tag characters immediately after U+1F3F4 that ends at U+E007F (Requirement 3). Precomputing that contiguous, terminated run before the per-character scan keeps incomplete sequences and sequences after any other base reported.
- Exempt the keycap mark from its preceding one or two code points: a keycap base directly before it, or a presentation selector directly before it with a keycap base before that selector (Requirement 4).
- Report every remaining invisible code point in the cluster, whatever emoji-like characters surround it (Requirement 5). No new exemption is added for linguistic uses, other variation selectors, or other invisible characters beside an emoji.

## Preserved behavior

1. Legitimate emoji sequences still pass: a family ZWJ sequence, a check mark with U+FE0F, and a keycap are not reported. Representative test: `agent-lint/src/rules/invisible-unicode.test.ts` "does not report invisible characters inside emoji grapheme clusters", in its updated form with the black-flag tag sequence in place of the regional-indicator tag expectation. Regression never allowed: one of those sequences reported after this change.
2. A zero-width joiner or variation selector after a letter is still reported. Representative test: `agent-lint/src/rules/invisible-unicode.test.ts` "reports a ZWJ and a variation selector after a letter".
3. Run grouping, run breaking at an exempt character, UTF-16 columns after an astral character, fence reporting, later-line runs, BOM handling, clean-text silence, and the single seven-field registry NDJSON line are unchanged. Representative tests: "breaks a run at an invisible character skipped inside an emoji cluster", "counts columns in UTF-16 code units after an astral character", "reports invisible characters inside a fence", "does not report a leading BOM but reports a later BOM and a second leading BOM", and "reports exactly one seven-field NDJSON line through the registry and exits 1" in `agent-lint/src/rules/invisible-unicode.test.ts`.
4. Masked rules and shared position reporting are unaffected: this change edits nothing under `agent-lint/src/markdown/`, so `maskCode` blanks exactly the same characters and `positionAt` keeps returning the same line and column for a given string index. Representative test: `agent-lint/src/rules/invisible-unicode.test.ts` "reports exactly one seven-field NDJSON line through the registry and exits 1", which pins the reported position through the registry.

## Assumptions

1. The cluster-wide skip lives in `hasEmoji` and its use in `reportableHits`: `agent-lint/src/rules/invisible-unicode.ts:16` `function hasEmoji` and `agent-lint/src/rules/invisible-unicode.ts:37` `if (hasEmoji(part.segment))`.
2. Invisible characters are found by the `Default_Ignorable_Code_Point` and `Bidi_Control` property escapes under the `u` flag: `agent-lint/src/rules/invisible-unicode.ts:4` `const INVISIBLE`.
3. Extended pictographic characters are tested with the `u`-flag `Extended_Pictographic` escape: `agent-lint/src/rules/invisible-unicode.ts:5` `const EXTENDED_PICTOGRAPHIC`.
4. Grapheme clusters come from `Intl.Segmenter` at grapheme granularity: `agent-lint/src/rules/invisible-unicode.ts:9` `const segmenter`.
5. The keycap mark is matched by code point: `agent-lint/src/rules/invisible-unicode.ts:7` `const KEYCAP`.
6. The leading-BOM exemption compares the string index with 0 inside the hit scan: `agent-lint/src/rules/invisible-unicode.ts:43` `!(codePoint === BOM && index === 0)`.
7. Run grouping and reporting stay in the rule's `check`: `agent-lint/src/rules/invisible-unicode.ts:71` `for (const hit of reportableHits(text))`, with positions from `positionAt(text, first.index)` at `agent-lint/src/rules/invisible-unicode.ts:64`.
8. The superseded broad wording is source Requirement 12 as carried into subplan 5: `product/plans/complete/5-new-agent-lint-rules-5-invisible-unicode-rule.md:16` "the exemption then covers every invisible character in that cluster". The recorded backlog finding replaces it for this repair, as the Goal states.
9. The current regional-indicator tag expectation passes only through the broad skip and is the expectation this repair deliberately changes: `agent-lint/src/rules/invisible-unicode.test.ts:80` `'\u{1F1FA}\u{1F1F8}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}\n'`.
10. The spec exemption paragraph to rewrite is at `product/specs/agent-lint.md:55` "An invisible character inside a grapheme cluster that contains an emoji is not reported".
11. The README exemption bullet to rewrite is at `agent-lint/README.md:191` "An invisible character in a grapheme cluster that contains an emoji".
12. The root diff check does not cover the `agent-lint` package, whose own scripts are `typecheck`, `test`, and `lint`: `agent-lint/package.json:8` `"typecheck"`, `agent-lint/package.json:9` `"test"`, `agent-lint/package.json:10` `"lint"`. The root `lint:agents` script builds the package and runs it: `package.json` `"lint:agents"`.

## Existing functionality

1. The grapheme walk and hit scan in `reportableHits`, at `agent-lint/src/rules/invisible-unicode.ts:34` `function reportableHits`, which this change keeps as the owner of per-code-point decisions while replacing the `hasEmoji` skip inside it.
2. The run grouping, message formatting, and flush logic in `invisibleUnicode.check`, at `agent-lint/src/rules/invisible-unicode.ts:52` `export const invisibleUnicode`, reused unchanged so reported payloads form runs exactly as before.
3. The shared position helper `positionAt` at `agent-lint/src/markdown/position.ts:1` `export function positionAt`, imported at `agent-lint/src/rules/invisible-unicode.ts:1` `from '../markdown/position.js'`, reused unchanged for UTF-16 columns.
4. Code masking at `agent-lint/src/markdown/mask-code.ts:168` `export function maskCode`, deliberately not reused and not edited, because this rule scans raw text so invisible characters inside fences are reported.
5. The direct test helper `runRuleDirectly` at `agent-lint/src/rules/invisible-unicode.test.ts:25` `function runRuleDirectly`, reused for the new direct checks with exact `{line, column, message}` assertions.

## Implementation steps

1. In `agent-lint/src/rules/invisible-unicode.ts`, replace the cluster-wide skip in `hasEmoji` and `reportableHits` with a per-code-point exemption decision inside `reportableHits` implementing Requirements 1 to 5, keeping the leading-BOM handling and leaving the run grouping in `invisibleUnicode` unchanged. Remove the now-unused emoji-cluster predicate and any constant only it used. In the same landing step, update `agent-lint/src/rules/invisible-unicode.test.ts` as the Tests section describes, so the package suite stays green at the checkpoint. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification.
2. Update the invisible-unicode exemption paragraph in `product/specs/agent-lint.md` and the exemption bullet in `agent-lint/README.md` to describe the narrowed sequences in Requirements 1 to 4 and the reporting in Requirement 5. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification.

## UI design

1. Command-line output only: `npm run lint:agents` and agent-lint NDJSON lines keep the same seven fields, explanation, and message shape, while files carrying a hidden payload beside an emoji now produce a violation line where they previously passed cleanly. Columns point at the first reported character of the run, as before.
2. No new option, prompt, or display is added, and a clean run still prints nothing and exits 0.

## Tests

All tests are in `agent-lint/src/rules/invisible-unicode.test.ts`, using the existing `runRuleDirectly` helper with unicode escapes only, never literal invisible characters in the test source.

- Preserved cases (Requirements 1, 2, 4, and 6): the family ZWJ sequence, the check mark with U+FE0F, and the keycap `1` with U+FE0F and U+20E3 stay unreported; the zero-width joiner and variation selector after a letter stay reported; the run-break, column, fence, BOM, later-line, clean-text, and registry NDJSON cases stay as they are.
- Changed case (Requirement 3): the regional-indicator tag expectation in the emoji-cluster test is replaced by a black-flag tag-sequence flag, U+1F3F4 followed by the `gbeng` tag characters and the cancel tag, staying unreported.
- New case (Requirements 3 and 5): tag characters after a general emoji are reported once as one run at the first tag character, with the run's count and code points in the message.
- New case (Requirements 3 and 5): tag characters after a regional indicator pair are reported once as one run at the first tag character.
- New case (Requirement 5): a variation-supplement selector after an emoji is reported once at its own column.

## Out of scope

- The broad cluster exemption from source Requirement 12, superseded for this repair as the Goal states, and any other exemption beyond Requirements 1 to 4, including linguistic uses of joiners or selectors after a letter.
- Changes to `maskCode`, `positionAt`, the rule registry, the root config, the explanation, or the message format.
- Hand-written code-point tables for invisible characters; detection keeps using the Unicode property escapes.
- Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns.
- The other agent-lint rules and any other backlog entry on this branch.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root diff check does not cover this package. No source file exceeds the 200-line limit.
2. `npm run lint:agents` from the repository root prints nothing and exits 0 on the current tree, so no checked instruction file carries one of the newly reported payloads.
3. The direct checks in the Tests section are the concrete verification: a tag payload after a general emoji or a regional indicator and a variation-supplement selector after an emoji each produce exactly one run report at the first such character, while the family, presentation-selector, keycap, and black-flag tag sequences produce none. A failure shows as a missing report for a payload case, an extra report for a legitimate sequence, or a wrong column or code-point list.
