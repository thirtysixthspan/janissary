# Overlong instruction 2 — close segmented blocks at indented list markers

**Complexity: 3/10** — ~15 added lines in one markdown module, 5 requirements, 6 scenarios (p=4.47).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: none.

## Goal

Give `segmentBlocks` an opt-in mode that closes the open block before every list-item line, flush or indented, so a list item's word count covers its own prose only up to its first sub-bullet and the sub-bullet's continuation lines stay with the sub-bullet. Today an indented sub-bullet is folded into its parent because `isListItemLine` does not skip leading blanks (`agent-lint/src/markdown/line-normalization.ts:85`), which would make a parent item look overlong because of a child it does not own and would keep an indented ordered sub-bullet's digit in the parent's words. The mode also strips an opening marker line's marker and checkbox from the line with its leading blanks removed, so an indented ordered digit is not counted. It is off by default, so `duplicate-block-across-files` and every existing segmentation test keep today's behavior exactly.

## Requirements

1. `segmentBlocks` accepts an optional third argument, a `SegmentOptions` object defaulting to `{}`, whose `closeAtIndentedListItems` flag selects the mode (default off). `segmentBlocks(text)` and `segmentBlocks(text, minimumWords)` behave exactly as today, and `segmentBlocks(text, minimumWords, {})` matches them.
2. In the mode, the open block closes before any line that `isListItemLine` accepts once leading blanks are removed, flush or indented, including a marker behind blockquote markers (`  > - item` counts). The line then opens the next block. The test is `isListItemLine(rawLine.slice(firstNonBlankIndex(rawLine)))`; a flush line that `isListItemLine(rawLine)` already accepts closes in both modes.
3. In the mode, a list-marker line that opens a block is counted and collapsed as if its first non-blank character were at column 0: words and collapsed text come from the sliced line through `keyWords`/`contentStart`, so an indented ordered sub-bullet's number and an indented checkbox are neither counted as words nor kept in the collapsed text. `firstLine` and `firstNonBlankColumn` still come from the raw line and report the real 1-based positions.
4. In the mode, a parent item's words stop at its first sub-bullet; each sub-bullet is its own block with its own words, and an indented continuation line after a sub-bullet belongs to that sub-bullet, not the parent.
5. `agent-lint/src/markdown/segment-blocks.test.ts` pins the mode beside the unchanged default-mode cases, at minimum words 1: an indented unordered sub-bullet, an indented ordered sub-bullet, an indented checkbox sub-bullet, and a blockquote-prefixed indented marker each start a block; the ordered digit and the checkbox are absent from the child's words and collapsed text; a continuation line after the ordered child stays in that child; the parent keeps only its own prose; the default call on the same input still returns one block containing the digit; and `{}` as the options object matches the default call.

## Design decisions

- Add one optional options object as the third parameter, exported as `SegmentOptions` beside `SegmentedBlock` with `closeAtIndentedListItems?: boolean`, rather than a boolean positional argument: a named field documents the one behavior and leaves room for a second option without another signature change.
- Keep the closing test in the main loop: when the mode is on, compute the line's first non-blank index and test `isListItemLine(rawLine.slice(firstNonBlankIndex(rawLine)))`. When it holds, call the existing `closeBlock()` before the block opens. Flush markers already close in default mode, so the added condition only widens the set to indented ones.
- Count words for an opening list-marker line from the sliced line instead of the raw line in the mode: `keyWords` and `contentStart` already strip the marker and checkbox from a flush line, so slicing the leading blanks first makes an indented line behave exactly like a flush one. Apply this only to list-marker lines that open a block in the mode; continuation lines never carry a marker there, because they would have closed the block.
- Leave `SegmentedBlock` unchanged. Its four fields already carry what the rule needs, and a later subplan re-derives a block's sentence range from the file text.
- Default mode stays byte-for-byte identical: the options object defaults to `{}` and every branch that reads it is guarded by the flag.

## Preserved behavior

1. `segmentBlocks` keeps segmenting exactly as today in its default mode — closing at blank lines, headings, and table rows, starting a new block at every flush list-item line, continuing through indented marker-looking lines, and anchoring each block at its first line and first non-blank column. It must never merge blocks across a heading or change a block's words. Pinned by `agent-lint/src/markdown/segment-blocks.test.ts` "segments a multi-line paragraph as one block anchored at its first line and first non-blank column", "ends a block at a heading line, flush or indented by up to three spaces, and never joins it", and "continues a block through indented marker-looking lines and keeps an indented ordered digit".
2. `duplicate-block-across-files` keeps its clustering, messages, and whole-run placement unchanged, because it calls `segmentBlocks` without the options (Assumption 6). It must never start reporting per-file or change a cluster's representative. Pinned by `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts` "merges canonical, medium, short, and one-off variants into one warning listing every occurrence" for clustering and messages, and "per-file check reports nothing even for repeated block text" for the per-file boundary.

## Assumptions

