# Resolve backslash escapes in demo script link destinations

**Complexity: 2/10** — ~10 added production lines, 1 file edited, 4 requirements, 4 scenarios (p=4.14)

## Goal

A link destination spelled with valid markdown backslash escapes, such as `[x](data/a\(1\).md)`, is checked against the file it names, `data/a(1).md`, instead of a filename containing literal backslashes. An author who uses the escaped spelling for a parenthesized filename currently gets a false missing-file failure from `check` even though the file is present.

## Requirements

1. A bare link destination containing `\(` or `\)` is collected with the backslash removed and the parenthesis kept literally, so `[x](data/a\(1\).md)` yields the destination `data/a(1).md` and a following link on the same line is still collected (backlog entry: "A link destination with escaped parentheses is checked against a filename containing literal backslashes, so the existing file is reported missing.").
2. An angle-bracketed destination containing escaped punctuation is likewise collected with each backslash escape resolved.
3. A backslash before a non-punctuation character stays in the destination, and an escaped backslash yields one literal backslash, resolved left to right in a single pass.
4. Through the `check` entry point, a script linking `data/a\(1\).md` passes when `data/a(1).md` exists in the demo directory.

## Design decisions

- Resolve backslash escapes where the destination is parsed, in `parseDestination` in `scripts/demo-video/script.mjs`, reusing the existing punctuation set that `flattenInline`, `linkTextClose`, `parseLinkAt` and `scanLine` already use to treat a backslash before punctuation as a literal punctuation character. This links requirement 1 to the existing spoken-text handling: the destination gets the same escape resolution the link text already gets.
- Apply the resolution to both the angle-bracketed and bare forms returned by `parseDestination`, in one left-to-right pass, so an escaped backslash cannot be re-read as escaping the character after it. This links requirements 2 and 3 to the single-pass rule.
- Leave `parseLinkAt`'s end-finding scan and `decodeDestination` in `scripts/demo-video/files.mjs` unchanged: the scan already skips escaped punctuation when finding the closing parenthesis, and percent-decoding stays the file checker's job, so a percent-encoded backslash still reaches the filename literally. This links requirement 4 to the existing layering between the pure parser and the filesystem checker.

## Preserved behavior

1. A bare destination with balanced unescaped parentheses is still collected whole; the representative existing test is 'collects a bare destination containing balanced parentheses whole' in `scripts/demo-video/script.test.mjs`.
2. An angle-bracketed destination containing parentheses is still unwrapped whole; the representative existing test is 'unwraps an angle destination containing parentheses whole' in `scripts/demo-video/script.test.mjs`.
3. A bare destination with unbalanced parentheses still collects no link; the representative existing test is 'collects no link for a bare destination with unbalanced parentheses' in `scripts/demo-video/script.test.mjs`.
4. A percent-encoded destination still resolves to its file and a malformed percent destination still matches literally; the representative existing tests are 'percent-decodes a well-formed destination' and 'keeps a malformed percent destination literally' in `scripts/demo-video/files.test.mjs`.
5. Web, protocol-relative and anchor destinations are still excluded by the parser; the representative existing test is 'excludes web protocol-relative and anchor destinations' in `scripts/demo-video/script.test.mjs`.

## Assumptions

1. `scripts/demo-video/script.mjs:9` settles the punctuation set as `const PUNCTUATION = new Set('!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~')`, covering both parentheses and the backslash itself.
2. `scripts/demo-video/script.mjs:121` settles that `parseLinkAt` already skips a backslash followed by punctuation while finding the destination end, in `if (char === '\\' && PUNCTUATION.has(text[closeParen + 1] ?? ''))`.
3. `scripts/demo-video/files.mjs:11` settles that `decodeDestination` only percent-decodes, in `return decodeURIComponent(destination)`, so no second unescaping belongs there.

## Existing functionality

1. `scripts/demo-video/script.mjs:40` in `flattenInline` resolves a backslash before punctuation to the literal punctuation character; reuse the same rule for the destination instead of inventing a second one.
2. `scripts/demo-video/script.mjs:100` `parseDestination` returns the angle contents or the first whitespace-delimited token raw; it is the single place both destination forms pass through before becoming a collected link.
3. `scripts/demo-video/script.test.mjs:476` 'does not let an escaped parenthesis end a bare destination' pins the raw escaped destination as collected; update its expectation to the resolved destination and add the angle and single-pass cases beside it.
4. `scripts/demo-video.test.mjs:75` runs `check` through the runner against a fixture tree; add the escaped-parenthesis case there so the fix is verified through the entry point against an existing file.

## Implementation steps

1. In `scripts/demo-video/script.mjs`, add a small helper that resolves a backslash followed by punctuation to that punctuation in one left-to-right pass, and apply it in `parseDestination` to both the angle-bracketed contents and the bare token. Build command: `npm --silent run check:diff -- --quiet`.
2. Update the escaped-parenthesis expectation in `scripts/demo-video/script.test.mjs` and add the angle-bracketed and escaped-backslash cases named in the Tests section. Build command: `npm --silent run check:diff -- --quiet`.
3. Add the entry-point case to `scripts/demo-video.test.mjs` named in the Tests section. Build command: `npm --silent run check:diff -- --quiet`.
4. Update `product/specs/demo-videos.md` so the balanced-parentheses sentence also covers the escaped spelling. Build command: `npm --silent run check:diff -- --quiet`.

## Tests

- `scripts/demo-video/script.test.mjs`: `[x](data/a\(1\).md) [y](data/b.md)` collects `data/a(1).md` and `data/b.md` (requirement 1, updating the existing raw-destination expectation).
- `scripts/demo-video/script.test.mjs`: an angle destination with escaped parentheses, such as `[x](<data/a\(1\).md>)`, collects `data/a(1).md` (requirement 2).
- `scripts/demo-video/script.test.mjs`: destinations combining an escaped backslash with escaped parentheses and a backslash before a letter keep the single-pass result, so `data/a\\b\(1\).md` collects a destination whose filename holds one literal backslash, `data/a\b.md` keeps its backslash, and an escaped backslash before a balanced parenthesis is not re-read as escaping that parenthesis (requirement 3).
- `scripts/demo-video.test.mjs`: through the runner, a clean script whose Setup links `data/a\(1\).md` with that file present prints exactly `example: ok` and exits 0 (requirement 4).

## Out of scope

- The other entry in `product/backlog/pull-request.md` (the second-fence case), which stays recorded untouched.
- Escaped whitespace or other characters outside the punctuation set in a destination, entity references, and titles.
- Any change to percent-decoding, fragment stripping, or the missing-or-outside problem wording in `scripts/demo-video/files.mjs`.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `npm --silent run check:diff -- --quiet`.
2. Mutation check: with the destination unescaping removed, the updated parser expectation and the entry-point case fail with the destination reported as a filename containing literal backslashes; restore the helper and confirm both pass.
3. In a scratch root under `temp/` holding `demos/example/script.md` with a spoken passage and a Setup link `[notes](data/a\(1\).md)` plus an existing `demos/example/data/a(1).md`, run `$janissary/scripts/run.mjs demo-video check example` from the scratch root: expect exactly `example: ok` on stdout and exit 0. The change is incomplete if the run reports `data/a\(1\).md` as missing or outside the demo directory.
