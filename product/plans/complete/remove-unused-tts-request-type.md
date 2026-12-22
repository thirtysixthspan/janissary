# Remove the unused schema-inferred TtsRequest type from the MCP tts tool

**Complexity: 1/10** — 0 added lines, 1 file, 3 requirements (p=3.26)

## Goal

`src/mcp/tts-tool.ts` exports `TtsRequest`, the type `z.infer` gives for `ttsInputSchema`, and nothing imports it. The web tool's `WebRequest` is the validator's checked output, so the two tools give one name pattern to opposite sides of the validation seam. A later executor modeled on the web tool could type itself on `TtsRequest` and accept arguments that never passed `validateTtsArgs`'s blank-text, blank-path, and voice-conflict refusals. knip also reports the type as an unused export. This fix deletes the type, which leaves the validated `TtsCommand` as the only exported request shape for the tool.

This repairs the first entry of `product/backlog/pull-request.md` on PR #2674, recorded against `tts-command-elevenlabs-17-mcp-tts-tool-schema.md`.

## Requirements

1. `src/mcp/tts-tool.ts` no longer exports `TtsRequest`. (Backlog entry: "delete the `export type TtsRequest = z.infer<typeof ttsInputSchema>;` declaration".)
2. Nothing in `src/` or `web/src/` refers to `TtsRequest` after the change, and any consumer is typed on `TtsCommand` instead. (Backlog entry: "first confirm with `git grep -e TtsRequest` that nothing in `src/` or `web/src/` imports it, and if a consumer has landed since, retype that consumer on `TtsCommand`".)
3. The tool's schema and validation behave exactly as before. (Backlog entry: "No behavior changes: `src/mcp/tts-tool.test.ts` does not import the type and must pass unchanged".)

## Design decisions

- Delete only the one declaration. `z` remains in use for `ttsInputSchema`, so the `zod` import stays (Assumption 1).
- No consumer needs retyping: `git grep -e TtsRequest` finds only the declaration and planning text (Assumption 2).
- The ready subplans 18 and 19 already type their executors on `TtsCommand` and never name `TtsRequest`, so no ready plan text changes (Assumption 3). The completed subplan 17 is a historical record of what it delivered and is left as written.
- No spec or help page names the type, because it is an implementation detail, so no spec or help edit is needed.

## Preserved behavior

1. `validateTtsArgs` still maps a valid text call to a `TtsCommand` with `play: false` and the default provider. Losing the mapping must not happen. Test: the mapped-command cases in `src/mcp/tts-tool.test.ts`.
2. `ttsInputSchema` still refuses fields belonging to the other action and unknown keys such as `play`. Test: the "refuses the other action field" cases in `src/mcp/tts-tool.test.ts`.

## Assumptions

1. The schema still uses zod after the deletion: `src/mcp/tts-tool.ts:31` `export const ttsInputSchema = z.strictObject({`.
2. The declaration is the only code reference: `src/mcp/tts-tool.ts:67` `export type TtsRequest = z.infer<typeof ttsInputSchema>;`. Every other `git grep -e TtsRequest` hit is in `product/`.
3. The ready executor plans type on the validated command: `product/plans/ready/tts-command-elevenlabs-18-mcp-local-tts-executor.md:22` `createTtsExecutor(managers: Managers): TypedToolExecutor<TtsCommand>` and `product/plans/ready/tts-command-elevenlabs-19-mcp-tts-registration.md:29` `tts?: TypedToolExecutor<TtsCommand>`.
4. The web tool's request type is the validator's output: `src/mcp/web-tool.ts:125` `export function validateWebArgs(args: Args): WebRequest | Refusal {`.

## Existing functionality

1. `validateTtsArgs` in `src/mcp/tts-tool.ts:97` `export function validateTtsArgs(args: Args): TtsCommand | Refusal {` already returns the validated `TtsCommand` from `src/tts/command.ts:16` `export type TtsCommand = TtsSource & TtsOptions;`. A future executor types on it.

## Implementation steps

1. **Delete the type.** In `src/mcp/tts-tool.ts`, remove the `TtsRequest` declaration and the blank line after it. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- No new tests. The change removes an unused type and changes no behavior, and the typecheck in `check-diff` shows that no reference dangles.
- `src/mcp/tts-tool.test.ts` must pass unchanged (requirement 3, preserved behavior 1 and 2).

## Out of scope

- Sharing `hasAnyField` and `givenString` with the web tool, which is the second backlog entry and is handled separately.
- Editing the completed subplan 17's list of exports.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Run `git grep -e TtsRequest -- src web/src` and confirm it prints nothing. Any hit means a reference remains.
