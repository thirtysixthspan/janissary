# Fix demo script fences closing on shorter or info-tagged delimiters

**Complexity: 2/10** — ~6 added production lines, 1 file edited, 4 requirements (p=4.03)

## Goal

A demo script that shows a fenced-code example inside a longer outer fence, or that contains an info-tagged fence line inside a block, must parse as written: the outer block stays open until its real closing delimiter, its contents produce no passages, holds, links or overrides, and the passages after it are parsed normally.

## Requirements

1. A fence line made of the same marker character as the opening fence but with a shorter run does not close the block.
2. A fence line carrying info text after its marker run does not close the block, even when its run is at least as long as the opening run.
3. A fence line of the same marker character, with a run at least as long as the opening run and nothing after the run except trailing spaces or tabs, closes the block.
4. Fence contents before the closing delimiter, including a nested fence example, yield no passage, hold, link or `Voice:`/`Model:` override and no spurious problem, and passages after the closing delimiter are parsed as passages.

## Design decisions

- Record the opening fence's marker character and run length when the block opens, and close only when a later line has the same character, a run length greater than or equal to the opening length, and only spaces or tabs after the run. This links requirement 1 to the shorter-run case and requirement 2 to the info-text case.
- Keep using the existing fence marker pattern for both opening and closing lines, adding the run-length and trailing-text checks to the closing test only, so opening fences may still carry an info string and a longer closing run still closes. This links requirement 3 to the equal-or-longer closing boundary.
- Keep the change inside the pure line classification in `parseScript`, with no change to its returned shape, so later consumers of passages, holds and links see the corrected parse unchanged in form.

## Preserved behavior

1. A same-length bare fence line still closes its block, so fence contents start no passage and yield no hold, link or override; the representative existing test is 'starts no passage from quote marks inside a fence' in `scripts/demo-video/script.test.mjs`.
2. A tilde fence still stays open past backtick fence lines until a tilde delimiter; the representative existing test is 'keeps a tilde fence open until a tilde delimiter' in `scripts/demo-video/script.test.mjs`.
3. A fence that never closes is still reported as a problem at its opening line, with the rest of the file staying fenced; the representative existing test is 'reports an unclosed fence at its opening line' in `scripts/demo-video/script.test.mjs`.

## Assumptions

1. `product/plans/complete/demo-videos-from-prose-script-2-script-check.md:32` settles that everything inside a fence is direction and that "A fence closes only at a delimiter of the same marker character that opened it".
2. `scripts/demo-video/script.mjs:2` settles the marker shape as `/^ {0,3}(`{3,}|~{3,})/`, so a marker match already captures the full opening run whose length the closing test needs.

## Existing functionality

1. `scripts/demo-video/script.mjs:2` defines `FENCE_MARKER`, capturing a run of three or more backticks or tildes after up to three leading spaces; reuse it for the closing test.
2. `scripts/demo-video/script.mjs:229` holds the classification loop's `fenceCharacter` and `fenceLine` state beside the opening and closing branches; extend that state with the opening run length instead of adding a new classifier.
3. `scripts/demo-video/script.test.mjs:45` covers fences starting no passage, an unclosed fence and a tilde fence; add the shorter-run, info-tagged, longer-run and trailing-whitespace cases beside them.

## Implementation steps

1. In `scripts/demo-video/script.mjs`, record the opening run's length alongside its character, and tighten the closing condition to require the same character, a run at least as long as the opening run, and only spaces or tabs after the run. Build command: `npm --silent run check:diff -- --quiet`.
2. Add the tests named in the Tests section to `scripts/demo-video/script.test.mjs`. Build command: `npm --silent run check:diff -- --quiet`.
3. Update `product/specs/demo-videos.md` with the closing-fence rule in user-visible terms. Build command: `npm --silent run check:diff -- --quiet`.

## Tests

- `scripts/demo-video/script.test.mjs`: a four-backtick block containing a three-backtick example line, a passage marker, a hold and a link stays fenced until the four-backtick line, and the passage after it is the only passage, with no links, holds or problems (requirements 1 and 4).
- `scripts/demo-video/script.test.mjs`: a three-backtick block containing an info-tagged backtick line stays fenced until a bare three-backtick line, and the passage after it is parsed (requirements 2 and 4).
- `scripts/demo-video/script.test.mjs`: a three-backtick block closed by a four-backtick line ends there, and the following passage is parsed (requirement 3's longer-run side).
- `scripts/demo-video/script.test.mjs`: a three-backtick block closed by a marker run followed only by trailing spaces ends there, and the following passage is parsed (requirement 3's trailing-whitespace side).

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including the byte-order-mark, demo-name, Setup-heading, link-text, code-span and quote-marker entries.
- Opening-fence syntax beyond the existing marker pattern, inline code spans, and any change to how fence contents are scanned once classified.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `npm --silent run check:diff -- --quiet`.
2. In a scratch root under `temp/` holding `demos/example/script.md` whose outer four-backtick fence shows a three-backtick example containing a link to a missing file, followed by a bare closing fence and a spoken passage, run `$janissary/scripts/run.mjs demo-video check example` from the scratch root: expect exactly `example: ok` on stdout and exit 0, because the link inside the fence example is never collected. The change is incomplete if the run reports the fenced link, an unclosed fence, or no spoken passage.
