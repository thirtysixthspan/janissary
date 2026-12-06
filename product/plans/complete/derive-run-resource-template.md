# Derive the run resource URI template from the run link builder

**Complexity: 3/10** — ~3 added production lines across 2 files, 5 requirements and 5 existing test scenarios, no new units (p=4.28).

## Goal

The MCP run resource and the terminal result's run link describe the same URI, but they are currently written twice: `RUN_RESOURCE_TEMPLATE` in `src/mcp/handler.ts` spells `harness://runs/{runId}` by hand while `runLink` in `src/harness/delegation/run-status.ts` mints `harness://runs/<runId>` for every projected result. This repair makes the resource template a derivation of `runLink` and makes the manager HTTP tests build their read URIs from the same builder, so a future change to the link format cannot leave the registered resource behind.

## Requirements

1. The run resource's URI template is derived from the run-link builder: `RUN_RESOURCE_TEMPLATE` is exported from the module that owns `runLink` and is defined as `runLink('{runId}')`, so the scheme and path are written in exactly one place. (From: "Derive the run resource's URI template from the one run-link builder so the registered resource cannot drift from the links the tool mints.")
2. The MCP handler registers the resource with that imported template and declares no URI template of its own.
3. The run resource's read URIs in the manager HTTP tests are built with `runLink(...)`, so a stale test copy cannot hide a drift in the format.
4. No behavior change: the registered resource still matches `harness://runs/<runId>`, the snapshot JSON text is identical to the result action's, and every refusal still reads exactly `REFUSAL_MESSAGES.run_not_found`.
5. The existing resource cases keep passing: the settled snapshot, the read after the child tab closes, the refusal after the caller session ends, the foreign-versus-missing refusal, and the bearer and origin rules.

## Design decisions

- Keep the template in `run-status.ts` beside `runLink` rather than in `handler.ts`: the entry asks for one owner of the format, and `runLink` already owns it.
- Define it as `runLink('{runId}')` rather than a second string literal, so no future edit to `runLink` can leave the template behind.
- Accept the new dependency from `src/mcp/handler.ts` on `src/harness/delegation/run-status.ts`: it imports one constant from a leaf-side module (`run-status.ts` imports only `run-record.ts`, which has no imports), so it introduces no cycle.
- Do not add a tautological test asserting `RUN_RESOURCE_TEMPLATE === runLink('{runId}')`; the derivation makes drift impossible by construction, and the existing resource cases already pin the behavior.

## Preserved behavior

1. The registered resource still matches `harness://runs/<runId>` reads. Regression: a template that no longer matches the link format would make reads fail as not found. Representative test: `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts`.
2. Refusal text is unchanged. Representative test: `returns the same run_not_found text for another session as for a missing run`.
3. The snapshot response keeps its `application/json` mime type and the exact result-action text. Representative test: `serves the run resource with exactly the result action JSON for a settled run`.
4. The resource keeps obeying the bearer and origin rules. Representative test: `applies the existing bearer and origin rules to the run resource`.

## Assumptions

1. `src/harness/delegation/run-status.ts:19` declares `export function runLink(runId: string): string` returning `` `harness://runs/${runId}` ``.
2. `src/mcp/handler.ts:30` declares `const RUN_RESOURCE_TEMPLATE = 'harness://runs/{runId}';` and nothing else in the file spells the URI.
3. `src/mcp/handler.ts:39` passes `RUN_RESOURCE_TEMPLATE` to `new ResourceTemplate(...)`, which expands `{runId}`.
4. `src/mcp/manager-http.test.ts:632` uses `` `harness://runs/${runId}` `` as a read URI, while line 639 uses the same text as the expected `runLink` field of the parsed snapshot; both should come from `runLink`.

## Existing functionality

1. `runLink` at `src/harness/delegation/run-status.ts:19` already mints the format for every terminal projection (`run-status.ts:39`) and for the tool projection (`src/harness/delegation/tool.ts:141`), so it is the natural single owner.
2. `ResourceTemplate` from `@modelcontextprotocol/server` already expands the `{runId}` placeholder at `src/mcp/handler.ts:39`; the template only needs to keep the same shape.
3. `src/mcp/manager-http.test.ts` already imports from `../harness/delegation/` (`refusals.js` at line 15, `tool.js` at line 16), so importing `runLink` follows the existing pattern.

## Implementation steps

1. In `src/harness/delegation/run-status.ts`, add `export const RUN_RESOURCE_TEMPLATE = runLink('{runId}');` directly after `runLink`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/handler.ts`, import `RUN_RESOURCE_TEMPLATE` from `../harness/delegation/run-status.js` and delete the local constant at line 30; `registerRunResource` keeps passing it to `ResourceTemplate`. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/mcp/manager-http.test.ts`, import `runLink` from `../harness/delegation/run-status.js` and replace each hand-written read URI (`harness://runs/${runId}`, `harness://runs/missing`, `harness://runs/run-1`) with `runLink(...)`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- File: `src/mcp/manager-http.test.ts`. No new cases are needed: every existing resource case now builds its URI from `runLink`, covering requirement 3, and the snapshot, refusal, mime type, and bearer rules cover requirements 4 and 5.
- `npm --silent run check:diff -- --quiet` must pass.

## Out of scope

- Changing the URI scheme or path, or adding resource listing (`list: undefined` stays).
- The run-link expectations in `src/mcp/handler.test.ts` and `src/harness/delegation/run.test.ts`: they assert the tool's link value, not the resource template.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then search `src/mcp/handler.ts` and `src/mcp/manager-http.test.ts` for the literal `harness://runs`: no occurrence should remain, and the resource test cases should still pass. A leftover occurrence means the hand-written copy survived; a failing resource case means the derived template no longer matches the link format.
