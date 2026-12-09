# Accept and admit the optional events launch field

**Complexity: 5/10** — 7 requirements, 19 test scenarios and 3 production files (p=5.38)

## Goal

Make `events` a declared, validated, and admitted optional boolean on the `harness` tool's `launch` action, without changing what any run does yet. A caller that omits the field or passes `events: true` keeps today's behavior; a caller that passes `events: false` has it admitted and carried into the normalized launch, but event recording and delivery are still unchanged at this checkpoint. The field must be advertised and refused with the exact texts the source plan pins, and an explicit `true` must be dropped by normalization so it fingerprints identically to an omitted field. The source plan is `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md`. This subplan is the first work unit and depends on none.

## Requirements

1. The `harness` tool's `launch` action accepts an optional boolean `events`. Source: feature text, "a boolean, default true to preserve today's behavior".
2. A `harness` tool launch whose `events` field is present but not a boolean (for example `"false"`, `0`, or `null`) is refused as `invalid_request` with the existing generic launch text `Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.` It creates no run, starts no child, and records no retry entry. Source: feature text, "Validation belongs in readLaunch and admission", and user answer, "The existing generic launch text".
3. A caller that bypasses `readLaunch` and calls `admitLaunch` directly with a non-boolean `events` gets a bare `invalid_request` refusal whose text is `Invalid harness request.`, with no reason, before any record, child, or retry entry exists. Source: source plan implementation step 1, "refuse a non-boolean with a bare `invalid_request` for callers that bypass `readLaunch`".
4. `normalizeLaunch` keeps `events` only when it is `false` and drops an explicit `true`, so `launchFingerprint` hashes an omitted field and an explicit `true` identically, while `false` differs. A retry under the same `requestId` that differs only by omitted versus `true` returns the original receipt; a retry that changes to or from `false` is `request_conflict`. Source: user answer, "Adopt: keep events only when false".
5. The `events` field's advertised JSON Schema description reads exactly `For launch, whether the run writes started, blocked, resumed, progress, and terminal event prompts into your terminal. Defaults to true; pass false when you will read the outcome with result or status.` Source: user answer, "Schema + tool line, short".
6. The `launch` line of the `harness` tool description reads exactly `launch starts a child from harness, command, and optional context, model, effort, memoryId, timeoutMs, requestId, and events.` Source: user answer, "Schema + tool line, short".
7. No `harness` call other than `launch` receives an injected `events: true`: the schema field is lenient and optional with the default stated in its description text, never a Zod `.default(true)`. Source: design decision on the source plan, Zod 4 always applies a default on parse.

## Design decisions

- Add `events` where the existing optional launch fields are declared, validated, and normalized, following `timeoutMs` and `requestId`. The MCP layer advertises the field, `readLaunch` refuses a present non-boolean and copies a supplied boolean, and `admitLaunch` repeats the type check for callers that bypass `readLaunch`. See Assumptions 1, 2, and 6.
- Keep `events` only when it is `false` in `normalizeLaunch`. Absent fields are already omitted there, and `launchFingerprint` is the canonical JSON of that object, so dropping an explicit `true` preserves the retry idempotency of callers that never sent the field. See Assumptions 3 and 4.
- Declare the schema field as `lenient(z.boolean()).optional()` with the default written in the description, exactly as the neighbouring launch fields do. A Zod default would be applied on every parse and inject `events: true` into `list` and `status` calls. See Assumption 5.
- Use two distinct refusal texts deliberately. `readLaunch` produces the exact generic launch text pinned by requirement 2, while `admitLaunch` calls `invalidLaunch()` with no reason so a caller that bypasses the tool gets the bare `Invalid harness request.` of requirement 3. This matches the source plan's split between tool validation and admission. See Assumptions 1, 3, and 9.
- Change the tool description's launch line to the pinned text in the same work unit as the schema field, so agents discover the flag when it is admitted. See Assumption 7.
- Leave `src/harness/delegation/run-retry.ts` unchanged. It derives the fingerprint from the normalized launch already, so no new fingerprint code is needed. See Assumption 4.

## Preserved behavior

