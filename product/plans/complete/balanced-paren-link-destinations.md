# Collect bare link destinations with balanced parentheses whole

**Complexity: 3/10** — ~12 added production lines in 1 file, 5 requirements and 6 scenarios (p=4.41)

## Goal

A demo script that links to a file whose name contains balanced parentheses, such as an exported asset named with a parenthesised suffix, must pass the file check when that file exists. Today the parser ends such a destination at the first inner closing parenthesis and reports the truncated name missing, so a correct script fails for a file that is present.

## Requirements

1. A bare inline link destination containing balanced parentheses is collected whole, so `[x](data/a(1).md)` yields the destination `data/a(1).md` and the file checker sees the file that exists. (Recorded entry: "A bare link destination containing balanced parentheses is truncated, so an existing file is reported missing.")
2. Nested and repeated balanced pairs in a bare destination are collected whole, and parsing resumes after the outer closing parenthesis, so following text and links on the line are still flattened and collected correctly.
3. An escaped parenthesis in a bare destination does not change the depth or end the destination; the destination token is kept as written, as it is today.
4. An angle-bracket destination containing parentheses is unwrapped whole and is not ended by a parenthesis inside the brackets, preserving the existing angle-destination support while the closing-parenthesis search changes.
5. A bare destination whose opening parenthesis is never balanced has no closing parenthesis at depth zero on the line, so it collects no truncated link.

## Design decisions

- Track parenthesis depth in `parseLinkAt` in `scripts/demo-video/script.mjs`, mirroring the depth tracking `linkTextClose` already uses for link text: an unescaped `(` increments depth, an unescaped `)` decrements depth when depth is above zero and otherwise closes the link, and the existing skip over an escaped punctuation pair is kept so escaped parentheses never affect depth.
- Parentheses inside an angle-bracket destination do not affect the search: when the destination (after leading spaces or tabs) starts with `<` and a `>` follows on the line, the scan ignores parentheses until that `>`. This keeps the existing unwrapping in `parseDestination` working for names with spaces or parentheses instead of regressing a supported form while fixing the bare form.
- Make no change to `parseDestination` or to `scripts/demo-video/files.mjs`: the destination is still the first whitespace-delimited token (or the angle-unwrapped form) inside the outer parentheses, with any title ignored, and the checker already resolves a whole destination correctly once the parser returns it.
- Keep the fix in the pure parser: `parseLinkAt` stays a pure scan over one line, and a destination with no depth-zero closing parenthesis returns no link exactly as an unterminated link does today.

## Preserved behavior

1. Plain destinations are still collected with their line numbers from Setup, direction and passages, so a plain link is never dropped or given a neighbouring link's line; the representative existing test is 'collects links from Setup direction and passages with lines' in `scripts/demo-video/script.test.mjs`.
2. An angle destination is still unwrapped and a following title is still ignored, so `[a](<data/my file.md>)` and `[b](data/b.md "the title")` keep their current destinations; the representative existing test is 'unwraps an angle destination and ignores a title' in `scripts/demo-video/script.test.mjs`.
3. Links and images in passage text still flatten to their text while their destinations are collected, including image destinations; the representative existing test is 'flattens emphasis code links and images in passage text' in `scripts/demo-video/script.test.mjs`.

## Assumptions

1. The parser is pure and returns collected links for the separate file checker: `scripts/demo-video/script.mjs:212` `export function parseScript(text)` performs no filesystem access, and `scripts/demo-video/files.mjs:121` `export function checkFiles(demoDirectory, links)` owns the existence check.
2. The destination inside the outer parentheses is the first whitespace-delimited token, with an angle-bracketed form unwrapped and anything after it ignored: `scripts/demo-video/script.mjs:100` `function parseDestination(inside)`.
3. Escaped punctuation is skipped as a pair when scanning but the destination token retains its backslashes, with percent-decoding left to the checker: `scripts/demo-video/script.mjs:106` `const token = /^\S*/.exec(trimmed);` and `scripts/demo-video/files.mjs:11` `function decodeDestination(destination)`.

## Existing functionality

1. `scripts/demo-video/script.mjs:71` `function linkTextClose(text, bracketIndex)` already tracks bracket depth and skips escaped punctuation and code spans while finding the end of link text; the same depth idea applies to parentheses in `parseLinkAt`.
2. `scripts/demo-video/script.mjs:110` `function parseLinkAt(text, start)` finds the closing parenthesis at the first unescaped `)`; this is the single place the fix changes.
3. `scripts/demo-video/script.mjs:100` `function parseDestination(inside)` already unwraps an angle destination and takes the first token of a bare one, so no extraction change is needed.
4. `scripts/demo-video/files.mjs:121` `checkFiles` already reports a returned destination missing only when the resolved path does not exist, so returning the whole destination is sufficient for an existing parenthesised file to pass.

## Implementation steps

1. In `parseLinkAt` in `scripts/demo-video/script.mjs`, replace the first-unescaped-`)` search with a depth-tracking scan: keep the escaped-punctuation skip, increment depth on an unescaped `(` outside an angle destination, decrement on an unescaped `)` above depth zero, stop at an unescaped `)` at depth zero, and ignore parentheses between an initial `<` and its `>`; with no such closing parenthesis the function returns no link as today. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests named under Tests to `scripts/demo-video/script.test.mjs`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update the checking section of `product/specs/demo-videos.md` to state that a bare link destination may contain balanced parentheses and is checked whole. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The script file: an author may link to a seed file whose name contains balanced parentheses, written bare as in `[notes](data/notes(1).md)`, and `check` accepts it when the file is present in the demo directory.
2. Command output: the output shape is unchanged — a clean check still prints exactly `<name>: ok`, and a genuinely missing parenthesised file is still reported under its whole destination rather than a truncated prefix.

## Tests

- `scripts/demo-video/script.test.mjs`: a bare destination with one balanced pair collects `data/a(1).md` whole (requirement 1, reproducing the recorded truncation of `data/a(1`); a destination with nested and repeated pairs collects whole and the passage text and a following link after the outer close are still correct (requirement 2); a balanced bare destination followed by a quoted title collects the destination and ignores the title (requirements 1 and 2, preserving the title half of the existing angle-and-title case); an escaped parenthesis pair in a bare destination does not end it early and a following link is still collected (requirement 3); an angle destination containing a parenthesis is unwrapped whole (requirement 4); a bare destination with an unbalanced opening parenthesis collects no link (requirement 5).

## Out of scope

- Unescaping punctuation in the returned destination or changing the checker's percent-decoding; the token handling stays as it is.
- Titles in parentheses, reference-style links, and any other markdown link forms the parser does not already collect.
- Every other recorded pull-request backlog entry, including fence, byte-order-mark and test-coverage entries in the same parser.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet` during development) after each implementation step and after the tests.
2. From the project root, run a one-line Node check importing `parseScript` from `./scripts/demo-video/script.mjs` and parsing `[x](data/a(1).md)`: expect exactly one link with destination `data/a(1).md` on line 1 and no problems. Before the fix the same check returns the truncated destination `data/a(1`. The change is incomplete if a parenthesised destination is returned truncated, if following text or links after it are lost, or if the clean-check output shape changes.
