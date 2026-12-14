# Overlong instruction 4 — add the rule, its options contract, and the paragraph check

**Complexity: 6/10** — ~80 added lines for a new rule plus a registry edit, with 13 requirements and 17 scenarios (p=5.80).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-1-per-file-options.md`, `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-2-list-boundaries.md`.

## Goal

Create the `overlong-instruction` rule with its exact identity, its three positive-integer threshold options, and its first reporting check: an overlong paragraph. Register it at `warn` and pin the default-severity map. It consumes subplan 1's third `check` argument for the options and subplan 2's `SegmentOptions` mode for indented list boundaries, and redefines neither. The list-item check arrives in subplan 5 and the sentence check in subplan 6; this one delivers a rule that compiles, validates, and reports one unit type through the per-file loop. It is not added to the root configuration yet, so `npm run lint:agents` stays green.

## Requirements

1. The rule id is `overlong-instruction` and its explanation is exactly "An instruction unit should be short enough to act on in one reading." (source Requirement 1).
2. The rule is per-file only: it implements `check` and `validateOptions`, and no `checkAll`, so its findings print in the per-file loop as each file is linted, never after the whole run (source Requirement 3).
3. The three options are `sentence_max_words` (default 100), `list_item_max_words` (default 200), and `paragraph_max_words` (default 400), each a positive integer with a code default used when the option is absent. `check` reads each threshold once where it is used: this subplan reads only `paragraph_max_words`, and subplans 5 and 6 read the other two when they add their branches (source Requirement 5).
4. `validateOptions` accepts only those three keys. An unknown key returns `unknown option "<key>"`; a value that is not a positive integer (zero, negative, fractional, `NaN`, infinity, or non-number) returns `<option> must be a positive integer`. Unknown keys are rejected before any value, and values are checked in the order sentence, list item, paragraph, so several bad options always produce the same first detail. The loader wraps either as `invalid option for rule "overlong-instruction": <detail>` (source Requirement 6).
5. Each file is segmented with `segmentBlocks(file.text, 1, { closeAtIndentedListItems: true })`, the `SegmentOptions` mode subplan 2 adds. That call reuses `segmentBlocks`'s fence masking and its exclusion of headings and table rows. The mode closes the open block before every list-marker line, flush or indented, so a list item's words cover its own prose only up to its first sub-bullet, and it normalizes a marker-opening line as if flush so an indented ordered number and checkbox are not words. This plan consumes the mode and never edits `segment-blocks.ts` or default segmentation (source Requirement 8, rule-side segmentation).
6. A block whose first line, with leading blanks removed, satisfies `isListItemLine` is a list item; any other block is a paragraph. `isListItemLine` itself strips blockquote markers, so a blockquoted list item classifies as a list item. Words are the block's `words` array, counted as `block.words.length`. This subplan reports paragraphs only; subplan 5 adds the list-item branch (source Requirement 9).
7. A paragraph with more words than `paragraph_max_words` reports at the block's first line and first non-blank column with `Overlong paragraph: <n> words (maximum <option>)`, where `<n>` is `block.words.length` and `<option>` is the effective threshold (source Requirement 10, paragraph half).
8. A paragraph exactly at its ceiling reports nothing; only a count strictly greater than the ceiling reports (source Requirement 7, block half).
9. Fenced code, table rows, and headings are never reported, and a line consisting only of a code span ends a block instead of opening one. The rule adds no line filter of its own: `segmentBlocks` already excludes those lines, and `maskCode` already blanks a code-span-only line to a blank, which closes the block (source Requirement 20).
10. Blockquoted prose that is not a list item is a paragraph block, following `segmentBlocks` with no special blockquote handling, and reports at its first non-blank column like any other paragraph (source Requirement 23, paragraph half).
11. An empty file or a file of only headings or fences produces no findings, because `segmentBlocks` returns no blocks for those shapes (source Requirement 21, first two shapes).
12. The rule is registered in `ruleRegistry` and `defaultRuleSeverities` at `warn`, and the expected map in `agent-lint/src/run-cli.test.ts` "gives every registered rule a default severity" gains `'overlong-instruction': 'warn'`. The runtime fallback `defaultRuleSeverities[rule.id] ?? 'warn'` is not enough: that test compares the two key sets and the exact map (source Requirements 2 registry half and 28).
13. No new dependency is added to agent-lint; it uses Node built-ins and existing modules only (source Requirement 4).

## Design decisions

- Defaults live as named constants in `rule.ts` and are read with `numericOption(options, 'paragraph_max_words') ?? DEFAULT_PARAGRAPH_MAX_WORDS`, mirroring `agent-lint/src/rules/duplicate-block-across-files/rule.ts:92` "`function numericOption(options: RuleOptions | undefined, key: string): number | undefined {`". That helper is local to the sibling rule and is not exported, so the new rule defines its own copy of the three-line shape instead of importing from another rule's directory.
- `validateOptions` follows `validateDuplicateBlockOptions`: loop over `Object.keys(options)` against the accepted list, then test each present key with one `isPositiveInteger` helper (`typeof value === 'number' && Number.isInteger(value) && value > 0`). The detail wording is the source's `<option> must be a positive integer`, not the duplicate rule's `of at least` shape, because the source fixes the exact detail.
- Keep the rule file under the 200 non-blank-line cap. This subplan adds only the paragraph loop, so no extraction is expected; if the file nears the cap, extract a helper into a sibling module inside the rule directory, following the `duplicate-block-across-files` / `clustering.ts` precedent, rather than compacting the rule.
- Classify by slicing the block's first line at `firstNonBlankIndex` and passing the slice to `isListItemLine`, the same trimmed test the segmentation mode uses, so an indented sub-bullet that opens a block is a list item rather than a paragraph. Write one `if`/`else` now, with the paragraph report in the `else` branch, so subplan 5 adds one branch instead of rewriting the loop.
- Read `paragraph_max_words` once before the block loop and report each block's finding immediately. `segmentBlocks` returns blocks in line order, so a single rule's findings are already in text order and no sort or buffer is needed.
- Do not add the rule to `agent-lint.config.json` here. Enabling it is subplan 7, so this change cannot flood `lint:agents`.

## Preserved behavior

1. Config validation keeps rejecting a bare severity string, an unknown rule id, and an option a rule does not accept, with the same messages. The new `validateOptions` plugs into that path and must never weaken it for other rules: it must not accept an unknown key or a non-positive integer for `overlong-instruction`, and it must not change the message another rule receives. Pinned by `agent-lint/src/config.test.ts` "reports an option for a rule without an options hook as unknown" and "preserves options accepted by the rule hook and wraps its error detail".
2. Every registered rule keeps a default severity, and the key-parity test must never pass with a rule missing from `defaultRuleSeverities`. Pinned by `agent-lint/src/run-cli.test.ts` "gives every registered rule a default severity", whose expected map gains the new entry.

## Assumptions

1. `segmentBlocks` returns `firstLine`, `firstNonBlankColumn`, `words`, and `text`, and no last line — `agent-lint/src/markdown/segment-blocks.ts:13` "`export interface SegmentedBlock {`".
2. `isListItemLine` strips blockquote markers first through `stripBlockquoteMarkers` and recognizes a list marker after them, but does not skip leading blanks — `agent-lint/src/markdown/line-normalization.ts:85` "`export function isListItemLine(line: string): boolean {`" and `:58` "`function stripBlockquoteMarkers(line: string): number {`".
3. `firstNonBlankIndex` returns a line's first non-blank index, which the classifier adds back as a 1-based column offset — `agent-lint/src/markdown/line-normalization.ts:11` "`export function firstNonBlankIndex(line: string): number {`".
4. Block words are pushed from `keyWords(rawLine)`, so `block.words.length` is the count the paragraph message reports — `agent-lint/src/markdown/segment-blocks.ts:67` "`open.words.push(...keyWords(rawLine));`".
5. A line consisting only of a code span is blank after masking, so `segmentBlocks` closes there instead of opening a block — `agent-lint/src/markdown/segment-blocks.test.ts:142` pins it with the case "ends a block at a line consisting only of a code span and never joins it".
6. `segmentBlocks` returns no blocks for empty text or text of only headings or fences, so the rule needs no special case for those shapes — `agent-lint/src/markdown/segment-blocks.test.ts:197` "`it('returns no blocks for empty text or text of only headings or fences', () => {`".
7. Option validation errors are wrapped by the loader as `invalid option for rule "<id>": <detail>` — `agent-lint/src/config.ts:76` "`throw new ConfigError(\`invalid option for rule "${id}": ${detail}\`);`".
8. Every registered rule must appear in `defaultRuleSeverities`, pinned by an exact expected map, even though the runner falls back to `warn` for a missing key — `agent-lint/src/run-cli.test.ts:257` "`it('gives every registered rule a default severity', () => {`" with `agent-lint/src/run-cli.ts:85` "`severity: defaultRuleSeverities[rule.id] ?? 'warn',`".
9. A per-file `check` receives no options today; only `checkAll` receives the configured options, and subplan 1 widens `check` to a third optional argument — `agent-lint/src/rule.ts:19` "`check: (file: LintFile, report: Report) => void;`" and `agent-lint/src/lint.ts:67` "`rule.check(file, report);`".
10. Non-test agent-lint sources are held to 200 non-blank, non-comment lines — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`".
11. The package depends only on `talisman` at runtime, so Requirement 13 needs no `package.json` change — `agent-lint/package.json:19` "`"dependencies": {`".

## Existing functionality

1. Block segmentation at a caller-supplied minimum, with fence masking and heading/table exclusion, reused for every block check — `agent-lint/src/markdown/segment-blocks.ts:33` "`segmentBlocks`".
2. The list-item predicate and word counter the classification and counts stay consistent with — `agent-lint/src/markdown/line-normalization.ts:85` "`isListItemLine`" and `:104` "`keyWords`".
3. Option validation in the shape the new rule copies, including unknown-option rejection — `agent-lint/src/rules/duplicate-block-across-files/rule.ts:97` "`function validateDuplicateBlockOptions(options: RuleOptions): string | undefined {`".
4. The per-file rule shape the new rule follows, with the options parameter added by subplan 1 — `agent-lint/src/rules/filler-phrase/rule.ts:42` "`check: (file, report) => {`".
5. The registry and default severities every rule carries — `agent-lint/src/rule-registry.ts:14` "`export const ruleRegistry: Record<string, Rule> = {`" and `:32` "`export const defaultRuleSeverities`".
6. Fixture-driven rule tests through `runCli` with a per-rule `fixtures/agent-lint.config.json` — `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts:35` "`function runFixture() {`".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

Subplans 1 and 2 must be landed first: step 1 calls `rule.check(file, report, options)` and `segmentBlocks(..., { closeAtIndentedListItems: true })`. If either is absent, land that subplan rather than adding its change here.

1. Add `agent-lint/src/rules/overlong-instruction/rule.ts` with the identity, the three defaults, the local `numericOption` and `isPositiveInteger` helpers, `validateOptions`, and the per-file `check` doing segmentation, classification, and the paragraph report. Register it in `ruleRegistry` and `defaultRuleSeverities` at `warn` and add the entry to the parity test's expected map. Do not add it to the root config and do not touch `segment-blocks.ts`. Build as above.
2. Add `agent-lint/src/rules/overlong-instruction/rule.test.ts` and `fixtures/` with its own `agent-lint.config.json` naming the fixture files and the rule at `warn` with small pinned thresholds. Build as above.

## Tests

- `agent-lint/src/rules/overlong-instruction/rule.test.ts`:
  - Identity and registry (requirements 1, 12): the verbatim id and explanation, and a `runCli` fixture run proving the NDJSON shape and the configured `warn` severity.
  - Paragraph boundaries (requirements 7–8): a paragraph at exactly its ceiling reports nothing, one word over reports once with the exact message, line, and column, and custom thresholds from direct options and from fixture config are honored.
  - Position (requirement 7): an indented paragraph reports at its first non-blank column, not column 1.
  - Exclusions (requirements 9, 11): fenced code, a table row, and a heading over the ceiling report nothing; a code-span-only line ends the block it follows; empty and headings/fences-only text produce no findings.
  - Blockquotes (requirement 10): blockquoted prose reports as a paragraph at its first non-blank column.
  - Options (requirements 3–4): `validateOptions` accepts each option at its boundary (1) and rejects 0, negative, fractional, `NaN`, infinity, and string values for each with `<option> must be a positive integer`, and rejects an unknown key with `unknown option "<key>"`; an options object with both an unknown key and a bad value returns the unknown-key detail; a fixture config with an invalid option exits 2 naming `overlong-instruction`.
- `agent-lint/src/run-cli.test.ts`: the parity test's expected map gains the rule at `warn` (requirement 12).
- `agent-lint/src/config.test.ts` stays green unchanged, covering preserved behavior 1.

## Out of scope

- The list-item check and hierarchy; subplan 5 owns them.
- The sentence check, finding order, and no-suppression; subplan 6 owns them, and the `sentence-units.ts` module subplan 3 adds is not consumed here.
- Enabling the rule in the root configuration; subplan 7 owns it.
- Companion documentation; subplan 8 owns it.
- Any new dependency.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

Manual: after `npm --prefix agent-lint run build`, run `node agent-lint/dist/cli.js --config agent-lint/src/rules/overlong-instruction/fixtures/agent-lint.config.json` from the repository root. The fixture pins small thresholds and holds one over-ceiling paragraph, one paragraph exactly at its ceiling, and one indented over-ceiling paragraph; expect exactly two `Overlong paragraph` lines, the indented one at its first non-blank column and never the at-ceiling one. A line for the at-ceiling block, a missing indented finding, or a column of 1 for the indented block is the visible failure. Then point `--config` at a copy of that config with `paragraph_max_words` set to 0 and confirm exit 2 with `invalid option for rule "overlong-instruction": paragraph_max_words must be a positive integer`.