1. Retry with unchanged arguments. A matching retry under the same `requestId` still returns the original receipt and publishes no second record. The regression to guard against is the new field making a default launch's fingerprint differ between attempts. Pinned by `returns the original receipt for a matching retry and publishes no second record` in `src/harness/delegation/run.test.ts`, which must keep passing. This entry is tracked as a requirement of this subplan.
2. Omitted optional fields stay absent. Admission still omits every optional field the caller did not supply from the normalized launch. The regression to guard against is `events` appearing on a normalized launch that never set it. Pinned by `admits a command with no context and omits every absent optional field` in `src/harness/delegation/run.test.ts`, which must keep passing. This entry is tracked as a requirement of this subplan.

## Assumptions

1. `src/harness/delegation/tool.ts:59` `function readLaunch(args: Args): HarnessRequest | ArgsRefusal` type-checks optional launch fields and copies only supplied ones; `src/harness/delegation/tool.ts:43` `launch: 'launch requires a harness name, a nonblank command, and typed optional fields.'` is the refusal text.
2. `src/harness/delegation/admission.ts:13` `export type LaunchRequest` and `src/harness/delegation/admission.ts:26` `export type NormalizedLaunch` enumerate the launch fields; `src/harness/delegation/admission.ts:139` `function normalizeLaunch` copies only supplied optional fields.
3. `src/harness/delegation/admission.ts:156` `export function admitLaunch` is the pure check that runs before any record exists; a refusal there records no retry entry.
4. `src/harness/delegation/run-retry.ts:36` `export function launchFingerprint` returns the canonical JSON of the normalized launch, so any field `normalizeLaunch` keeps changes the retry key.
5. `src/mcp/tools.ts:73` `export const harnessInputSchema = z.object({` declares each field leniently, and `src/mcp/lenient.ts:3` `export const lenient = <T extends z.ZodType>(branch: T) => z.union([branch, z.unknown()]);` makes a non-boolean reach the tool's own checks rather than the schema.
6. `src/harness/delegation/tool.ts:65` `if (args.timeoutMs !== undefined && typeof args.timeoutMs !== 'number') return invalidArgs(HARNESS_ERROR.launch);` is the numeric-field precedent for the new boolean check.
7. `src/harness/delegation/tool.ts:24` 'launch starts a child from harness, command, and optional context, model, effort, memoryId, timeoutMs, and requestId.' is the launch line to replace.
8. `src/mcp/handler.test.ts:452` `expect(Object.keys(harnessInputSchema.shape)).toEqual([` pins the advertised field list; that list must gain `events` in this work unit.
9. `src/harness/delegation/refusals.ts:35` `export function refusal` adds a reason only when the call site supplies one, and `src/harness/delegation/refusals.ts:44` `export function refusalText` returns the bare message otherwise, so `invalidLaunch()` without a reason yields exactly `Invalid harness request.`

## Existing functionality

1. The optional launch fields `timeoutMs` and `requestId` are the precedent for a new optional field: typed in `readLaunch` at `src/harness/delegation/tool.ts:65`, checked in admission at `src/harness/delegation/admission.ts:88` `function checkTimeout`, and declared in the schema at `src/mcp/tools.ts:83`.
2. `invalidLaunch` at `src/harness/delegation/admission.ts:56` `export function invalidLaunch` builds the `invalid_request` refusal used by every admission check, so the new check reuses it.
3. `projectLaunchReceipt` at `src/harness/delegation/tool.ts:122` `export function projectLaunchReceipt` already shapes the launch receipt, so no receipt projection changes for the new field.
4. The refusal envelope and its fixed text are built by `src/harness/delegation/refusals.ts:44` `export function refusalText`, reached through `invalidArgs` at `src/harness/delegation/tool.ts:55` `function invalidArgs` and through `invalidLaunch` at `src/harness/delegation/admission.ts:56` `export function invalidLaunch`.

## Implementation steps

