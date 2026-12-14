# Overlong instruction 5 — add the list-item check and keep a parent item free of its sub-bullets

**Complexity: 3/10** — ~12 production lines in the existing rule with 7 requirements and 10 scenarios (p=4.78).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-2-list-boundaries.md`, `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-4-rule-block-checks.md`.

## Goal

Add the rule's second reporting check: a list item over `list_item_max_words`, reported at the item's own first line and first non-blank column. Because the segmentation mode from subplan 2 starts a block at an indented sub-bullet, a parent item's count covers only its own prose up to its first child, and the child is checked in its own right. The paragraph check from subplan 4 keeps reporting unchanged, and each block is classified as exactly one unit type.

## Requirements

1. A block whose first line, with leading blanks removed, satisfies `isListItemLine` is a list item; when its word count, the length of the block's `words` array, exceeds `list_item_max_words`, it reports once at the block's `firstLine` and `firstNonBlankColumn` (1-based) with `Overlong list item: <n> words (maximum <option>)`, where `<n>` is that word count and `<option>` is the resolved numeric ceiling, e.g. `Overlong list item: 201 words (maximum 200)` (source Requirements 9–10, list-item half).
2. A list item exactly at its ceiling reports nothing; only a count strictly greater reports, and the ceiling is 200 when the option is absent (source Requirements 5 and 7, list-item half).
3. A list item is never also reported as a paragraph, even when it exceeds both ceilings: classification is exclusive and the paragraph report is the `else` branch (source Requirement 9).
4. A sub-bullet is its own block and is never counted in its parent; it can be reported in its own right when its own prose is overlong (source Requirements 8 and 22). A parent whose own prose is under the ceiling reports nothing even when its sub-bullet would push a naive joined count over.
5. Continuation lines count toward the item they continue, and a parent's words stop at its first sub-bullet. A marker-looking line `isListItemLine` rejects even after trimming, such as a ten-digit ordered marker or a marker without a following space, stays a continuation (source Requirement 8).
6. A blockquoted list item is a list-item block, reported like any other at its first non-blank column. Blockquote handling is exactly `isListItemLine`'s: no new blockquote stripping is added, so a line it does not recognize stays in its block (source Requirement 23, list-item half).
7. Custom `list_item_max_words` values from direct options and from fixture config are honored (source Requirement 5).

## Design decisions

- Extend the existing classifier branch rather than add a second loop: subplan 4's `check` already computes the trimmed first line and tests `isListItemLine`, so the list-item branch reads `list_item_max_words` with the same local `numericOption` helper and named default constant subplan 4 uses for `paragraph_max_words`, and reports the item, while the `else` branch keeps its paragraph report. The duplicate-block rule's private helper at `agent-lint/src/rules/duplicate-block-across-files/rule.ts:92` "`function numericOption(options: RuleOptions | undefined, key: string): number | undefined {`" is the model, but it is not exported, so the rule keeps its own copy.
- Count with `block.words.length`, never a recount of `block.text`: `segmentBlocks` counts raw lines after `contentStart`, while the sentence check counts masked text (source Requirement 18), and the list-item count must match the block split that produced it.
- Rely on the segmentation mode for the hierarchy: no manual parent/child arithmetic is added in the rule, because the blocks already separate at every list marker, flush or indented. A joined-count fallback would double-count and drift from `segmentBlocks`.
- Keep blockquote handling inherited exactly: the classifier tests `isListItemLine` on the trimmed raw line, so `> - x`, `>- x`, and `>> - x` are list items while `>   - x` is not.
- Keep the message shape identical to the paragraph one with the unit name substituted, so the position contract and the NDJSON fields are the same for both.
- No new dependency.

## Preserved behavior

1. The paragraph check keeps its message, position, and one-finding-per-block behavior: it must never lose, duplicate, or reorder a paragraph finding when the list-item branch is added, and a list item must never fall through to it. Pinned by subplan 4's paragraph-boundary, blockquote, exclusion, and empty/clean cases in `agent-lint/src/rules/overlong-instruction/rule.test.ts`.
2. Default segmentation keeps folding an indented sub-bullet into the open block, because the new mode is opt-in and `duplicate-block-across-files` never opts in: it must never change a default-mode block's words or anchors. Pinned by `agent-lint/src/markdown/segment-blocks.test.ts` "continues a block through indented marker-looking lines and keeps an indented ordered digit".
3. The rule stays registered at `warn` with its three option defaults, so every registered rule keeps a default severity. Pinned by `agent-lint/src/run-cli.test.ts` "gives every registered rule a default severity".

## Assumptions

1. The opt-in mode is `segmentBlocks`'s third argument, an options object with `closeAtIndentedListItems: true`, as subplan 2 delivers it; today the closing test is `if (isListItemLine(rawLine)) {` at `agent-lint/src/markdown/segment-blocks.ts:58`, and `isListItemLine` does not skip leading blanks (`agent-lint/src/markdown/line-normalization.ts:85` "`export function isListItemLine(line: string): boolean {`"), so an indented sub-bullet continues the open block.
2. `isListItemLine` strips blockquote markers first and then a list marker at `agent-lint/src/markdown/line-normalization.ts:85`, and `firstNonBlankIndex` returns a line's first non-blank index at `agent-lint/src/markdown/line-normalization.ts:11` "`export function firstNonBlankIndex(line: string): number {`"; the caller slices the line before testing because the predicate does not skip leading blanks.
3. The per-file `check` receives the configured options as its third argument after subplan 1 lands; today `agent-lint/src/rule.ts:19` is "`check: (file: LintFile, report: Report) => void;`" and `agent-lint/src/lint.ts:67` is "`rule.check(file, report);`".
4. Subplan 4's rule already segments with the mode, classifies each block as list item or paragraph, and reads `paragraph_max_words` with a local `numericOption` helper and a named default constant, so this subplan adds only the list-item reporting branch to what it inherits (`add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-4-rule-block-checks.md`, its Requirements 5–7 and Design decisions).
5. A segmented block carries `firstLine`, `firstNonBlankColumn` (1-based), `words`, and `text` (`agent-lint/src/markdown/segment-blocks.ts:13` "`export interface SegmentedBlock {`"), so the count and the position come from the block itself.
6. Non-test agent-lint sources are held to 200 non-blank, non-comment lines, so `rule.ts` must stay at or under it after the branch is added — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`".

## Existing functionality

1. The rule file, options reader, and block loop from subplan 4 in `agent-lint/src/rules/overlong-instruction/rule.ts`, whose options reading follows `agent-lint/src/rules/duplicate-block-across-files/rule.ts:92` "`function numericOption(options: RuleOptions | undefined, key: string): number | undefined {`".
2. The opt-in segmentation mode from subplan 2, which separates parent items from sub-bullets; `agent-lint/src/markdown/segment-blocks.ts:58` "`if (isListItemLine(rawLine)) {`" is the closing test it widens.
3. The list-item predicate used for classification — `agent-lint/src/markdown/line-normalization.ts:85` "`isListItemLine`".
4. The fixture harness pattern through `runCli` with a per-rule `fixtures/agent-lint.config.json` — `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts:35` "`function runFixture() {`".
5. The word-list helper pattern for building counted text in sibling tests — `agent-lint/src/markdown/segment-blocks.test.ts:4` "`function tokens(count: number, prefix = 'token', start = 1): string[] {`".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Add the list-item branch and its `list_item_max_words` read to `agent-lint/src/rules/overlong-instruction/rule.ts`, keeping the file at or under the 200-line cap. Build as above.
2. Extend `agent-lint/src/rules/overlong-instruction/rule.test.ts` and its fixtures with the list-item, exclusive-classification, hierarchy, continuation, and blockquote cases, adding each new fixture file to the fixture `agent-lint.config.json`. Build as above.

## Tests

- `agent-lint/src/rules/overlong-instruction/rule.test.ts`:
  - List-item boundaries (requirements 1–2): an item at exactly 200 words reports nothing and 201 reports once with `Overlong list item: 201 words (maximum 200)`, its line, and its column; a custom threshold is honored from direct options and from fixture config.
  - Exclusive classification (requirement 3): an item over both the list-item and paragraph ceilings prints only the list-item line.
  - Hierarchy and continuation (requirements 4–5): a parent whose own prose is under the ceiling but whose sub-bullet pushes a joined count over reports nothing for the parent; the sub-bullet over its own ceiling reports as its own list item; continuation lines count toward the item they continue; a ten-digit marker-looking continuation stays in the item.
  - Blockquoted item (requirement 6): `> - ` and `>> - ` list items report as list items at their first non-blank column, 1 for both; a blockquoted paragraph still reports as a paragraph through subplan 4's case.
- Subplan 4's paragraph, options, exclusion, and empty/clean cases in `rule.test.ts` stay green unchanged (preserved behavior 1).
- `agent-lint/src/run-cli.test.ts` "gives every registered rule a default severity" stays green unchanged (preserved behavior 3).

## Out of scope

- The sentence check, finding order, and no-suppression; subplan 6 owns them.
- Enabling the rule in the root configuration (subplan 7).
- Companion documentation (subplan 8).
- New blockquote marker handling: `>   - x` stays unrecognized because `isListItemLine` does not see past the extra blank.
- Any new dependency.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

Manual, after `npm --prefix agent-lint run build`: create `./temp/` if it is absent, write `./temp/hierarchy.md` with a 150-word parent item followed by an indented 210-word sub-bullet, then from `agent-lint/` run `node dist/cli.js --rule overlong-instruction --file ../temp/hierarchy.md`. Expect exactly one `Overlong list item` line, at line 2, column 3. A line at line 1, column 1 means the parent absorbed its child; two lines means the parent was counted with the child's words even though the child is also its own block. Then replace the sub-bullet with a 110-word indented continuation line with no marker under the same 150-word parent and rerun: expect exactly one line at line 1, column 1, because the continuation counts toward the item. No line at all means the continuation was split out of the item.
