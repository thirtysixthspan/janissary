# fix(agent-lint): handle escaped and encoded reserved characters in link destinations

**Complexity: 7/10** — trusted handoff override; reworking destination decoding in the broken-relative-link rule across its fixtures, tests, and spec

## Goal

Valid relative links to files whose names contain reserved characters are reported missing by the broken-relative-link rule. A destination such as `foo\(bar\).md` is checked as a literal backslash filename and `Q%26A.md` or `a%23b.md` are checked as literal percent-sequence filenames, even though the existing `%20` case decodes correctly, so authors are trained to ignore the rule or to rewrite destinations in a form readers cannot follow.

## Requirements

1. A backslash followed by an ASCII punctuation character in a destination resolves to that punctuation character for the existence check, so a link to the existing file `foo(bar).md` written as `foo\(bar\).md` produces no violation.
2. Percent-decoding covers reserved characters, so a link to the existing file `Q&A.md` written as `Q%26A.md` and a link to the existing file `a#b.md` written as `a%23b.md` produce no violation.
3. Destination processing resolves backslash escapes first, then strips any query or fragment at a literal `?` or `#`, then percent-decodes, so an encoded reserved character is decoded only after the query and fragment have been removed and is not mistaken for a query or fragment delimiter.
4. A malformed percent escape falls back to the undecoded stripped path for the existence check, as today, so the existing malformed-escape destination is still checked as written and reported with its raw spelling when missing.
5. A missing destination that uses backslash escapes is reported with its raw spelling exactly as written, with no change to the report message format for any destination.
6. The placeholder, scheme, protocol-relative, and fragment-only skips are unchanged, and the link destination extractor is unchanged and continues to yield raw destinations.

## Design decisions

- Rework only `strippedPath` in `agent-lint/src/rules/broken-relative-link.ts`: resolve a backslash followed by an ASCII punctuation character to that character, then strip the query and fragment, then decode with `decodeURIComponent` instead of `decodeURI`, keeping the existing try-and-fallback shape when decoding throws.
- Keep returning the stripped, unescaped string when decoding throws, so the malformed-escape fallback follows the new processing order while names written without escapes behave exactly as today.
- Keep `checkDestination` reporting the raw destination in plain and case-hint messages, and keep it passing the stripped path to resolution and case correction, so only the checked path changes.
- Do not change the extractor in `agent-lint/src/markdown/link-destinations.ts`, whose tests pin raw destinations including backslash-escaped parentheses.
- Append the new fixture links at the end of `agent-lint/test-fixtures/broken-relative-link/main.md` so the line numbers asserted by every existing test do not shift, and add `foo(bar).md`, `Q&A.md`, and `a#b.md` as target files in that fixture tree.

## Preserved behavior

1. A percent-encoded space still decodes to the existing file with a space in its name, and a malformed escape still falls back to the raw path. Pinned by `agent-lint/src/rules/broken-relative-link.test.ts` "decodes a percent-encoded destination and falls back to the raw path when decoding throws".
2. A query or fragment on an existing destination is still ignored for the existence check, and a missing destination keeps its fragment in the report. Pinned by "strips query and fragment for existing files and preserves the fragment in a missing report".
3. Destinations containing each placeholder form are still skipped. Pinned by "skips destinations containing each placeholder form".
4. Scheme, protocol-relative, and fragment destinations are still skipped. Pinned by "skips scheme, protocol-relative and fragment destinations".
5. A destination that exists only in different letter case is still reported with the correctly cased path. Pinned by "reports both case-differing segments from a subdirectory file".
6. Warn severity still reports with exit 0 and off still reports nothing. Pinned by "reports with warn severity and exit 0, and reports nothing when off".
7. The extractor still yields a bare destination with backslash-escaped parentheses in its raw spelling. Pinned by `agent-lint/src/markdown/link-destinations.test.ts` "keeps backslash-escaped parentheses raw in a bare destination".

## Assumptions