1. In `src/mcp/tools.ts`, add `events` to `harnessInputSchema` immediately after `requestId`, as `lenient(z.boolean()).optional()` with the exact description from requirement 5. Do not use a Zod default. In `src/mcp/handler.test.ts`, insert `events` into the pinned `Object.keys(harnessInputSchema.shape)` list immediately after `requestId` and before `runId`, and extend the existing launch round-trip to parse `events: true` and `events: false`. The schema now advertises the field but no run behavior changes. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/tool.ts`, extend `readLaunch` with a check that a present `events` is a boolean, refusing with `invalidArgs(HARNESS_ERROR.launch)` otherwise, and copy a supplied boolean into the `LaunchRequest` using the same conditional-spread pattern as `timeoutMs`. Replace the launch line in `HARNESS_DESCRIPTION` with requirement 6's exact text. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/admission.ts`, add `events?: boolean` to `LaunchRequest` and `NormalizedLaunch`, add a `checkEvents` function beside `checkRequestId` that returns `invalidLaunch()` with no reason for a present non-boolean, place it in the `admitLaunch` refusal chain immediately after `checkRequestId` and before `checkModel`, and have `normalizeLaunch` copy `events` only when it is `false`. Leave `src/harness/delegation/run-retry.ts` and `src/harness/delegation/run-service.ts` unchanged: both consume the normalized launch as they do today. Build: `$janissary/scripts/run.mjs check-diff`.

   Observable example: `{"action":"launch","harness":"claude","command":"go","events":"no"}` returns the error result `Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.` and leaves the caller's run list empty.

## Tests

- `src/harness/delegation/run.test.ts`, `launch admission`: `admitLaunch` keeps `events: false` on the normalized launch, drops `events: true`, and refuses a non-boolean `events` as `invalid_request` with the bare `Invalid harness request.` text (requirements 4, 3).
- `src/harness/delegation/run.test.ts`, `run service launch and retries`: a `RunService.launch` with `events: "false"` returns the bare `invalid_request` refusal, publishes no record, never calls `startRun`, and a later valid launch under the same `requestId` starts a run rather than a `request_conflict`, following `refuses an invalid launch before a record exists or a workspace request is made` (requirement 3).
- `src/harness/delegation/run.test.ts`, `run service launch and retries`: a retry that adds `events: true` to an omitted original returns the original receipt and publishes no second record; a retry that changes to `events: false` is a `request_conflict` (requirement 4).
- `src/harness/delegation/run.test.ts`, `launch admission`: the existing `admits a command with no context and omits every absent optional field` assertion keeps holding with `events` added to the type (preserved behavior 2).
- `src/harness/delegation/run.test.ts`, `run service launch and retries`: the existing `returns the original receipt for a matching retry and publishes no second record` assertion keeps holding (preserved behavior 1).
- `src/mcp/handler.test.ts`: extend the pinned `harnessInputSchema.shape` key list with `events` after `requestId`; add `events: true` and `events: false` to the existing launch round-trip; add launch rows with `events` set to `"false"`, `0`, and `null` to the existing `refuses %s` table, asserting `definition.validate` returns an `error`, and one assertion that the error text equals the exact generic launch text; assert `definition.validate` passes `events: false` through on the launch and that `definition.description` contains requirement 6's launch line (requirements 1, 2, 5, 6).
- `src/mcp/handler.test.ts`: assert requirement 5's description text through the advertised JSON schema the same test already builds with `z.toJSONSchema(harnessInputSchema)`, and assert `events` is absent from the parsed result of a `list` and a `status` call so no default is injected (requirement 7).

## Out of scope

- Any change to event recording, event delivery, or the per-run record. An `events: false` launch still emits its events at this checkpoint; silencing is the next subplan.
- Spec edits, which the third subplan owns.
- Turning events off globally, per caller, or for a live run; terminal-only mode; exposing the field anywhere other than the MCP `harness` tool's `launch` action.
- A server-instructions hint about the field.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step.

Manual check in a scratch instance (`ai/tasks/workspace/start-application.md`): call `harness` with `{"action":"launch","harness":"claude","command":"go","events":"no"}` and confirm the exact error text from requirement 2 and an unchanged run list. Then launch with `events: false`, `events: true`, and with `events` omitted, each under the same `requestId`, and confirm the three calls return one receipt and no `request_conflict`. A visible failure is the wrong refusal text, a second run, or a `request_conflict` between an omitted field and an explicit `true`.
