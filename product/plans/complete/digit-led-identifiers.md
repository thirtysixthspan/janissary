# Keep digit-led identifiers whole in the identifier splitter

**Complexity: 2/10** — ~1 added line, 1 file, 4 requirements, 4 scenarios (p=3.76)

## Goal

The identifier splitter in `src/memory/identifiers.ts` reads an identifier run only when its first character is a letter or underscore. A run that begins with digits loses those digits: `2fa` is indexed as `fa`, and `404Handler` loses its whole form and keeps only `handler`. The identifier channel of memory search then cannot find a digit-led term. This plan makes a digit-led run an identifier that stays whole, and splits it at its own boundaries the same way a letter-led run is split, so that the channel recalls such terms.

## Requirements

1. A run of ASCII digits that is followed by a letter or underscore is read as one identifier run, so `2fa` yields `2fa` and nothing else.
2. A digit-led run that contains a camelCase boundary after its digits keeps the digits with the part before the boundary, so `404Handler` yields `404handler 404 handler`.
3. A run of digits with no letter or underscore is not an identifier run, so `123 -- ()` still yields the empty string.
4. The identifier runs in `src/mcp/handler.ts`, `parseV2Frame`, `snake_case_name`, `HTTPServer`, `handler Handler`, and the empty and blank inputs keep their current outputs.

## Design decisions

- The identifier run pattern admits an optional leading run of digits before the first letter or underscore, so a run must still contain a letter or underscore to match. This follows the reading that `2fa` is an identifier and `123` is not (see Assumptions 1 and 2).
- `splitRun` and `startsPart` stay unchanged. A digit prefix already sits before the first letter, so the existing boundary rule `isDigit(before)` splits `404Handler` at `H` without a new branch.

## Preserved behavior

1. camelCase splitting keeps a digit with the part before it: `parseV2Frame` yields `parsev2frame parse v2 frame`. The negative assertion is that the digit is not split off or dropped. Pinned by `splitIdentifiers keeps a digit with the part before it` in `src/memory/identifiers.test.ts`.
2. A purely numeric or punctuation-only input yields the empty string: `123 -- ()` yields `''`. The negative assertion is that no digit-only run is emitted as a word. Pinned by `splitIdentifiers yields the empty string for empty, blank, or identifier-free input` in `src/memory/identifiers.test.ts`.
3. Path-like text splits on punctuation into letter-led runs: `src/mcp/handler.ts` yields `src mcp handler ts`. The negative assertion is that no digit is attached to a neighbouring word. Pinned by `splitIdentifiers reads an identifier run as ASCII letters, digits, and underscores` in `src/memory/identifiers.test.ts`.

## Assumptions

1. `src/memory/identifiers.ts:1` holds `const IDENTIFIER_RUN = /[A-Za-z_]\w*/g;`, so a run starting with a digit is never matched whole, which is why `splitIdentifiers('2fa')` currently yields `fa`.
2. `src/memory/identifiers.test.ts:27` holds `expect(splitIdentifiers('2fa')).toBe('fa');`, the pinned truncation this plan changes.
3. `src/memory/identifiers.ts:25` holds `function startsPart(chars: string[], index: number)`, whose `isDigit(before)` test splits a capital that follows a digit, so `404Handler` splits after `404`.
4. `src/memory/identifiers.ts:11` holds `function splitRun(run: string)`, which lowercases each part and drops `_`, so a digit-only prefix kept in the run becomes its own part at the first capital.
5. `splitIdentifiers` has no production caller at HEAD (`git grep splitIdentifiers -- src` lists only the module and its test), so no runtime search result changes until a search path wires it in.

## Existing functionality

1. The `IDENTIFIER_RUN` global pattern and `text.match` in `splitIdentifiers` at `src/memory/identifiers.ts:3`, which already collect every run in a text.
2. The `splitRun` camelCase and underscore splitter at `src/memory/identifiers.ts:11`, which already keeps a digit with the part before a capital through `startsPart`.

## Implementation steps

1. In `src/memory/identifiers.ts`, change `IDENTIFIER_RUN` to `/\d*[A-Za-z_]\w*/g`. Run `$janissary/scripts/run.mjs check-diff` after this single-line change.
2. In `src/memory/identifiers.test.ts`, change the `2fa` expectation at line 27 from `'fa'` to `'2fa'`, and add a test for `404Handler` that expects `404handler 404 handler`. Run `$janissary/scripts/run.mjs check-diff`.
3. Remove the resolved entry from `product/backlog/pull-request.md` and move this plan to `product/plans/complete/`.

## User interface

None. The change alters no visible surface; it changes only which terms the identifier splitter produces.

## Tests

In `src/memory/identifiers.test.ts`:

- The `2fa` expectation in the existing test named for reading runs as ASCII letters, digits, and underscores (Requirement 1).
- A new test, mirroring the `keeps a digit with the part before it` style, that asserts `404Handler` yields `404handler 404 handler` (Requirement 2).
- The existing `123 -- ()` case in `yields the empty string for empty, blank, or identifier-free input` must pass unchanged (Requirement 3).
- The existing `src/mcp/handler.ts`, `parseV2Frame`, `snake_case_name`, `HTTPServer`, `handler Handler`, and empty-input cases must pass unchanged (Requirement 4).

## Out of scope

- Non-ASCII letters in identifier runs. That is a separate pull-request backlog entry.
- Any change to `splitRun` or `startsPart`, and any change to the query parser in `src/memory/query.ts` or `src/memory/query-tokens.ts`.
- A spec change. `product/specs/agent-memory.md` describes the query language and does not yet describe the identifier channel, which has no caller at HEAD; the spec will gain a statement when the channel is wired in.
- Help pages, `documentation/`, and the PR description, none of which the entry asks to change.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is green, including the identifier tests.

Manual reading check: open `src/memory/identifiers.ts` and confirm `IDENTIFIER_RUN` begins with `\d*` before `[A-Za-z_]`, and that `splitRun` and `startsPart` are byte-identical to HEAD. Open `src/memory/identifiers.test.ts` and confirm the `2fa` line expects `'2fa'`, the `404Handler` expectation is `'404handler 404 handler'`, and the `123 -- ()` case still expects `''`. A failure would show as a `2fa` result still equal to `fa`, or a `123 -- ()` result that is no longer empty.