1. `segmentBlocks` is called with a caller-supplied minimum and returns only blocks at or over it — `agent-lint/src/markdown/segment-blocks.ts:33` "`export function segmentBlocks(text: string, minimumWords: number = MINIMUM_WORDS): SegmentedBlock[]`".
2. `segmentBlocks` closes a block at a list-item line only when `isListItemLine` accepts the raw line, and that predicate does not skip leading blanks, so an indented sub-bullet continues the open block today — `agent-lint/src/markdown/segment-blocks.ts:58` "`if (isListItemLine(rawLine)) {`" with `agent-lint/src/markdown/line-normalization.ts:85` "`export function isListItemLine(line: string): boolean {`".
3. `isListItemLine` strips blockquote markers first, then recognizes `-`, `*`, or `+` followed by a space, or one to nine digits followed by `.` or `)` and a space — `agent-lint/src/markdown/line-normalization.ts:86` "`const start = stripBlockquoteMarkers(line);`" with `agent-lint/src/markdown/line-normalization.ts:69` "`function stripListMarker(line: string, start: number): number {`".
4. `contentStart` strips blockquote markers, one list marker, and one checkbox from the start of a line — `agent-lint/src/markdown/line-normalization.ts:98` "`export function contentStart(line: string): number {`".
5. `keyWords` slices from `contentStart` before normalizing and counting letter/digit runs — `agent-lint/src/markdown/line-normalization.ts:104` "`export function keyWords(line: string): string[] {`".
6. `duplicate-block-across-files` calls `segmentBlocks` with no third argument, so it cannot opt into the mode — `agent-lint/src/rules/duplicate-block-across-files/rule.ts:34` "`for (const block of segmentBlocks(file.text, minimumWords)) {`".

## Existing functionality

1. Block segmentation with fence masking and heading/table exclusion, to extend in place — `agent-lint/src/markdown/segment-blocks.ts:33` "`export function segmentBlocks`".
2. The block-closing helper inside the loop, reused by the new mode — `agent-lint/src/markdown/segment-blocks.ts:39` "`const closeBlock = (): void => {`".
3. The list-item predicate and marker-aware content slicing, reused rather than re-implemented — `agent-lint/src/markdown/line-normalization.ts:85` "`isListItemLine`" and `:98` "`contentStart`".
4. The word counter the block counts stay consistent with — `agent-lint/src/markdown/line-normalization.ts:104` "`keyWords`".
5. Leading-blank detection for the mode's sliced-line test and marker stripping, already imported by the module — `agent-lint/src/markdown/line-normalization.ts:11` "`export function firstNonBlankIndex(line: string): number {`".
6. The test helpers `tokens`, `phrase`, and `blocks30` for building counted text cheaply — `agent-lint/src/markdown/segment-blocks.test.ts:4` "`function tokens(count: number, prefix = 'token', start = 1): string[] {`".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Add the exported `SegmentOptions`, the third parameter with its `{}` default, the guarded closing test over the leading-blank-sliced line, and the guarded sliced-line counting in `agent-lint/src/markdown/segment-blocks.ts`. Build as above; every existing test in the file proves default mode is unchanged.
2. Add the opt-in cases to `agent-lint/src/markdown/segment-blocks.test.ts` at minimum words 1, since the 30-word `blocks30` floor would drop every short block the case builds. Build as above.

## Tests

- `agent-lint/src/markdown/segment-blocks.test.ts`, with the mode on through `segmentBlocks(text, 1, { closeAtIndentedListItems: true })`: `phrase(10)` followed by `  - <7 words>`, `  7. <7 words>`, `    <6 words>`, `  - [x] <7 words>`, and `  > - <7 words>` yields five blocks whose first lines are `[1, 2, 3, 5, 6]`. Block 1 holds only its 10 words; block 2 holds its 7 sub-bullet words; block 3 starts at line 3 with first non-blank column 3 and holds the ordered child's 7 words plus the 6 continuation words, with no `7` word; block 4 holds its 7 words with no `x` and collapsed text without `[x]`; block 5 holds its 7 blockquoted words. The same input through `segmentBlocks(text, 1)` yields one block containing the `7`, and `segmentBlocks(text, 1, {})` equals it. Covers requirements 1–5.
- Existing `agent-lint/src/rules/duplicate-block-across-files/rule.test.ts` stays green unchanged, covering preserved behavior 2.

## Out of scope

- Changing default segmentation, or adding blockquote handling beyond what `isListItemLine` already does on a line with its leading blanks removed.
- Adding a last-line field to `SegmentedBlock`.
- Any rule that consumes the mode; `overlong-instruction` is delivered later.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Read the default-mode cases in `agent-lint/src/markdown/segment-blocks.test.ts` and confirm they are untouched; a changed expectation there means default behavior moved. In the new opt-in case, a parent word count above its own prose count, a `7` in block 3's words, or an `x` in block 4's words is the visible failure.
