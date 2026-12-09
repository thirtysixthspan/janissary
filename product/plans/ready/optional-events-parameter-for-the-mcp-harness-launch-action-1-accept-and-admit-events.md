# Accept and admit an optional events field on harness launch

**Complexity: 5/10** — ~18 production lines across 3 files, 7 requirements and 18 scenarios (p=5.38)

Source plan: `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md`. Earlier subplans: none.

## Goal

Add `events` to the MCP `harness` tool's `launch` input, validate and copy it at the tool boundary, and carry it through admission into the normalized launch so the retry key treats an omitted `events` and an explicit `true` as the same request. This subplan accepts and admits the field but does not act on it: the event stream stays exactly as it is today. The behavior change that silences events belongs to `optional-events-parameter-for-the-mcp-harness-launch-action-2-silence-opted-out-runs.md`.

## Requirements

1. The `harness` tool's `launch` action accepts an optional boolean `events`, declared in `harnessInputSchema` as a lenient optional boolean whose description is exactly `For launch, whether the run writes started, blocked, resumed, progress, and terminal event prompts into your terminal. Defaults to true; pass false when you will read the outcome with result or status.` (source requirements 1 and 15).
2. A launch that omits `events` or passes `events: true` is admitted with every supplied field intact (source requirement 2, shared with `optional-events-parameter-for-the-mcp-harness-launch-action-2-silence-opted-out-runs.md`, which owns the event-stream half of that requirement).
3. A present non-boolean `events` (for example `"false"`, `0`, or `null`) is refused as `invalid_request`. Through the MCP tool the refusal text is exactly `Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.`; through a direct `admitLaunch` call that bypasses the tool it is a bare `Invalid harness request.` refusal with no reason (source requirement 8).
4. A launch refused for a non-boolean `events` creates no run, starts no child, requests no workspace, and records no retry entry, so a later valid launch under the same `requestId` starts a run instead of returning `request_conflict` (source requirement 8, edge case).
5. `normalizeLaunch` keeps `events` only when it is `false` and drops an explicit `true`, so `launchFingerprint` hashes an omitted `events` and `events: true` identically and every fingerprint from a caller that never passes the field stays as it is today (source requirement 14; design decision in the source plan).
6. Under the same `requestId`, a retry that adds `events: true` to an originally omitted launch returns the original receipt and publishes no second record, while a retry that changes between omitted or `true` and `false` is refused as `request_conflict` (source requirement 14).
7. The `launch` line of `HARNESS_DESCRIPTION` reads exactly `launch starts a child from harness, command, and optional context, model, effort, memoryId, timeoutMs, requestId, and events.` (source requirement 16).

## Design decisions

- Change `LaunchRequest`, `readLaunch`, `harnessInputSchema`, and `HARNESS_DESCRIPTION` in this one subplan. `HarnessRequest['launch']` is a `LaunchRequest`, so a tool that copies `events` into the launch object cannot compile until the type carries the field too. No later work unit may be left to fix a compile error.
- Declare the schema field as `lenient(z.boolean()).optional()` next to `requestId`, with the default stated in its description. Never use zod's `.default(true)`: Zod 4 applies a default on parse, which would inject `events: true` into every `harness` call including `list` and `status` and hide whether the caller supplied it. JSON Schema's `default` is only an annotation.
- Validate the field in `readLaunch` with the same `HARNESS_ERROR.launch` refusal the other optional fields use, and in `admitLaunch` with `invalidLaunch()` called without a reason. Keep `events` out of the `strings` array at `src/harness/delegation/tool.ts:61`, because it is a boolean and belongs beside the `timeoutMs` check at `:65`. Put the admission check after `checkRequestId` in the first-refusal chain at `src/harness/delegation/admission.ts:160`–`:168`, before the model and effort checks. `invalidLaunch` builds `refusal('invalid_request', reason)` at `src/harness/delegation/refusals.ts:35`, and `refusal` drops an absent reason, so the admission path gets the fixed default message while the MCP path keeps the longer settled text.
- Keep `events` only when `false` in `normalizeLaunch` and let `launchFingerprint` hash the normalized launch unchanged. `canonicalJson` at `src/harness/delegation/run-retry.ts:25` filters undefined values and sorts keys, so a dropped `true` leaves legacy fingerprints byte-for-byte intact.
- Leave the run record, event queue, event drain, and status projections untouched. Nothing in this subplan reads `launch.events` outside admission, so no existing test beyond the pinned schema key list changes meaning.
- Use the exact strings from requirements 1, 3, and 7. They are settled answers, not wording to paraphrase.

