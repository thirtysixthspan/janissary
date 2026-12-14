# Strip blockquote markers when joining sentence units

**Complexity: 2/10** — 1 changed production line in one file, 3 requirements, 4 scenarios (p=3.60).

## Goal

A block's sentence text is built by joining its lines. Only the opening line currently drops its content markers; every later line keeps its leading blockquote `>` markers, so `> First sentence.` followed by `> Second sentence.` joins as `First sentence. > Second sentence.` and the splitter refuses to break at the period because the follower is `>` rather than a capital, quote, or digit. The blockquote therefore inflates the word count of the joined unit and can invite a false overlong-sentence report. Slice every joined line the way `segmentBlocks` already slices its pieces, so the marker never enters the joined text and a sentence ending one quoted line still breaks before the next.

## Requirements

1. Every line joined into a block's sentence text is sliced at its first non-blank index plus `contentStart` of the remainder, not only the block's opening line, so blockquote, list, and checkbox markers at a line start never enter the joined text. (Backlog entry: "Use the same lead plus contentStart(rawLine.slice(lead)) slice for every line".)
2. Two sentences on separate blockquote lines produce two units, the second starting on its own line at the column after the marker. (Backlog entry: "two sentences on separate blockquote lines produce two units at the expected columns".)
3. A masked code span at a line start keeps its width: `contentStart` returns zero for a raw line starting with the backtick, so the slice point stays at the first non-blank index and later columns are not shifted left. (Backlog entry: "masked-span width is preserved because a masked code span at line start has a non-blank raw first character".)

## Design decisions

- Reuse `contentStart` on the line with leading blanks removed, mirroring `segmentBlocks`, rather than strip `>` markers by hand: one normalization owns blockquote, list-marker, and checkbox stripping, and the two readers cannot drift.
- Add `lead` to the result because `joinRange`'s piece starts at the first non-blank character, while `segmentBlocks` passes the whole line: the slice point is `lead + contentStart(rawLine.slice(lead))`.
- Keep the expression for every line, including the opening line, so the existing opening-line behavior is unchanged by construction and there is no branch to keep in sync.
- Accept the same cost `segmentBlocks` already accepts: a continuation line beginning with a checkbox-like token is trimmed as a checkbox, exactly as segmentation trims it.
- No new dependency, export, or module.

## Preserved behavior

1. A masked code span at a line start keeps its width, so a sentence after it reports its true column. Pinned by `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` "keeps the width of a masked code span at a line start".
2. A blockquoted heading or table row continues the range while a blockquoted list item stops it. Pinned by `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` "does not stop at a blockquoted heading or table row but stops at a blockquoted list item".
3. A block opening with a list marker and checkbox still reports its first sentence after both. Pinned by `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` "starts a block opening with a list marker and checkbox after them".
4. A sentence starting on an indented continuation line still reports that line's first non-blank column, because `contentStart` is zero for text that starts with a letter. Pinned by `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` "reports the first non-blank column for a sentence starting on a continuation line".

## Assumptions

1. `joinRange` slices the opening line at `lead + contentStart(...)` and every later line at `lead` alone — `agent-lint/src/rules/overlong-instruction/sentence-units.ts:145` "`const sliceAt = line === firstLine ? lead + contentStart(rawLine.slice(lead)) : lead;`".
2. `segmentBlocks` already applies `contentStart` to every line it collects into a piece — `agent-lint/src/markdown/segment-blocks.ts:80` "`open.pieces.push(countedLine.slice(contentStart(countedLine)));`".
3. `contentStart` strips blockquote markers, one list marker, and one checkbox from the start of a line — `agent-lint/src/markdown/line-normalization.ts:98` "`export function contentStart(line: string): number {`".
4. Blockquote stripping consumes every `>` run with its optional following blank, so a nested `>> ` line loses all of its markers — `agent-lint/src/markdown/line-normalization.ts:58` "`function stripBlockquoteMarkers(line: string): number {`".
5. The masked line keeps the raw line's length and line positions, so a slice index computed on the raw line is valid on the masked line.

## Existing functionality

1. Content-marker slicing, reused for every joined line — `agent-lint/src/markdown/line-normalization.ts:98` "`contentStart`".
2. First non-blank lookup, reused as the piece anchor and the raw-line offset — `agent-lint/src/markdown/line-normalization.ts:11` "`firstNonBlankIndex`".
3. The sentence splitter and unit assembly, unchanged, consume the joined text and per-piece records — `agent-lint/src/rules/overlong-instruction/sentence-units.ts:96` "`function toUnits(text: string, pieces: Piece[]): SentenceUnit[] {`".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. In `agent-lint/src/rules/overlong-instruction/sentence-units.ts`, replace the opening-line-only slice in `joinRange` with `lead + contentStart(rawLine.slice(lead))` for every line. Build as above.
2. Extend `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` with the blockquote continuation case, first confirming it fails against the old slice (one unit instead of two, no unit on line 2). Build as above.
3. Add the sentence-unit behavior to `product/specs/agent-lint.md` as an "Overlong instructions" subsection after "Generic instructions", stating that markers are not part of an instruction's text and that sentences on separate lines are counted separately.

## UI design

1. **Command line.** The surface is the existing agent-lint NDJSON stream: a sentence finding now reports the first character after a continuation line's blockquote marker instead of the marker itself, and a blockquoted block can produce two sentence findings where it produced one. No flag, message, or exit behavior changes.

## Tests

- `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`:
  - Blockquote continuation (requirements 1–2): `> First sentence.\n> Second sentence.` returns two units, the first at line 1 column 3 with `['first', 'sentence']`, the second at line 2 column 3 with `['second', 'sentence']`; a nested `>> ` variant reports column 4, proving every marker is stripped.
  - Masked span width (requirement 3): the existing "keeps the width of a masked code span at a line start" case stays green.
- The existing blockquoted heading/table continuation and blockquoted list-item cases stay green (Preserved behavior 2).

## Out of scope

- Changing `segmentBlocks`, `contentStart`, or the masking pass.
- Enabling the rule in the root configuration; the pending subplan owns it.
- The README rule section and the rest of the spec's overlong prose, which the pending companion-docs subplan owns.
- Any page under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Before the fix, run the new test alone and read the failure: `sentenceUnits('> First sentence.\n> Second sentence.', 1)` returns one unit holding all four words, with no unit on line 2. After the fix, the same test returns two units at line 1 column 3 and line 2 column 3. A second unit at column 1 means the marker was still joined; a single unit means the period before `>` was still not a break.
