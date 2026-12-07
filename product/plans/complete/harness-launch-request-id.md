# Expose `requestId` on the harness launch action

**Complexity: 2/10** — ~2 added production lines across 2 files, 6 requirements and 3 test scenarios, no new units (p=4.17)

## Goal

The retry contract for delegated launches is implemented and documented: `RunService.launch` looks a request ID up in `RunRetryIndex` before publishing a run, returns the original receipt for a matching retry, and refuses changed arguments with `request_conflict`. But the MCP `harness` tool never lets a caller reach it: `harnessInputSchema` has no `requestId` field, so the SDK's schema validation strips it, and `readLaunch` would drop it even if it arrived. Expose the field end to end so the documented idempotent retry and conflict behavior is actually reachable from the tool, without changing any existing launch field or the service's retry semantics.

## Requirements

1. The `harness` tool's `launch` schema accepts an optional string `requestId` and advertises it beside the other launch fields; every existing launch field keeps its name, order, type, and description.
2. A launch call carrying `requestId` delivers it in the `LaunchRequest` that reaches admission and `RunService`.
3. Two launches from the same caller session with the same `requestId` and identical arguments answer with the first launch's receipt and leave exactly one run recorded.
4. A launch with the same `requestId` but different arguments is refused with `request_conflict` and the reason `The same requestId was used with different launch arguments.`, leaving exactly one run recorded.
5. A blank `requestId` is refused as `invalid_request` with `requestId must not be blank.`, creating no run, which is admission's existing behavior.
6. `product/specs/mcp-server.md` documents `requestId` among the launch fields and states its retry and conflict meaning.

## Design decisions

- Pass `requestId` through `readLaunch` into `LaunchRequest` and let admission and `RunService` own validation and deduplication. The tool layer gains plumbing only, no retry logic of its own.
- Type-check `requestId` with the other string launch fields in `readLaunch`, so a non-string is the same `invalid_request` as the rest, while a blank string is left to admission's specific `requestId must not be blank.` reason.
- Append the field after `timeoutMs` in the schema, grouping launch-only fields together before `runId`, and update the exact-shape assertion that pins the order.
- Extend the launch sentence in `HARNESS_DESCRIPTION` to name `requestId`, so the prose description matches the schema.
- Keep the retry key as the caller's live incarnation plus the request ID. No label-based fallback is added.

## Preserved behavior

1. A launch without `requestId` starts a new run every time. Representative test: `src/harness/delegation/run.test.ts` "starts a distinct run for each launch without a request key" must keep passing.
2. Existing launch validation is unchanged: an unknown harness, a blank command, a malformed memory ID, and an out-of-range timeout keep their refusals. Representative tests: `src/mcp/handler.test.ts` "refuses each harness path with its documented message and the error flag" and "refuses %s" must keep passing.
3. Retry entries stay scoped to the caller's live incarnation, so a reused label in a new session starts empty. Representative test: `src/harness/delegation/run.test.ts` "starts a distinct run for the same request key in a different caller session" must keep passing.
4. The nine advertised actions and every other schema field are unchanged. Representative test: `src/mcp/handler.test.ts` "advertises exactly the nine actions and the documented fields" must keep passing once its expected key list includes `requestId`.

## Assumptions

1. `src/mcp/tools.ts:73` `export const harnessInputSchema = z.object({` is the schema the MCP SDK validates `harness` calls against, so an undeclared key is stripped before `validateHarnessArgs` runs.
2. `src/harness/delegation/tool.ts:58` `function readLaunch(args: Args): HarnessRequest | ArgsRefusal` builds the `LaunchRequest`, and `src/harness/delegation/tool.ts:60` `const strings = ['context', 'model', 'effort', 'memoryId'] as const;` is the string type-check list it uses.
3. `src/harness/delegation/admission.ts:21` `requestId?: string;` is already part of `LaunchRequest`, and `src/harness/delegation/admission.ts:94` `function checkRequestId` already refuses a blank one and normalizes it at line 148.
4. `src/harness/delegation/run-service.ts:96` `launch(caller: RunCaller, request: LaunchRequest, options: RunLaunchOptions = {}): LaunchOutcome` already looks up the retry index at line 101 and records the receipt at line 120.
5. `src/harness/delegation/run-retry.ts:46` `lookup(caller: RunCaller, requestId: string, fingerprint: LaunchFingerprint): RetryLookup | undefined` returns the stored entry or the `request_conflict` refusal.
6. `product/specs/harness.md:482` already documents the retry contract, and `product/specs/mcp-server.md:65` lists the launch fields the tool reads.
7. `src/mcp/handler.test.ts:444` asserts `Object.keys(harnessInputSchema.shape)` exactly, so the new field must be added there in schema order.

