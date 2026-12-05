# Align the edit tool's advertised line rule with its runtime validator

**Complexity: 3/10** — ~5 added lines in 1 production file with 5 requirements and 10 scenarios (p=4.43).

## Goal

Make the `edit` file tool's advertised line schema and its runtime argument validator enforce one safe-integer rule. A caller that follows the advertised contract and a call that reaches the validator should accept and refuse exactly the same line values. The pinned zod version already refuses unsafe whole numbers, so the change removes a duplicated rule rather than adding a missing check.

## Requirements

1. The `edit` input schema accepts an omitted line and accepts 1-based whole numbers up to and including the largest exactly representable integer.
2. The `edit` input schema refuses a whole number above the largest exactly representable integer.
3. `validateEditArgs` accepts and refuses exactly the same line values as the advertised schema.
4. One shared predicate decides the line rule for both layers; the 1-based minimum and the optional behavior stay unchanged.
5. A test pins that both layers refuse a line above the largest exactly representable integer, beside the existing zero, negative, fraction, numeric-string and non-number cases.

## Design decisions

- Add one module-private predicate built from `Number.isSafeInteger` and the 1-based minimum, and call it from both the Zod schema and `validateEditArgs`, instead of keeping two copies of the rule.
- Do not adopt `z.number().safe()` from the reviewer's proposal: on the pinned zod 4.6.7 that method is deprecated and identical to `.int()`, so it would introduce a deprecated call without changing behavior.
- Leave the tool name constants, descriptions, path handling and tool registration alone; only the line argument changes.
- Pin the parity with a direct assertion on both layers rather than on the validator alone.

## Preserved behavior

1. The `edit` tool still accepts line 1 and an omitted line, and still keeps wildcard paths literal: `accepts line 1 and keeps it 1-based`, `accepts an omitted line and leaves it out of the narrowed record` and `keeps wildcard characters literal without expanding them` in `src/mcp/file-tools.test.ts` must keep passing.
2. The existing refusals for zero, negative, fractional, numeric-string and non-number lines stay intact: `refuses a $label line in both the schema and the validator` must keep passing.
3. The `question`, `memory` and `web` tool contract tests keep passing; no shared tool module is edited.

## Assumptions

1. `src/mcp/file-tools.ts:27` — `line: z.number().int().min(1).optional()` is the advertised rule.
2. `src/mcp/file-tools.ts:54` — `!Number.isSafeInteger(line) || line < 1` is the runtime rule.
3. `package.json:130` — `"zod": "4.6.7"` pins the version whose `.int()` already refuses whole numbers above the safe-integer range and whose `.safe()` is deprecated and identical to `.int()`.
4. `src/mcp/file-tools.ts:37` — `const LINE_ERROR = 'line must be a positive whole number.'` is the existing refusal text and stays verbatim.

## Existing functionality

1. `src/mcp/file-tools.ts:49` `validateEditArgs` already applies the safe-integer rule; reuse that predicate shape in the schema instead of writing a second rule.
2. `src/mcp/file-tools.test.ts:51` the `it.each` table of invalid line values is the place to add the safe-range boundary case.
3. `product/specs/mcp-server.md` is the spec that carries the MCP tool contracts, so the line rule is recorded there.

## Implementation steps

1. Add a module-private `isSafeLine` predicate to `src/mcp/file-tools.ts` beside the existing error constants, and use it in `validateEditArgs` in place of the inline type, safe-integer and minimum checks. Build and verify with `npm --silent run check:diff -- --quiet`. Expected: `{path: 'notes.md', line: Number.MAX_SAFE_INTEGER + 1}` returns the existing line refusal, while line 1 still returns `{path: 'notes.md', line: 1}`.
2. Change `editInputSchema`'s line field so it refines a Zod number with `isSafeLine` and stays optional, keeping its description unchanged. Build and verify with `npm --silent run check:diff -- --quiet`. Expected: `editInputSchema.safeParse({path: 'notes.md', line: Number.MAX_SAFE_INTEGER + 1}).success` is `false` and line 1 is `true`.
3. Add the unsafe-whole-number case to the invalid-line table in `src/mcp/file-tools.test.ts`. Build and verify with `npm --silent run check:diff -- --quiet`.

## Tests

- `src/mcp/file-tools.test.ts` — extend `refuses a $label line in both the schema and the validator` with a `beyond safe integer` case using `Number.MAX_SAFE_INTEGER + 1`, asserting both `editInputSchema.safeParse(...).success === false` and a refusal from `validateEditArgs` (new requirement 5).
- Keep `accepts line 1 and keeps it 1-based`, `accepts an omitted line and leaves it out of the narrowed record` and `keeps wildcard characters literal without expanding them` passing (Preserved behavior 1).
- Keep the existing `question`, `memory` and `web` tool contract tests passing with the rest of the server suite (Preserved behavior 3).

## Out of scope

- Tool names, descriptions, path handling and TOOLS registration.
- The `open` tool contract and the sibling `question`, `memory` and `web` tool contracts.
- User and developer documentation pages.
- Changing the refusal text or the public error type.

## Verification

Run `npm --silent run check:diff -- --quiet` after each step. Read `src/mcp/file-tools.ts` and confirm both layers call the same predicate and that the optional 1-based minimum is unchanged. Run the `edit line contract` tests and confirm the unsafe whole number is refused by both layers. Read the added spec paragraph and confirm it states that the largest exactly representable integer is accepted and the next whole number up is refused.
