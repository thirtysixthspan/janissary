# Pin equal-run closing for demo script code spans

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements and 2 scenarios (p=2.76)

## Goal

Close the code-span coverage gap in `scripts/demo-video/script.test.mjs`: the parser closes a code span only at a backtick run of the same length as the opening run and treats an unclosed backtick literally, but every existing code-span case uses a closed single-backtick span, so closing at the first backtick run of any length passes the whole suite while wrongly ending a double-backtick span at an inner single backtick.

## Requirements

1. A double-backtick span containing a single backtick keeps that inner backtick literal in the passage text, and markup between the inner backtick and the closing double backtick is not scanned: a hold inside the span creates no clip split or standalone hold and a link inside the span is not collected, while text after the closing run resumes normal flattening.
2. An unclosed backtick stays literal in the passage text, and a link and a hold later on the same line are still collected: the link is reported with its line, the hold splits the passage so following text carries it as its preceding hold, and no problem is reported for the unclosed backtick.

## Design decisions

- Add both cases to the flattening cluster in `scripts/demo-video/script.test.mjs`, immediately after 'keeps markup inside a code span literal and uncollected', in the neighboring style through the `parse` helper, asserting the exact flattened text or clips plus links, holds and problems, so each wrong closing rule fails for an observable reason named in its title.
- Put a hold and a link after the inner single backtick in the double-backtick case, so closing at that inner run is caught three ways at once: the inner backtick would drop out of the text, the hold would split the passage, and the link would be collected.
- Put both a link and a hold after the unclosed backtick in the second case, so treating the rest of the line as code is caught by the missing link, the unsplit clips and the text that would lose the literal backtick.
- Change no production code: `codeSpanClose` already requires an equal-length run and both callers already fall back to literal backticks when no equal run closes the span. If a new case fails against that code, stop and update this plan before expanding scope rather than silently changing the parser.
- Record the equal-run and unclosed rules in the checking section of `product/specs/demo-videos.md` in user-visible terms, since that section promises how code spans flatten but does not state either boundary; the new tests then pin spec wording, not implementation details copied back into the assertions.

## Preserved behavior

1. A closed single-backtick span still keeps its contents literal and uncollected, with a hold and a link inside it producing neither a hold nor a link; the regression guarded against is loosening the closing search while adding the new cases. Representative existing test: 'keeps markup inside a code span literal and uncollected' in `scripts/demo-video/script.test.mjs`.
2. Emphasis inside a single-backtick span in otherwise flattened passage text still survives as literal text, so weakening span handling cannot be hidden behind the new literal-backtick expectations. Representative existing test: 'flattens emphasis code links and images in passage text' in `scripts/demo-video/script.test.mjs`.
3. A code span inside link text still flattens to its filename while its destination is still collected and checked. Representative existing test: 'flattens a code span filename inside link text' in `scripts/demo-video/script.test.mjs`.

## Assumptions

1. A closing run counts only when its length equals the opening run's length: `scripts/demo-video/script.mjs:26` "`if (end - index === runLength) return end;`".
2. With no equal-length closing run, the scanning caller appends the opening run itself and resumes scanning after it, so later markup on the line is still seen: `scripts/demo-video/script.mjs:167` "`buffer += text.slice(index, runEnd);`" followed by `scripts/demo-video/script.mjs:168` "`index = runEnd;`".
3. The new cases belong beside the existing closed-span case in the flattening cluster, reached through the shared `parse` helper: `scripts/demo-video/script.test.mjs:172` "`it('keeps markup inside a code span literal and uncollected', () => {`".

## Existing functionality

1. `scripts/demo-video/script.mjs:21` "`function codeSpanClose(text, contentStart, runLength)`" is the single equal-run search shared by the passage scanner, link-text flattening and link-text bracket search; reuse it unchanged and discriminate it through the public `parseScript` result.
2. `scripts/demo-video/script.mjs:163` "`} else if (char === '`') {`" is the scanner branch that slices closed-span content literally and falls back to literal backticks when unclosed; both new passage cases exercise this branch end to end.
3. `scripts/demo-video/script.test.mjs:4` "`function parse(...lines)`" joins lines and calls `parseScript`, which is how every flattening case is written; add the new cases in that form with no new helper.
4. `product/specs/demo-videos.md:3` "`### Checking a demo script`" is the section that states how spoken text flattens; add the equal-run and unclosed sentences there.

## Implementation steps

1. Add two cases to `scripts/demo-video/script.test.mjs` in the flattening cluster after 'keeps markup inside a code span literal and uncollected': a double-backtick span holding a single backtick, a hold and a link, expecting the literal inner backtick and shielded markup in one clip with no holds, links or problems; and an unclosed backtick followed by a link and a hold on one passage line, expecting the literal backtick in the first clip, the link collected, and the following clip carrying the hold. No production file changes. Build command: `npm --silent run check:diff -- --quiet`.
2. State the two rules in the checking section of `product/specs/demo-videos.md`: a code span closes only at a backtick run as long as its opening run, so a shorter run inside stays literal and markup it surrounds is not read as holds or links; a backtick with no such closing run stays literal text and later links and holds on the line are still read. Build command: `npm --silent run check:diff -- --quiet`.

## Tests

- `scripts/demo-video/script.test.mjs`: 'keeps a single backtick literal inside a double-backtick span' (requirement 1) rejects a wrong implementation that closes at the first backtick run of any length, because that closing would drop the inner backtick from the text, split the passage at the shielded hold and collect the shielded link, each asserted exactly.
- `scripts/demo-video/script.test.mjs`: 'keeps an unclosed backtick literal and still collects a following link and hold' (requirement 2) rejects a wrong implementation that treats an unclosed backtick as code to the end of the line, because that reading would swallow the link, leave one unsplit clip and lose the literal backtick, each asserted exactly.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The other entry in `product/backlog/pull-request.md`, including the quote-marker-with-no-following-space case, which stays recorded for its own run.
- Any change to `codeSpanClose`, `scanLine` or other production code in `scripts/demo-video/script.mjs`; the code already implements both rules and this fix pins them.
- New code-span cases for link-text flattening or bracket search beyond the preserved existing tests; those callers share the same `codeSpanClose` search discriminated through the passage scanner.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `npm --silent run check:diff -- --quiet`.
2. Manual check: in a scratch root under `temp/` holding `demos/example/script.md` with one passage whose double-backtick span contains a single backtick and a link to a missing file, run `$janissary/scripts/run.mjs demo-video check example` from the scratch root: expect exactly `example: ok` on stdout and exit 0, because the link stays inside the span. The change is incomplete if the run reports the shielded link as missing, or if either new case would still pass when the double-backtick span closes at its inner single backtick.
