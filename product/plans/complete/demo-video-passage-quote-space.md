# Pin quote markers with no following space in demo script passages

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements and 2 scenarios (p=2.76)

## Goal

Close the recorded pull-request backlog entry stating that no passage case writes a quote marker with no following space, so the optional space after the marker is never discriminated. The parser already treats the space after the quote marker as optional, but every existing passage line writes that space, so a wrong implementation that requires the space would pass every case while reading `>spoken` as ordinary direction instead of spoken text. This fix adds discriminating passage cases for a quote marker directly against its words and records the resulting behaviour in the demo-videos spec.

## Requirements

1. A passage line whose quote marker has no following space is a spoken passage containing its words: `>spoken` yields one passage numbered 1 at line 1 whose single clip text is `spoken` with preceding hold 0 and trailing hold 0, and no problems are reported. (Backlog entry: "No passage case writes a quote marker with no following space, so the optional space after the marker is never discriminated.")
2. The no-following-space form keeps the existing leading-space boundary: after up to three leading spaces the quote marker with no following space still begins a passage, while four leading spaces do not, so `   >spoken` is spoken text and a four-space line directly under it is reported as an unmarked line under a passage.

## Design decisions

- Add the new cases to the passages cluster in `scripts/demo-video/script.test.mjs` beside 'accepts up to three leading spaces before the quote mark', through the existing `parse` helper and in the neighbouring style, because that cluster already pins the leading-space side of the same marker and the new cases pin its other, following-space side.
- Assert the full passage result for the plain no-space case (number, line, clip text, line and holds) and the passage plus problem lines for the leading-space case, so requiring the following space, or loosening the leading-space boundary while adding the no-space form, each fail for an observable reason named in a test title.
- Make no production change unless a new case reveals the parser already behaves wrongly; if it does, update this plan first before expanding scope.
- Update `product/specs/demo-videos.md` with the spoken-text behaviour the new cases pin, because the fix makes that behaviour explicit even though the parser code does not change.

## Preserved behavior

1. A quote line with a following space still begins a passage and consecutive quote lines still join into one passage, guarded by the existing 'numbers passages in script order and ignores direction prose' test; the regression it must never allow is the ordinary `> spoken` form breaking while the no-space form is pinned.
2. Up to three leading spaces before the quote mark still begin a passage and four leading spaces still do not, guarded by the existing 'accepts up to three leading spaces before the quote mark' test; the regression it must never allow is the leading-space boundary moving in either direction while the following-space boundary is pinned.
3. An unmarked line directly under a passage is still reported at its line, guarded by the existing 'flags an unmarked line under a passage and still parses it' test; the regression it must never allow is a direction line after a no-space passage losing its problem or its holds and links.

## Assumptions

1. The space after the quote marker is already optional in the marker the parser strips: `scripts/demo-video/script.mjs:3` "const PASSAGE_MARKER = /^ {0,3}> ?/;".
2. A line is read as a passage line from the quote mark alone, before the optional space is stripped: `scripts/demo-video/script.mjs:4` "const PASSAGE_LINE = /^ {0,3}>/;".
3. Passage content is whatever follows the stripped marker, so a no-space line keeps its words whole: `scripts/demo-video/script.mjs:255` "const content = raw.slice(PASSAGE_MARKER.exec(raw)[0].length);".

## Existing functionality

1. `scripts/demo-video/script.mjs:254` classifies a line matching `PASSAGE_LINE` as a passage and slices its content after `PASSAGE_MARKER`, which is the path both new cases discriminate; reuse it unchanged through the public `parseScript` result.
2. `scripts/demo-video/script.test.mjs:4` "`function parse(...lines)`" joins lines and calls `parseScript`, which is how every passage case is written; add the new cases in that form with no new helper.
3. `scripts/demo-video/script.test.mjs:40` 'accepts up to three leading spaces before the quote mark' pins the leading-space boundary at three versus four with a following space on both lines; the new leading-space case extends it to the no-space form rather than replacing it.

## Implementation steps

1. Add passage cases to `scripts/demo-video/script.test.mjs` immediately after 'accepts up to three leading spaces before the quote mark': one writing `>spoken` with no following space and asserting the exact single passage and no problems, and one writing `   >spoken` followed by a four-space quote line and asserting the passage text plus the unmarked-line problem at the second line. No production file changes. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add one paragraph to `product/specs/demo-videos.md` in the checking section stating that a quote line is spoken whether or not a space follows the quote mark, after up to three leading spaces, so a quote mark directly against its words still begins spoken text. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/script.test.mjs`: 'accepts a quote marker with no following space' (requirement 1, *Covers boundaries* and *Rejects a wrong implementation*) — requiring the following space would read the line as direction, yield no passage and fail the exact passage assertion.
- `scripts/demo-video/script.test.mjs`: 'accepts no following space after up to three leading spaces' (requirement 2, *Covers boundaries* on both sides of the leading-space limit) — the three-space line is spoken and the four-space line is the reported unmarked line, so either boundary moving fails.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any production change to the parser in `scripts/demo-video/script.mjs`; the code already implements the optional space and this fix pins it. If a new case first proves the current behaviour wrong, this plan is updated before that work starts.
- Quote lines that are empty or hold-only, and quote lines with more than one following space, beyond the existing cases that already cover joined and flattened passage text.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Manual check: temporarily mutate the passage marker in a scratch copy so the space after the quote mark is required, rerun the diff check and confirm the new no-space cases fail while the pre-existing passage cases still pass; restore the file and confirm the check is green again. The change is incomplete if either new case passes under that mutation or if a `>spoken` line yields no passage or a passage whose text is not `spoken`.