## Preserved behavior

1. Retry with unchanged arguments still returns the original receipt and publishes no second record. The regression to guard against is a default launch whose fingerprint changes between attempts because a new field was added to the normalized launch. Pinned by `returns the original receipt for a matching retry and publishes no second record` in `src/harness/delegation/run.test.ts`.
2. Omitted optional fields stay absent from the normalized launch. The regression to guard against is `events` appearing on a normalized launch whose caller never set it. Pinned by `admits a command with no context and omits every absent optional field` in `src/harness/delegation/run.test.ts`, which asserts the launch keys are exactly `['harness', 'command']`.

## Assumptions

1. `readLaunch` at `src/harness/delegation/tool.ts:59` checks each optional field's type and copies only supplied fields; `HARNESS_ERROR.launch` at `:43` is `'launch requires a harness name, a nonblank command, and typed optional fields.'`
2. `LaunchRequest` at `src/harness/delegation/admission.ts:13`, `NormalizedLaunch` at `:26`, `normalizeLaunch` at `:139`, `admitLaunch` at `:156`, and `invalidLaunch` at `:56` are the admission surface; `normalizeLaunch` spreads optional fields only when they are not undefined at `:143`–`:148`.
3. `launchFingerprint` at `src/harness/delegation/run-retry.ts:36` calls `canonicalJson` at `:25`, which drops undefined values and sorts keys; `RunService.launch` at `src/harness/delegation/run-service.ts:94` fingerprints the admitted launch before publishing a record at `:106`.
4. `harnessInputSchema` is at `src/mcp/tools.ts:73` and `lenient` at `src/mcp/lenient.ts:3`; the tool definition wires `validateHarnessArgs` and the schema at `src/mcp/tools.ts:158`–`:159`.
5. `HARNESS_DESCRIPTION` is at `src/harness/delegation/tool.ts:21` with the current launch line at `:24`; `validateHarnessArgs` at `:104` routes `launch` to `readLaunch` at `:109`.
6. `src/mcp/handler.test.ts:452` pins `Object.keys(harnessInputSchema.shape)`, `:444` builds the advertised schema with `z.toJSONSchema(harnessInputSchema)`, and `:468`–`:482` holds the `refuses %s` table that `definition.validate` feeds. The only other production caller of `validateHarnessArgs` is the tool definition at `src/mcp/tools.ts:159`; `src/mcp/manager-close.integration.test.ts:38` calls it with a launch that supplies no optional fields, so it stays green.
7. The counted-line budgets are `src/mcp/tools.ts` 150, `src/harness/delegation/tool.ts` 143, and `src/harness/delegation/admission.ts` 132 against the 200-line `max-lines` rule at `eslint.config.mjs:62`, so the additions fit without extraction. No new import is needed, so the `.js` import rule in `ai/guidelines/imports-and-barrel-files.md` is untouched.

## Existing functionality

1. `timeoutMs` and `requestId` are the precedent for a new optional launch field: typed in `readLaunch` (`src/harness/delegation/tool.ts:65`), carried by `normalizeLaunch` (`src/harness/delegation/admission.ts:147`), and declared in the schema (`src/mcp/tools.ts:83`).
2. `invalidLaunch` at `src/harness/delegation/admission.ts:56` is the pure admission refusal helper, and `refusal`/`refusalText` at `src/harness/delegation/refusals.ts:35` and `:44` produce the exact messages the tool advertises.
3. The `refuses %s` table in `src/mcp/handler.test.ts:468` is the place to pin a wrong-type optional field without adding a new test harness.
4. `HarnessRequest['launch']` at `src/harness/delegation/tool.ts:33` and `createHarnessExecutor` at `:149` pass the validated launch straight into `RunService.launch`, so no executor change is needed once the type carries `events`.

## Implementation steps

