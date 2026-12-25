# Strip a leading UTF-8 byte-order mark in the demo script parser

**Complexity: 2/10** — 1 added production line in 1 edited file, 3 requirements and 6 test scenarios, no new units (p=3.72)

## Goal

A demo script saved with a UTF-8 byte-order mark should parse exactly as the same script saved without one, so its first line's construct — a passage, a Setup heading, a fence opening or a label — is recognized instead of being silently lost or misread.

## Requirements

1. A script whose text begins with one U+FEFF parses its first line as if the mark were absent: a BOM before a `>` passage line yields that passage, a BOM before a `## Setup` heading opens the Setup span so a following `Voice:` line is read as an override rather than flagged outside Setup, and a BOM before a fence opening opens the fence.
2. Only the single leading mark is stripped: a second consecutive U+FEFF, and a U+FEFF at the start of any later line, are content and keep their current effect.
3. A BOM at the start of a CRLF script parses as the LF equivalent: the leading mark is stripped and the existing trailing carriage-return stripping still applies to every line.

## Design decisions

- Strip the mark where the script text is normalized, inside the pure parser, not in the entry point's file reading: the parser already owns line-ending normalization, and every present and future caller of the parser then handles BOM files the same way without each repeating the strip.
- Strip exactly one leading U+FEFF before splitting into lines, so line numbers are unchanged and a second mark or a later line's mark is untouched.
- No change to the entry point, the file checker or any classifier pattern: once the mark is gone before classification, the existing anchored patterns recognize the first line as they recognize every other line.

## Preserved behavior

1. Scripts without a leading mark parse unchanged, including passage numbering and direction handling, pinned by the existing test 'numbers passages in script order and ignores direction prose' in `scripts/demo-video/script.test.mjs`.
2. `Voice:` and `Model:` overrides are still read only inside Setup, pinned by the existing test 'reads voice and model together from the Setup span' in `scripts/demo-video/script.test.mjs`.
3. Fenced-block contents are still never read as passages, holds, links or overrides, pinned by the existing test 'starts no passage from quote marks inside a fence' in `scripts/demo-video/script.test.mjs`.
4. A clean script checked through the runner still prints exactly `<name>: ok` and exits zero, pinned by the existing test 'prints exactly the ok line for a clean script' in `scripts/demo-video.test.mjs`.

## Assumptions

1. The parser's line normalization is the strip point for trailing carriage returns, so a leading mark belongs beside it: `scripts/demo-video/script.mjs:225` `line.endsWith('\r') ? line.slice(0, -1) : line`.
2. Every line classifier is anchored at the start of the line, so a mark left on the first line defeats passage, heading, fence and label recognition alike: `scripts/demo-video/script.mjs:3` `const PASSAGE_MARKER = /^ {0,3}> ?/;`, `scripts/demo-video/script.mjs:5` `const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;`.
3. The entry point reads the script as UTF-8 text retaining a leading mark and passes that text straight to the parser, so fixing the parser fixes `check` end to end: `scripts/demo-video.mjs:20` `readFileSync(descriptor, 'utf8')`, `scripts/demo-video.mjs:45` `parseScript(script.text)`.

## Existing functionality

1. `parseScript` in `scripts/demo-video/script.mjs:223` is the pure parser every later subplan consumes; its opening normalization at `scripts/demo-video/script.mjs:224` `const source = typeof text === 'string' ? text : '';` is where the single leading mark is removed before the split at line 225.
2. The CRLF handling at `scripts/demo-video/script.mjs:225` is reused unchanged on the stripped text, covering requirement 3 with no new line logic.

## Implementation steps

1. In `parseScript` in `scripts/demo-video/script.mjs`, remove one leading U+FEFF from the source text before splitting it into lines and stripping trailing carriage returns, leaving the rest of the parser untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the regression cases named in Tests to `scripts/demo-video/script.test.mjs` and the end-to-end case to `scripts/demo-video.test.mjs`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update the checking section of `product/specs/demo-videos.md` to state that a script beginning with a UTF-8 byte-order mark is checked as the same script without the mark. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The script file: an author whose editor writes a byte-order mark gets the same `check` result as the identical script saved without one — a clean BOM script prints exactly `<name>: ok` and exits zero, and a BOM before `## Setup` no longer produces a false outside-Setup problem. No command, flag or output shape changes.

## Tests

- `scripts/demo-video/script.test.mjs`: a BOM before a first-line passage yields that passage at line 1 with no problems (requirement 1; fails on the current parser, which returns no passages and no problems); a BOM before a first-line `## Setup` heading reads the following `Voice:` as the override with no problems (requirement 1; fails currently with a false outside-Setup problem); a BOM before a first-line fence opening keeps the fenced passage unspoken and the passage after the fence spoken (requirement 1); a BOM plus CRLF passage lines parse like the LF form (requirement 3); a doubled leading BOM still defeats the passage anchor, pinning the single-strip rule (requirement 2).
- `scripts/demo-video.test.mjs`: a clean script file whose bytes begin with a UTF-8 byte-order mark prints exactly `example: ok` through the runner and exits zero (requirement 1, end to end through the UTF-8 read).

## Out of scope

- Stripping a byte-order mark that appears anywhere other than the very start of the script text, or stripping more than one leading mark.
- Byte-order marks in other encodings, and any change to how files are read, decoded or classified beyond the parser's opening normalization.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Manual check: build a scratch `demos/example/script.md` whose first line is a passage and whose bytes begin with a UTF-8 byte-order mark, plus no other content, and run `$janissary/scripts/run.mjs demo-video check example` from the scratch root: expect exactly `example: ok` and exit 0, where the unfixed parser reports a missing spoken passage. The change is incomplete if a BOM script's first-line passage, Setup heading or fence is still not recognized.
