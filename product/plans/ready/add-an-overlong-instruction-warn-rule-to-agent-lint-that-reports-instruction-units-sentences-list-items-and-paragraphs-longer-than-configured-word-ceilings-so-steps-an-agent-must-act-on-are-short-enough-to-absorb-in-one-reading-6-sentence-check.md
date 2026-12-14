# Overlong instruction 6 — add the sentence check and keep findings in text order

**Complexity: 4/10** — ~20 added lines in one rule file with 7 requirements and 15 scenarios (p=5.04).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-3-sentence-units.md`, `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-4-rule-block-checks.md`, `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-5-list-item-check.md`.

## Goal

Complete the rule's third unit: walk each block's sentences with subplan 3's sentence-units module, report an overlong sentence at its own line and first-character column, and keep every finding in text order with the block finding before a sentence finding at the same position. No check suppresses another, and the sentence walk runs for every block whether or not that block was over its own ceiling, so a sentence inside an overlong list item draws both findings while a sentence in a short block still reports.

## Requirements

1. Sentences come from subplan 3's sentence-units module, called once per block with the file's raw text and the block's 1-based first line, never from the block's collapsed text (source Requirement 12, delivered by subplan 3 and consumed here).
2. A sentence with more words than `sentence_max_words` reports once per occurrence, at its recorded line and first-character column, with `Overlong sentence: <n> words (maximum <option>)`, where `<n>` is that sentence's masked word count and `<option>` is the configured ceiling (source Requirement 17).
3. Within one file, findings print in text order by line and column. At an identical position the block finding prints before the sentence finding starting there (source Requirement 19).
4. No check suppresses another: a sentence inside an overlong list item draws both the list-item finding and the sentence finding, and a sentence over its ceiling reports even when its block is under the block ceiling (source Requirement 11).
5. A sentence exactly at its ceiling reports nothing; one word over reports (source Requirement 7, sentence half).
6. Sentence word counts come from the masked sentence text, while list-item and paragraph counts follow `segmentBlocks` on the raw line. A long code span inside a list item can lift the item over its ceiling without lifting any sentence over its own, pinned by a test (source Requirement 18).
7. A file whose units all sit at or under their ceilings produces no findings; an empty file and a file of only headings or fences yield no blocks, so no sentence is walked (source Requirement 21).

## Design decisions

- Run the sentence walk for every segmented block, after that block's own list-item or paragraph check and whether or not it reported, so the two checks are independent by construction rather than by a special case.
- Emit in one pass per block: report the block finding first, then that block's sentence findings in their order. The sentence-units module yields units in text order by construction (it slices at successive breaks), every sentence starts at or after its block's first non-blank column, and later blocks start on later lines, so the pass is already text order and needs no sort or whole-file buffer. An identical position can only be the block's own opening position (a markerless paragraph), where the block finding is emitted first by construction.
- Read `sentence_max_words` once per file at the top of `check` through the same `numericOption` helper as the block options, falling back to the rule's default constant.
- Keep the sentence reporting in `rule.ts`; `sentence-units.ts` returns data only, so the message and threshold stay with the rule's other messages.
- Never compact `rule.ts` to fit the 200-line cap: if the sentence loop would push it over, move the per-block sentence reporting into a sibling module in the same rule directory (the `duplicate-block-across-files` / `clustering.ts` precedent) and import it directly.
- No new dependency.

## Preserved behavior

1. The paragraph check keeps reporting exactly one `Overlong paragraph` finding at the block's first line and first non-blank column; it must never move, duplicate, or disappear because a sentence in the same block also reports. Pinned by the paragraph cases subplan 4 adds to `agent-lint/src/rules/overlong-instruction/rule.test.ts`.
2. The list-item check keeps separating a parent item from its sub-bullets; a parent must never absorb a child's words or lose its finding when a sentence reports. Pinned by the hierarchy cases subplan 5 adds to the same file.
3. The options reader keeps honoring configured thresholds for the block checks, and `validateOptions` keeps rejecting an unknown key and a non-positive integer with the same details. Pinned by subplan 4's options cases.
4. `segmentBlocks` keeps its four-field `SegmentedBlock` and both segmentation modes, because this subplan edits neither it nor its tests; the sentence range stays re-derived in `sentence-units.ts` rather than by adding a last-line field or changing segmentation. Pinned by `agent-lint/src/markdown/segment-blocks.test.ts` "continues a block through indented marker-looking lines and keeps an indented ordered digit" and the opt-in cases subplan 2 adds there.

## Assumptions

1. The per-file `check` receives the configured options as its third argument once subplan 1 delivers it, and `lintFiles` forwards each enabled entry's options; today `check` takes only `(file, report)` — `agent-lint/src/rule.ts:19` "`check: (file: LintFile, report: Report) => void;`".
2. Subplan 3 delivers `SentenceUnit` with `line`, `column`, and `words`, and one function taking the file's raw text and a block's 1-based first line, returning the units in text order.
3. A block carries its first line and first non-blank column, both 1-based, and no last line, so the rule reports at those positions and the sentence range is re-derived by subplan 3's module rather than read off the block — `agent-lint/src/markdown/segment-blocks.ts:13` "`export interface SegmentedBlock {`" with `:14` "`firstLine: number;`" and `:15` "`firstNonBlankColumn: number;`".
4. Non-test agent-lint sources are held to 200 non-blank, non-comment lines, so `rule.ts` must stay under it after the sentence loop is added and the loop moves to a sibling module if it cannot — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`".
5. A sentence's recorded position is the 1-based index of its first character in its source line: after the leading blanks, list marker, and checkbox on the opening line (computed with `contentStart` on that line with leading blanks removed) and after leading blanks on a continuation line, as subplan 3 delivers it.
6. Block counts and sentence counts differ by design: `segmentBlocks` counts `keyWords` on the raw line, code span included — `agent-lint/src/markdown/segment-blocks.ts:67` "`open.words.push(...keyWords(rawLine));`" — while a sentence counts `keyWords` of its masked text.

## Existing functionality

1. The sentence walk with protected-span masking, range derivation, and recorded positions, consumed as delivered by subplan 3 — `agent-lint/src/rules/overlong-instruction/sentence-units.ts` (its single exported function).
2. The rule file, block loop, classifier, and `numericOption` options reader from subplan 4, extended here with the sentence branch — `agent-lint/src/rules/overlong-instruction/rule.ts`.
3. The list-item branch and hierarchy from subplan 5, whose cases must keep passing.
4. The opt-in segmentation mode from subplan 2, used by the block loop.
5. The fixture harness pattern through `runCli` with a per-rule `fixtures/agent-lint.config.json` — `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts:35` "`function runFixture() {`".
6. Word-list helpers that generate counted text in the sibling tests, to reuse for boundary cases — `agent-lint/src/markdown/segment-blocks.test.ts:4` "`function tokens(count: number, prefix = 'token', start = 1): string[] {`".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. In `agent-lint/src/rules/overlong-instruction/rule.ts`, import the sentence-units function, read `sentence_max_words` once at the top of `check`, and after the block's own check walk that block's sentence units and report each overlong one with its exact message and position. Build as above.
2. Extend `agent-lint/src/rules/overlong-instruction/rule.test.ts` and its fixtures with the sentence cases. Build as above.

## UI design

1. **Command line.** The surface is the existing agent-lint NDJSON stream: a sentence finding is one line with the same seven fields as every other rule, in file order and then text order within a file (Requirement 3), documented under "Output format" in `agent-lint/README.md`. A `warn` finding never fails the run: the CLI exits 0 with the lines printed. No flag, prompt, colour, summary, key binding, or focus behavior is added; the position contract gains the sentence's first-character column (Requirement 2).

## Tests

- `agent-lint/src/rules/overlong-instruction/rule.test.ts`:
  - No suppression (requirement 4): one list item over 200 words whose first sentence is over 100 words produces both findings, the block finding first; a 101-word sentence in a paragraph under 400 words reports the sentence alone.
  - Once per occurrence (requirement 2): two overlong sentences in one block produce two findings in text order, each with its own count and position.
  - Ordering (requirement 3): a paragraph whose first sentence starts at the block's own position prints the block line before the sentence line; findings from two blocks appear in text order.
  - Boundaries (requirement 5): a sentence at exactly 100 words reports nothing and 101 reports once with `Overlong sentence: 101 words (maximum 100)` at its line and column.
  - Masking (requirements 2, 6): periods in code spans, link destinations, bare URLs, filenames such as `editor-tab.md`, and version strings such as `3.11.2` do not split sentences; `e.g.`, `i.e.`, `etc.`, and `vs.` before a capital do not split; decimals do not split; a sentence after such a span reports its true line and column.
  - Sentence edges (requirements 2, 6): a sentence spanning wrapped lines reports where it starts; a block's final unit without terminal punctuation is counted; a sentence beginning mid-line after a short sentence reports at its own first-character column; a list item's first sentence reports after the marker, not at the marker.
  - Counting difference (requirement 6): a long code span inside a list item counts toward the item through `segmentBlocks` but contributes no words to any sentence count.
  - Clean (requirement 7): text whose every unit is at or under its ceiling produces no findings.
- The paragraph, list-item, and options cases subplans 4 and 5 added to the same file stay green unchanged (Preserved behavior 1–3), and the default-severity map in `agent-lint/src/run-cli.test.ts` is untouched.

## Out of scope

- Enabling the rule in the root configuration; the next subplan owns it.
- Companion documentation.
- Changing `sentence-units.ts` unless a test proves its contract wrong, in which case the fix keeps its exported shape.
- Changing `segmentBlocks`, `maskCode`, or the block checks' messages and positions.
- Any fixer or suppression behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Then build with `npm --prefix agent-lint run build` and check the output by hand in a scratch directory with a scratch `agent-lint.config.json` naming the rule at `warn` with the three thresholds at their defaults:

- From the repository root, write a 201-word list item whose first sentence is 101 words and run `node agent-lint/dist/cli.js --config <scratch config> --file <scratch file>`. Expect exit 0 and two warn lines: `Overlong list item` at the item's first non-blank column, then `Overlong sentence` at the sentence's own column. One line only means a check suppressed the other; a sentence position at the marker is the other visible failure.
- Write a 401-word paragraph whose first sentence is 101 words and run the same command. Expect the `Overlong paragraph` line before the `Overlong sentence` line at the identical line and column, which is the tie-break Requirement 3 pins.