1. `agent-lint/src/rules/broken-relative-link.ts:31` "`function strippedPath`" strips the query and fragment and then returns `decodeURI(stripped)` with a fallback to `stripped` when decoding throws.
2. `agent-lint/src/rules/broken-relative-link.ts:22` "`function isSkipped`" holds the placeholder, scheme, protocol-relative, and fragment-only skips that this fix leaves unchanged.
3. `agent-lint/src/rules/broken-relative-link.ts:131` "`Link target not found: ${raw}`" reports the raw destination, which this fix leaves unchanged.
4. `agent-lint/test-fixtures/broken-relative-link/main.md:25` "`[space](my%20file.md)`" and `agent-lint/test-fixtures/broken-relative-link/main.md:26` "`[malformed](missing%zz.md)`" pin the current percent-decoding and malformed-escape fallback through the rule tests.
5. `agent-lint/src/markdown/link-destinations.test.ts:38` "`keeps backslash-escaped parentheses raw in a bare destination`" pins the extractor yielding `foo\(bar\).md` raw, so unescaping belongs in the rule, not the extractor.

## Existing functionality

1. `agent-lint/src/rules/broken-relative-link.ts:31` "`function strippedPath`" already owns query and fragment stripping, decoding, and the malformed-escape fallback, so the new unescaping and `decodeURIComponent` belong inside it.
2. `agent-lint/src/rules/broken-relative-link.ts:117` "`function checkDestination`" already skips, resolves, checks, and reports from the stripped path and the raw destination, so no caller changes are needed.
3. `agent-lint/src/markdown/link-destinations.ts` "`linkDestinations`" already yields the raw destination with its line and column, and is reused unchanged.
4. `agent-lint/test-fixtures/broken-relative-link/main.md` already holds the `%20` and malformed-escape lines, so the new escaped and encoded links are appended to the same fixture.

## Implementation steps

1. In `agent-lint/src/rules/broken-relative-link.ts`, rework `strippedPath` to first resolve a backslash followed by an ASCII punctuation character to that character, then strip the query and fragment as today, then decode with `decodeURIComponent` with the existing fallback to the undecoded stripped string when decoding throws, keeping the placeholder and scheme skips and the raw destination in messages unchanged and the file within the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run typecheck` and `npm --prefix agent-lint run lint` and `npm --prefix agent-lint run test`.
2. Append links at the end of `agent-lint/test-fixtures/broken-relative-link/main.md` for the existing file `foo(bar).md` reached by escaped parentheses, `Q&A.md` reached by its percent-encoded form, and `a#b.md` reached by its encoded form, add those target files to the fixture tree, add a missing escaped-parentheses link, and add tests to `agent-lint/src/rules/broken-relative-link.test.ts` asserting the existing targets produce no violation while the missing one is reported with its raw spelling, keeping every existing test in that file and in `agent-lint/src/markdown/link-destinations.test.ts` passing untouched. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run test`.
3. Extend the Broken relative links section of `product/specs/agent-lint.md` to state that backslash-escaped punctuation is resolved and that percent-decoding covers reserved characters. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.

## Tests

- `agent-lint/src/rules/broken-relative-link.test.ts`: the appended escaped-parentheses link to `foo(bar).md`, the percent-encoded-ampersand link to `Q&A.md`, and the percent-encoded-hash link to `a#b.md` each produce no violation at their lines (requirements 1, 2, and 3).
- `agent-lint/src/rules/broken-relative-link.test.ts`: the appended missing escaped-parentheses link is reported once at its line with its raw spelling (requirement 5).
- Every existing test in `agent-lint/src/rules/broken-relative-link.test.ts` keeps passing untouched, including the malformed-percent, query and fragment, case-hint, warn, and off cases (requirements 4 and 6 and the Preserved behavior entries).
- Every existing test in `agent-lint/src/markdown/link-destinations.test.ts` keeps passing untouched, including the raw escaped-parentheses destination (requirement 6 and Preserved behavior entry 7).

## Out of scope

- Any change to the link destination extractor, its raw destinations, or its tests.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page.
- The pull request title or description, which the resolved entry does not ask to correct.
- Any other backlog entry, including entries for other agent-lint subplans still in `product/plans/ready/`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication.
2. `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` all pass; the new escaped and encoded destination tests pass and every existing broken-relative-link and link-destinations test stays green.
3. Manual check: run the agent-lint CLI against `agent-lint/test-fixtures/broken-relative-link`, expecting no violations for the escaped-parentheses, percent-encoded ampersand, and percent-encoded hash links to existing files, and one violation for the missing escaped-parentheses link showing its raw spelling.
