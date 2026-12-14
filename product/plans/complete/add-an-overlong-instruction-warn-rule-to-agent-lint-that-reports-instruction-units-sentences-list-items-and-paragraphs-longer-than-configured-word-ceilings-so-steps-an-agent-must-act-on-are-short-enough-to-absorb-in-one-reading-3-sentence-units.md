# Overlong instruction 3 — add sentence units with protected spans and exact positions

**Complexity: 5/10** — ~150 added lines in one new module with 10 requirements and ~28 scenarios (p=5.63).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: none.

## Goal

Add the pure sentence walk the `overlong-instruction` rule's sentence check will consume: given a file's text and a block's first line, return each sentence with its source line, first-character column, and masked word count. Code is masked first by `maskCode`, then link destinations, bare URLs, and decimal or version strings are blanked length-preservingly so a period inside any of them neither splits a sentence nor adds words. The block's line range is re-derived from the same exported line predicates `segmentBlocks` uses, so no field is added to `SegmentedBlock`.

## Requirements

1. The module lives at `agent-lint/src/rules/overlong-instruction/sentence-units.ts` with its colocated test. It exports `SentenceUnit` with `line`, `column`, and `words`, and one function `sentenceUnits(text, firstLine)` taking the file's raw text and a block's 1-based first line and returning `SentenceUnit[]`.
2. Input text is masked with `maskCode` first, so fenced blocks and inline code spans contribute neither words nor sentence breaks and every offset stays aligned with the original (source Requirement 12; Preserved behavior 1).
3. On top of that masked text, link destinations, bare URLs, and decimal or version strings are blanked to spaces of equal length, never blanking a newline, so length, line, and column stay exact (source Requirement 14). A link destination is found by rescanning from each `[` that `linkDestinations` reports to its matching `]`: an inline link blanks from its `(` to the matching `)` on the same line, counting nested parentheses as the destination parser does, and to line end when the closing parenthesis is on a later line; a reference definition blanks from its `:` to line end, title included. A bare URL is a scheme of letters, digits, `+`, `-`, or `.` starting with a letter, followed by `://` and a run of non-whitespace, with trailing `.`, `!`, or `?` left unmasked so it still ends a sentence. A decimal or version string is one or more dot-separated digit groups with digits on both sides of every dot (`1.5`, `3.11.2`), never a lone `1.` ordinal, so a sentence ending after a number still breaks.
4. The block's line range starts at its first line and ends before the first later line that is a blank line in the masked text, a heading line or table row on the raw line, or a list-item line including an indented one, where the list-item test is `isListItemLine` applied to the raw line with its leading blanks removed (source Requirement 13). These are the predicates `segmentBlocks` uses, so a blockquoted heading or table row does not end the range while a blockquoted list item does.
5. The range's masked lines are joined with single spaces, and each joined piece records its source line number, its 1-based first-character column, and its start offset in the joined text, so a sentence spanning wrapped lines still reports where it starts. The block's opening line is sliced at the 0-based index of the first-character column Requirement 9 defines; every later line is sliced at its first non-blank index, never at a generic whitespace trim, because a masked code span at line start is spaces that must keep their width. A line whose slice is empty contributes no piece.
6. A sentence break is terminal punctuation (`.`, `!`, or `?`) followed by whitespace and then a capital letter, a quote, or a digit. A period glued to the next token never breaks, so `editor-tab.md`, `3.11.2`, and paths stay whole. The abbreviations `e.g.`, `i.e.`, `etc.`, and `vs.` never break, and decimals never break (source Requirement 15).
7. The final unit counts even without terminal punctuation (source Requirement 16).
8. Each unit's words are `keyWords` of the masked sentence text, so a masked span contributes no words (source Requirement 18's sentence half).
9. Each unit's column is the 1-based index of its first character in its source line: the unit's 0-based offset within its joined piece plus that piece's recorded 1-based first-character column. On the block's opening line the piece starts after the leading blanks, list marker, and checkbox, at `contentStart` of the line with leading blanks removed, offset by the leading blank count; on a continuation line it starts at the first non-blank index (source Requirement 17's position half). A unit starting at the first non-blank character of a continuation line therefore reports that column, and one starting mid-line reports its own.
10. Empty or whitespace-only units are not returned, and an empty range, or one whose pieces are all whitespace, returns no units. Units are returned in text order, by source line and column, because the splitter scans the joined text once from left to right.

## Design decisions

- Keep the module in the rule's own directory as `sentence-units.ts`, following the `duplicate-block-across-files` / `clustering.ts` precedent, rather than in `markdown/`: it is the rule's segmentation policy, not a generic markdown primitive.
- Mask the whole text before slicing the range, then join. `maskCode` tracks fenced-block state across the file, so masking a slice that starts inside a fence would treat the slice's first line as prose; masking once keeps every line's masking identical to what `segmentBlocks` saw.
- Locate link destinations through `linkDestinations(maskedText)` rather than extend `LinkDestination` with an offset: `agent-lint/src/markdown/link-destinations.ts` is already at 198 non-blank lines against the 200-line cap (`agent-lint/eslint.config.mjs:9`), so an added offset field would breach it. The masking helper rescans from each reported `[` to its matching `]`, then blanks from the following `(` or `:` to the matching `)` or line end, counting nested parentheses in the destination so a destination such as `foo(bar)` is blanked whole.
- Treat the final unit as a sentence by construction: slice the text at every break and always emit the remainder when it has words, instead of special-casing a trailing period.
- Compute columns from each piece's recorded source line and first-character column rather than with `positionAt`: the joined text's offsets no longer match the masked full text's offsets, so an offset in the join cannot be converted back to a source column. `positionAt` stays unused in this module.
- Read the token ending at a period for the abbreviation check, so `e.g.` is one token, and match case-insensitively.
- A decimal mask and the glued-token guard overlap deliberately: masking keeps a version string out of word counts, while the guard still protects any decimal the mask misses. The mask requires digits on both sides of every dot, so it never swallows the period after a lone number and loses the sentence break there.
- No new dependency; only Node built-ins and existing modules (source Requirement 4).

## Preserved behavior

1. `maskCode` keeps blanking fenced blocks and inline code spans while preserving length, offsets, and newlines, because the sentence walk reads positions from its output. It must never stop masking either form. Pinned by `agent-lint/src/markdown/mask-code.test.ts` "preserves length and line positions and turns a tab inside code into one space".

## Assumptions

1. `maskCode` blanks fenced blocks first and inline code spans second, preserving positions — `agent-lint/src/markdown/mask-code.ts:161` "`export function maskCode(text: string): string {`".
2. `linkDestinations` returns each parsed link's opening-bracket line and column plus its destination text from already-masked text — `agent-lint/src/markdown/link-destinations.ts:200` "`export function linkDestinations(maskedText: string): LinkDestination[] {`".
3. `isListItemLine` does not skip leading blanks, so it must be given the line with them removed to recognize an indented marker — `agent-lint/src/markdown/line-normalization.ts:85` "`export function isListItemLine(line: string): boolean {`".
4. `contentStart` strips blockquote markers, one list marker, and one checkbox from the start of a line — `agent-lint/src/markdown/line-normalization.ts:98` "`export function contentStart(line: string): number {`".
5. `keyWords` counts letter/digit runs after marker stripping, NFKC normalization, and lowercasing — `agent-lint/src/markdown/line-normalization.ts:104` "`export function keyWords(line: string): string[] {`".
6. `positionAt` converts an offset in text with its original newlines to line and column, as `linkDestinations` uses it to report an opening bracket's position — `agent-lint/src/markdown/position.ts:1` "`export function positionAt(text: string, index: number): { line: number; column: number } {`".
7. A segmented block carries its first line and no last line, which is why the range is re-derived — `agent-lint/src/markdown/segment-blocks.ts:13` "`export interface SegmentedBlock {`".
8. `firstNonBlankIndex` returns the 0-based index of a line's first non-blank character, the anchor for a continuation line's column and for slicing the masked line without disturbing masked spans at its start — `agent-lint/src/markdown/line-normalization.ts:11` "`export function firstNonBlankIndex(line: string): number {`".

## Existing functionality

1. Length-preserving code masking, reused as the walk's input — `agent-lint/src/markdown/mask-code.ts:161` "`maskCode`".
2. Link destination parsing, reused for the positions of destinations to blank — `agent-lint/src/markdown/link-destinations.ts:200` "`linkDestinations`".
3. The line predicates that define blank, heading, table, and list lines, reused for the range test — `agent-lint/src/markdown/line-normalization.ts:19` "`isBlankLine`", `:23` "`isHeadingLine`", `:42` "`isTableRow`", and `:85` "`isListItemLine`".
4. Marker-aware slicing, first non-blank lookup, and word counting, reused for positions and counts — `agent-lint/src/markdown/line-normalization.ts:11` "`firstNonBlankIndex`", `:98` "`contentStart`", and `:104` "`keyWords`".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Create `agent-lint/src/rules/overlong-instruction/sentence-units.ts` exporting `SentenceUnit` and `sentenceUnits` and nothing else: the range derivation, the join with per-piece records, the deterministic splitter, and the unit assembly, importing the masking pass from `protected-spans.ts`. Build as above.
2. Create `agent-lint/src/rules/overlong-instruction/protected-spans.ts` exporting only `maskProtectedSpans`: code masking plus length-preserving blanking of link destinations, bare URLs, and decimal or version strings. It is a separate module because the masking pass pushes `sentence-units.ts` past the package's 200 non-blank-line limit, and the source plan's design decisions require extraction over compaction. Build as above.
3. Add `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`. Build as above.

## Tests

- `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`:
  - Masking spans (requirements 2–3): periods inside code spans, inline link destinations, reference-definition destinations and titles, bare URLs, filenames such as `editor-tab.md`, and version strings such as `3.11.2` do not split; a destination with nested parentheses is blanked whole; a URL that ends a sentence still breaks at its trailing period; a sentence after such a span reports its true line and column.
  - Breaks and non-breaks (requirements 6–7): `e.g.`, `i.e.`, `etc.`, and `vs.` before a capital do not split; decimals do not split; the ordinal-looking `1. Next` still splits; punctuation before a lowercase word does not break while before a quote or a digit it does; a glued token never breaks; the final unit without punctuation is returned.
  - Range (requirement 4): a block followed by a blank line, a heading, a table row, a flush list item, an indented list item, or a code-span-only line stops before each; a blockquoted heading or table row does not stop it while a blockquoted list item does; a multi-line block's range starts at its first line.
  - Joining (requirement 5): a sentence spanning wrapped lines reports the line and column where it starts; a masked code span at a line start keeps its width, so a later sentence's column is not shifted left.
  - Positions (requirement 9): a block opening with a list marker and checkbox starts after them; a sentence starting on a continuation line reports that line's first non-blank column; a mid-line sentence on the opening line and one on an indented continuation line each report their own column.
  - Counting (requirement 8): a masked span inside a sentence contributes no words.
  - Empty (requirement 10): empty text, a heading-only range, and a whitespace-only range return no units.

## Out of scope

- Reporting findings, thresholds, messages, ordering, and no-suppression; the next subplans own those.
- Changing `maskCode` or `linkDestinations`.
- Semantic segmentation, `Intl.Segmenter`, or a segmenter dependency; the source plan declines both.
- Abbreviations beyond the allowlist, such as name initials.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Read the masking cases: a unit split at `editor-tab.md`, a column off by the marker length on the opening line, or a column shifted left by a masked code span at a line start is the visible failure. A quick scratch check through the test file with `npm --prefix agent-lint test -- sentence-units` should list every case by name.