1. Add `events` to `harnessInputSchema` in `src/mcp/tools.ts` immediately after `requestId`, as `lenient(z.boolean()).optional()` with the description from requirement 1 and no `.default(true)`. In the same step extend the pinned key list and the two `harnessInputSchema.parse` round trips in `src/mcp/handler.test.ts`, and assert requirement 1's description on the advertised schema that test already builds with `z.toJSONSchema`. The tool still drops the field at validation, so no behavior changes. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit.
2. Change `HARNESS_DESCRIPTION`'s launch line in `src/harness/delegation/tool.ts` to requirement 7's text. In `readLaunch`, give `events` its own boolean type check, in the shape of the existing `timeoutMs` check at `:65`, and refuse with `HARNESS_ERROR.launch`; do not add `events` to the string-field array at `:61`. Copy a supplied boolean into the launch object. Add `events?: boolean` to `LaunchRequest` in `src/harness/delegation/admission.ts` in this same step so the copied field typechecks. Update `src/mcp/handler.test.ts`: add the `"false"`, `0`, and `null` rows to the `refuses %s` table, assert the exact requirement 3 error text once, assert `definition.validate` passes `events: false` through on a launch, and assert the exact requirement 7 launch line in `definition.description`. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit.
3. In `src/harness/delegation/admission.ts`, add `events?: boolean` to `NormalizedLaunch`, add a boolean check to `admitLaunch`'s first-refusal chain that calls `invalidLaunch()` with no reason, and have `normalizeLaunch` spread `events` only when it is `false`. In `src/harness/delegation/run.test.ts`, extend the `launch admission` tests for false, true, and non-boolean values, and add the `RunService.launch` refusal test (no record, no `startRun`, no retry entry, later valid launch with the same `requestId` works) plus the two retry tests from requirement 6. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit.

Observable example for step 2: `{"action":"launch","harness":"claude","command":"go","events":"no"}` returns the error result `Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.`

## Tests

- `src/mcp/handler.test.ts`: extend the pinned `harnessInputSchema.shape` key list with `events`; parse a launch with `events: true` and one with `events: false`; read requirement 1's description from the `z.toJSONSchema(harnessInputSchema)` result (requirements 1 and 15).
- `src/mcp/handler.test.ts`: add launch rows with `events` set to `"false"`, `0`, and `null` to the existing `refuses %s` table, assert `definition.validate` returns an `error` for each, and assert the error text from requirement 3 (requirement 8).
- `src/mcp/handler.test.ts`: assert `definition.validate` passes `events: false` through on a launch and that `definition.description` contains requirement 7's launch line (requirements 1 and 16).
- `src/harness/delegation/run.test.ts`, `launch admission`: `admitLaunch` keeps `events: false`, drops `events: true`, and refuses a non-boolean with an `invalid_request` refusal whose message is the fixed default (requirements 1 and 8).
- `src/harness/delegation/run.test.ts`, `run service launch and retries`: a `RunService.launch` with `events: "false"` returns the `invalid_request` refusal, publishes no record, never calls `startRun`, and records no retry entry, so a later valid launch under the same `requestId` starts a run (requirement 8).
- `src/harness/delegation/run.test.ts`, `run service launch and retries`: adding `events: true` to an omitted original returns the original receipt and publishes no second record; changing to `events: false` is a `request_conflict` (requirement 14).
- Preserved behavior `returns the original receipt for a matching retry and publishes no second record` and `admits a command with no context and omits every absent optional field` in `src/harness/delegation/run.test.ts` must keep passing unchanged (preserved behaviors 1 and 2).

## Out of scope

- Recording or delivering fewer events. The field is accepted but not acted on until `optional-events-parameter-for-the-mcp-harness-launch-action-2-silence-opted-out-runs.md`.
- Any change to the run record, event queue, event drain, local or remote launch adapters, settlement, or status projections.
- Spec edits, owned by `optional-events-parameter-for-the-mcp-harness-launch-action-3-update-events-specs.md`.
- Turning events off globally or per caller, a terminal-only mode, toggling a live run, exposing the field on another surface, showing the setting in a snapshot, an `MCP_INSTRUCTIONS` hint, or silencing caller-routed questions.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step; each must be green at its own commit. Then, in a scratch instance started with `ai/tasks/workspace/start-application.md`, call the MCP `harness` tool with `{"action":"launch","harness":"claude","command":"Reply with the word done and call complete.","events":"no"}` and confirm the exact requirement 3 error text, no run ID and no child tab. A second call with `events: false` should return a receipt with a `runId` and a `provisioning` status, and events should still appear as today because this subplan does not silence them. Any wrong-type call that starts a run, and any missing or altered schema line or tool-description line, is a visible failure.