## Existing functionality

1. `src/harness/delegation/run-retry.ts:43` `export class RunRetryIndex` already keys entries by caller incarnation plus request ID, stores the receipt with a canonical fingerprint, and answers a mismatch with `request_conflict`; nothing there needs to change.
2. `src/harness/delegation/run-service.ts:96` `launch` already performs the lookup before publishing and the record after, so a passed-through `requestId` reaches working behavior.
3. `src/harness/delegation/admission.ts:156` `admitLaunch` already validates and normalizes `requestId`, so the tool only has to carry it.
4. `src/mcp/handler.test.ts:401` `function harnessService(): RunService` already builds a deterministic service (`NOW`, `run-1`) that the new handler-level cases can reuse.

## Implementation steps

1. In `src/mcp/tools.ts`, add `requestId: z.string().optional().describe('For launch, the caller request id: a retry with the same arguments returns the original receipt, while different arguments under the same id are refused as request_conflict.')` to `harnessInputSchema` after `timeoutMs` and before `runId`. Leave every other field line untouched. Build command: `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`).
2. In `src/harness/delegation/tool.ts`, add `'requestId'` to the `strings` list in `readLaunch`, spread `...(args.requestId !== undefined && { requestId: args.requestId as string })` into the returned `launch` object beside `timeoutMs`, and add `requestId` to the optional launch fields named by `HARNESS_DESCRIPTION`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/mcp-server.md` §The `harness` tool, add `requestId` to the sentence listing what `launch` reads and describe it in the schema sentence as the caller request ID that makes a matching retry return the original receipt while changed arguments under the same ID are a `request_conflict`. Keep the rest of the paragraph byte-for-byte unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `src/mcp/handler.test.ts`, add `requestId` to the exact shape list and the launch parse assertion in "advertises exactly the nine actions and the documented fields", then add two cases after "returns the launch receipt as structured content and the same JSON text": a matching retry with the same request ID and arguments returns the same receipt with one recorded run, and changed arguments under the same request ID are refused with `request_conflict` plus its reason and still leave one run. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Follow [Testing practices](../../../ai/guidelines/testing-practices.md). All new tests live in `src/mcp/handler.test.ts`, at the MCP tool boundary:

1. Updated existing case "advertises exactly the nine actions and the documented fields": `requestId` appears in the exact schema shape and is retained by `harnessInputSchema.parse`.
2. New case "passes a request id through so a matching retry returns the original receipt and starts no second run": launch twice with identical arguments including `requestId`, expect the same projected receipt both times, and expect `list` to hold one run.
3. New case "refuses changed launch arguments under the same request id as request_conflict": launch with `requestId` and one command, launch again with the same `requestId` and a different command, expect the `request_conflict` refusal text with the error flag, and expect `list` to hold one run.

The existing service-level retry tests in `src/harness/delegation/run.test.ts` keep covering the fingerprint and per-incarnation behavior and are not duplicated here.

## Out of scope

- Changing retry semantics, `RunService`, `RunRetryIndex`, or admission's `requestId` validation.
- Editing `product/specs/harness.md`, which already documents the retry contract.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Other entries in `product/backlog/pull-request.md`.
- Remote-specific or UI changes beyond the shared tool schema and executor.

## Verification

Run `npm --silent run check:diff -- --quiet`. Then read `product/specs/mcp-server.md` §The `harness` tool beside `src/mcp/tools.ts` and `src/harness/delegation/tool.ts`: every launch field the spec names must exist in `harnessInputSchema`, and `requestId` must be validated as a string and passed into `LaunchRequest`. The change is incomplete if the schema strips `requestId`, if `readLaunch` drops it, or if a matching retry creates a second run.
