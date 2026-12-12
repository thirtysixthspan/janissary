# fix(agent-lint): keep a trailing lone backslash in a link destination when checking it

**Complexity: 2/10** — 1 added production line, 1 edited file, 5 requirements, 2 scenarios (p=3.70); the handoff waived any complexity-7 stop, and the computed rating is below it in any case.

## Goal

A destination ending in a lone backslash, such as a reference definition at end of file naming `existing.md\`, is currently checked against `existing.md` with the backslash silently dropped, so the rule can pass a broken link or report a good one with no hint that the checked spelling differed from the written one. The destination must be checked as written: a backslash is an escape only when a following punctuation character exists.

## Requirements

1. A lone trailing backslash in a destination is retained in the checked path, so a reference definition at end of file, with no trailing newline, naming the fixture's existing file followed by a lone backslash is reported with its raw spelling instead of being found as the existing file.
2. A doubled trailing backslash still collapses to one literal backslash in the checked path, so the same destination written with two trailing backslashes is reported missing with its raw double-backslash spelling.
3. A backslash before an ASCII punctuation character still resolves to that character before the check, so escaped punctuation names the same file as the unescaped spelling, as today.
4. The existing processing order, the `decodeURIComponent` fallback to the raw stripped path when decoding throws, raw-destination reporting, and case-hint behaviour are unchanged.
5. The link destination extractor is unchanged: its end-of-file destination shapes are pre-existing and still decide which trailing-backslash destinations reach the rule.

## Design decisions

- Guard `resolveBackslashEscapes` in `agent-lint/src/rules/broken-relative-link.ts` so a backslash is consumed only when a following character exists and is ASCII punctuation; retain a lone trailing backslash in the stripped path. The empty string at end of input satisfies the current punctuation membership check, which is the defect.
- Keep the loop, the processing order in `strippedPath` (unescape, strip query and fragment, then decode with fallback), and all reporting in `checkDestination` unchanged, so only the checked path for a trailing lone backslash changes.
- Do not change the extractor in `agent-lint/src/markdown/link-destinations.ts`.
- Add the new tests colocated in `agent-lint/src/rules/broken-relative-link.test.ts`, running the rule directly on a `LintFile` whose text ends, with no trailing newline, in a reference definition, rather than appending fixture lines to `main.md`, because a trailing-backslash-at-end-of-file destination cannot be represented mid-fixture without shifting asserted line numbers.
- Leave `product/specs/agent-lint.md` unchanged: its Broken relative links section already limits resolution to a backslash before a punctuation character, which a lone trailing backslash has none of.

## Preserved behavior

1. A backslash before ASCII punctuation still resolves to that character, so escaped parentheses reach the existing file. Pinned by "resolves backslash-escaped parentheses and percent-encoded reserved characters to existing files".
2. A missing backslash-escaped destination is still reported with its raw spelling. Pinned by "reports a missing backslash-escaped destination with its raw spelling".
3. A percent-encoded destination still decodes, and a malformed escape still falls back to the raw path. Pinned by "decodes a percent-encoded destination and falls back to the raw path when decoding throws".
4. A query or fragment on an existing destination is still ignored for the check, and a missing destination keeps its fragment in the report. Pinned by "strips query and fragment for existing files and preserves the fragment in a missing report".
5. A destination that exists only in different letter case is still reported with the correctly cased path. Pinned by "reports both case-differing segments from a subdirectory file".
6. Warn severity still reports with exit 0 and off still reports nothing. Pinned by "reports with warn severity and exit 0, and reports nothing when off".

## Assumptions

1. `agent-lint/src/rules/broken-relative-link.ts:33` "`function resolveBackslashEscapes`" reads the next character as `destination[index + 1] ?? ''`, so at end of input the next character is the empty string.
2. `agent-lint/src/rules/broken-relative-link.ts:31` "`const ASCII_PUNCTUATION`" membership via `includes(next)` is true for the empty next character, so a trailing backslash is consumed as an escape and dropped.
3. `agent-lint/src/markdown/link-destinations.ts:163` "`function parseReferenceDestination`" yields a bare destination at end of file when `endsReferenceDefinition` accepts end of input, so such a destination reaches the rule unchanged.
4. `agent-lint/test-fixtures/broken-relative-link/existing.md` exists in the fixture tree, so dropping the trailing backslash currently makes the checked path found and suppresses any report.
5. `product/specs/agent-lint.md:23` "`A backslash before a punctuation character in a destination is resolved to that character`" already states the rule this fix enforces, so the spec needs no change.

## Existing functionality

1. `agent-lint/src/rules/broken-relative-link.ts:33` "`function resolveBackslashEscapes`" already owns backslash unescaping inside `strippedPath`, so the guard belongs there and nowhere else.
2. `agent-lint/src/rules/broken-relative-link.ts:48` "`function strippedPath`" already owns the unescape-then-strip-then-decode order and the decode fallback, reused unchanged.
3. `agent-lint/src/rules/broken-relative-link.ts:135` "`function checkDestination`" already reports the raw destination and the case hint from the stripped path, reused unchanged.
4. `agent-lint/src/rule.ts:1` "`export interface LintFile`" already carries `path`, `absolutePath`, `text`, and `configDir`, which a direct rule test can supply against the existing fixture directory.

## Implementation steps

1. In `agent-lint/src/rules/broken-relative-link.ts`, guard `resolveBackslashEscapes` so the escape branch requires a following character that exists and is ASCII punctuation, retaining a lone trailing backslash; keep the processing order, decode fallback, raw reporting, and case-hint behaviour unchanged and the file within the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run typecheck` and `npm --prefix agent-lint run lint` and `npm --prefix agent-lint run test`.
2. In `agent-lint/src/rules/broken-relative-link.test.ts`, add tests that run the rule directly on a `LintFile` in the fixture directory whose text ends with no trailing newline in a reference definition naming `existing.md` followed by a lone backslash, asserting the raw-spelling report, and pin that a doubled trailing backslash still collapses to one literal backslash in the checked path; keep every existing fixture test passing. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run test`.
3. Confirm `product/specs/agent-lint.md` already covers the behaviour and make no spec edit unless implementation shows it does not. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.

## Tests

- `agent-lint/src/rules/broken-relative-link.test.ts`: a `LintFile` ending, with no trailing newline, in a reference definition naming the fixture's `existing.md` followed by one lone backslash is reported once at its line and column with the raw spelling `existing.md\` (requirement 1).
- `agent-lint/src/rules/broken-relative-link.test.ts`: the same text ending with two trailing backslashes is reported once with the raw double-backslash spelling, pinning that the pair collapses to one literal backslash in the checked path and so still misses the file (requirement 2).
- Every existing test in `agent-lint/src/rules/broken-relative-link.test.ts` keeps passing untouched, including the escaped-parentheses, percent-encoded reserved-character, malformed-escape, and query/fragment cases (requirements 3 and 4 and the Preserved behavior entries).

## Out of scope

- Any change to the link destination extractor in `agent-lint/src/markdown/link-destinations.ts`, whose end-of-file shapes are pre-existing.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page: no command, flag, or key binding changes.
- The pull request title or description, which the resolved entry does not ask to correct.
- Any other backlog entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication.
2. `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` all pass; the new trailing-backslash tests pass and every existing broken-relative-link test stays green.
3. Manual check: run the rule directly on a `LintFile` whose text ends in `[ref]: existing.md\` with no trailing newline against the fixture directory, expecting exactly one report `Link target not found: existing.md\` at the definition's line and column, where the unfixed code reports nothing.
