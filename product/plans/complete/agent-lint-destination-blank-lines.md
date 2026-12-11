# fix(agent-lint): stop destination parsing at blank lines

**Complexity: 3/10** — ~12 added production lines, 1 file, 6 requirements, 7 scenarios, 1 new helper (p=4.59)

## Goal

Stop the agent-lint link destination parser from skipping over a blank line as if it were the single line break a multi-line link allows. Today the whitespace skipped after an inline opening parenthesis, between a destination and its title or closing parenthesis, after a title, and after a reference-definition colon can cross a paragraph break, so shaped text separated by a blank line yields a destination that no rendered link or definition contains and can be reported as a broken link that does not exist.

## Requirements

1. A blank line after an inline opening parenthesis yields no destination for that candidate.
2. A blank line between an inline destination and a following title, or between the destination and its closing parenthesis, yields no destination.
3. A blank line after an inline title, before its closing parenthesis, yields no destination.
4. A blank line after a reference-definition colon yields no destination.
5. At most one line ending, surrounded by spaces, tabs, and carriage returns, is still skipped at each of those positions, so the existing single-newline forms keep yielding their destination.
6. A blank line is a second line ending with only spaces, tabs, or carriage returns between the line endings, including a CRLF pair counted as one line ending; such a run yields no destination even when the blank line carries spaces or tabs.

## Design decisions

- Replace the unbounded whitespace skips in `parseInlineDestination` and `parseReferenceDestination` with one bounded skip helper shared by both functions, so every named position follows the same rule.
- The bounded skip follows spaces, tabs, and carriage returns, then at most one line ending, then spaces, tabs, and carriage returns again, and fails when a second line ending would be crossed, so a candidate that crosses a blank line yields no destination.
- A failed bounded skip makes its caller return no destination, including through the existing checks that require a closing parenthesis or a title start after the skipped run.
- Leave title parsing, angle and bare destination parsing, reference-definition ending, and bracket matching unchanged, so a title or destination that itself spans lines behaves as today apart from the whitespace runs at the named positions.

## Preserved behavior

1. A single newline after the opening parenthesis and before the closing parenthesis still yields the destination. Pinned by `agent-lint/src/markdown/link-destinations.test.ts` "allows whitespace and newlines after the opening parenthesis and before the closing one".
2. Whitespace between a bare destination and its closing parenthesis still yields the destination. Pinned by "allows whitespace and newlines after the opening parenthesis and before the closing one".
3. A single newline between a reference colon and its destination still yields the destination. Pinned by "allows whitespace and newlines between a reference colon and its destination".
4. Titles in double quotes, single quotes, and parentheses are excluded and the destination is yielded. Pinned by "excludes titles in double quotes, single quotes and parentheses".
5. An empty bare destination and an empty angle destination are yielded as empty strings. Pinned by "yields empty angle and bare destinations as empty strings".
6. A reference definition is yielded once, whether or not anything uses it. Pinned by "yields a reference definition once and not its uses" and "yields a reference definition whether or not anything uses it".

## Assumptions

1. `agent-lint/src/markdown/link-destinations.ts:125` "`function parseInlineDestination`" skips unbounded whitespace after the opening parenthesis, after the parsed destination, and after the parsed title.
2. `agent-lint/src/markdown/link-destinations.ts:156` "`function parseReferenceDestination`" skips unbounded whitespace after the reference-definition colon before parsing the destination.
3. `agent-lint/src/markdown/link-destinations.ts:16` "`function isSpaceOrTab`" accepts a space, a tab, or a carriage return, which is the intra-line run the bounded skip follows around its one line ending.
4. `agent-lint/src/markdown/link-destinations.ts:20` "`function skipWhile`" advances over a run accepted by a predicate, which the bounded skip reuses for the runs on either side of the line ending.

## Existing functionality

1. `agent-lint/src/markdown/link-destinations.ts:20` "`function skipWhile`" is reused by the new bounded skip for its space, tab, and carriage-return runs.
2. `agent-lint/src/markdown/link-destinations.ts:16` "`function isSpaceOrTab`" is reused as that predicate, so a carriage return before or after the line ending keeps working.
3. `agent-lint/src/markdown/link-destinations.ts:125` "`function parseInlineDestination`" and `agent-lint/src/markdown/link-destinations.ts:156` "`function parseReferenceDestination`" are the only callers that switch to the bounded skip; their existing null checks already turn a failed parse into no destination.

## Implementation steps

1. In `agent-lint/src/markdown/link-destinations.ts`, add a bounded whitespace skip beside `skipWhile` that follows spaces, tabs, and carriage returns, at most one line ending, and spaces, tabs, and carriage returns again, failing when a second line ending would be crossed, and switch the three skips in `parseInlineDestination` and the one skip in `parseReferenceDestination` to it, keeping the file within the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run typecheck` and `npm --prefix agent-lint run lint` and `npm --prefix agent-lint run test`.
2. Add the tests named in the Tests section to `agent-lint/src/markdown/link-destinations.test.ts`, keeping every existing test untouched. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run test`.
3. Extend `product/specs/agent-lint.md` with the user-visible rule that a blank line at a destination position ends the candidate while a single line break is allowed there. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.

## Tests

- `agent-lint/src/markdown/link-destinations.test.ts`: a blank line after the opening parenthesis, between the destination and a following title, between the destination and the closing parenthesis, and after a title each yield no destination, including a blank line carrying a space and a tab (requirements 1, 2, 3, and 6).
- `agent-lint/src/markdown/link-destinations.test.ts`: a blank line after a reference-definition colon, in LF and in CRLF form, yields no destination (requirements 4 and 6).
- Every existing test in `agent-lint/src/markdown/link-destinations.test.ts` keeps passing untouched, including the single-newline inline and reference forms (requirement 5 and the Preserved behavior entries).

## Out of scope

- Blank lines inside a title, inside an angle destination, or between a reference destination and its title, which are not whitespace skips in `parseInlineDestination` or `parseReferenceDestination`.
- The separate backlog entry pinning the outside-config-directory guard in `checkExactPath`.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, any help page, the pull request title or description, and any other backlog entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication.
2. `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` all pass; the new blank-line tests pass and no existing link-destinations test changes.
3. Manual check: call `linkDestinations` on shaped text with a blank line after the opening parenthesis, between a destination and its title, after a title, and after a reference colon, expecting no destination in each case, and on the single-newline forms expecting the destination as today.
