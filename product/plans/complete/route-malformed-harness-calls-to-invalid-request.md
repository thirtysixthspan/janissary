# Route malformed harness calls to invalid_request

**Complexity: 3/10** — ~14 changed lines in 1 file, 5 requirements, 6 scenarios (p=4.44)

## Goal

The `harness` MCP tool advertises `action` as a strict enum and its other fields as strict strings and numbers, so the MCP SDK refuses an unknown action or a mistyped field with its own `Input validation error: …` text before `validateHarnessArgs` runs. That leaves `HARNESS_ERROR.action` and the type checks in `readLaunch` unreachable through MCP, and it makes the spec's "A malformed call is an `invalid_request`" (and requirement 34 of the harness delegation plan, "Invalid MCP requests report `invalid_request`") false for the most common malformed calls. This change routes those values to the shared validator, as the `question` and `memory` tools already do, so a harness that keys on `Invalid harness request.` sees one stable refusal.

## Requirements

1. A `harness` call over MCP whose `action` is a string outside the nine actions is refused with `Invalid harness request.` followed by the `HARNESS_ERROR.action` reason, not an `Input validation error:` text. From the backlog entry: "an unknown action … is refused by the MCP SDK with `Input validation error: …`".
2. A `harness` launch over MCP whose `timeoutMs` is not a number is refused with `Invalid harness request.` followed by the `HARNESS_ERROR.launch` reason. From the backlog entry: "add a mistyped `timeoutMs` case".
3. A `harness` call over MCP with a non-string value in any of `harness`, `context`, `command`, `model`, `effort`, `memoryId`, `requestId`, `runId`, `message`, `questionId`, or `answer`, or a non-number `waitMs`, reaches `validateHarnessArgs` and gets its `invalid_request` refusal rather than the MCP layer's input-validation error. From the backlog entry: "wrap `action` and the typed optional fields in the existing `lenient(...)` helper".
4. The advertised `tools/list` schema keeps `action` typed as the nine-value enum and still lists `action` as required, and keeps every other field's type and description. From the backlog entry: "so the advertised schema stays typed".
5. A call that omits `action` altogether is still refused by the MCP layer's input validation, because `action` stays required in the advertised schema; the specs say so.

## Design decisions

- Wrap `action` and every optional field of `harnessInputSchema` in `src/mcp/tools.ts` with the existing `lenient(...)` helper, matching how `questionInputSchema` treats `kind`, `question`, `questions`, and `audience` (Existing functionality 1). `validateHarnessArgs` already checks every one of these fields' types (Assumption 2).
- Keep `action` required (no `.optional()`), so the advertised schema still tells clients the field is mandatory; a missing `action` remains an MCP-layer input-validation error (Assumption 3). The specs name this as the one schema-level refusal.
- Fix the tool rather than qualify the spec, because requirement 34 and both specs promise `invalid_request` for malformed calls.
- No change to `validateHarnessArgs` or the refusal texts.

## Preserved behavior

1. Every valid harness action still parses and the advertised field list and order stay the same; regression: a field dropped or renamed in `tools/list`. Pinned by `src/mcp/handler.test.ts` "advertises exactly the nine actions and the documented fields" (its `stop` assertion moves to the advertised JSON enum, since the schema now passes `stop` on to the validator).
2. A missing run id and an out-of-range `waitMs` still return `invalid_request` with their reasons over real MCP; regression: the validator bypassed. Pinned by `src/mcp/manager-http.test.ts` "refuses a harness action missing its run id and an out-of-range result wait".
3. A valid launch still returns its receipt; regression: lenient parsing changing values. Pinned by `src/mcp/manager-http.test.ts` "serves a harness launch with the same projection as text, then lists and reads the run".

## Assumptions

1. `src/mcp/lenient.ts:3` — `export const lenient = <T extends z.ZodType>(branch: T) => z.union([branch, z.unknown()]);` advertises the typed branch as the first `anyOf` member and accepts any present value.
2. `src/harness/delegation/tool.ts:103` — `validateHarnessArgs` refuses a non-string or unknown `action` with `HARNESS_ERROR.action`, `isResultWaitMs` refuses a non-number `waitMs`, `readLaunch` checks `harness`, `command`, the string fields, and `typeof args.timeoutMs !== 'number'`, and `readRun` checks `runId`, `message`, `questionId`, and `answer`.
3. A probe of `z.toJSONSchema` on `z.object({ action: lenient(z.enum([...])) })` gives `"required":["action"]` and `anyOf:[{type:"string",enum:[...]},{}]`, and `safeParse({})` fails, so a required lenient field still refuses an absent key.
4. `src/mcp/handler.ts:70` — the registered tool callback calls `definition.validate(args)` and returns `toolResult(validated.error, true)` on error.

## Existing functionality

1. `src/mcp/tools.ts:47` — `kind: lenient(z.enum(['ask', 'approve', 'choose', 'pick'])).optional()` is the precedent this change follows.
2. `src/mcp/tools.test.ts:139` — "advertises an enum of the four question kinds" reads `advertised().properties.kind.anyOf?.[0]?.enum`, the assertion shape reused for the harness action enum.
3. `src/mcp/manager-http.test.ts:486` — `sendToolCall` and `expectedError` drive a real MCP tool call and match the refusal text.

## Implementation steps

1. In `src/mcp/tools.ts`, wrap `action` in `lenient(...)` keeping it required, and wrap each optional field's base type in `lenient(...)` before `.optional()`, keeping every description. Build: `$janissary/scripts/run.mjs check-diff`.
2. Update the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the "Delegated run refusals" section of `product/specs/harness.md` and the `harness` tool section of `product/specs/mcp-server.md` to say the MCP layer passes every harness field to the shared checks whatever its type, so an unknown action or a mistyped field is an `invalid_request`, and only a call with no `action` gets the MCP layer's own input-validation error.

## Tests

1. `src/mcp/manager-http.test.ts`: change "refuses an unknown harness action through the advertised schema" to expect `Invalid harness request. ` plus `HARNESS_ERROR.action` (Requirement 1).
2. `src/mcp/manager-http.test.ts`: a launch with `timeoutMs: '1000'` returns `Invalid harness request. ` plus `HARNESS_ERROR.launch` (Requirement 2); a status with a numeric `runId` and a result with a string `waitMs` return their `invalid_request` reasons (Requirement 3); a call with no `action` still returns `Input validation error:` (Requirement 5).
3. `src/mcp/handler.test.ts` "advertises exactly the nine actions and the documented fields": assert the advertised JSON schema's `action` enum equals the nine actions and `required` contains `action`, and that the schema passes `stop` through for the validator (Requirement 4, Preserved behavior 1).

## Out of scope

- Moving the `waitMs` check to the `result` path (a separate backlog entry).
- Changing refusal texts or `validateHarnessArgs`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: temporarily revert `action` in `harnessInputSchema` to `z.enum(HARNESS_ACTIONS)` and confirm the unknown-action test in `src/mcp/manager-http.test.ts` fails with an `Input validation error:` text; restore it and confirm it passes.
