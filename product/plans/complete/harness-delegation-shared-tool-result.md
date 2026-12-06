# refactor(delegation): share the harness tool result envelope

**Complexity: 3/10** — ~12 added lines, 2 files, 6 requirements (p=4.61)

## Goal

The dispatch split left `refusalResult` and `projection` declared twice in the harness tool: once in `src/harness/delegation/tool.ts` for the launch and list halves, and once verbatim in `src/harness/delegation/run-action.ts` for the run-addressed half. The two copies build every harness reply, so a change to one copy silently makes refusals or projections disagree between the halves. This plan removes the duplication by moving both helpers into one small module in the same directory and importing them from both callers, with no behavior change.

## Requirements

1. `refusalResult` and `projection` are declared exactly once, in a focused module under `src/harness/delegation/`, and both `tool.ts` and `run-action.ts` import them from it. Quoted from the entry: "Move refusalResult and projection out of src/harness/delegation/tool.ts and src/harness/delegation/run-action.ts into one small module in the same directory".
2. The refusal envelope stays identical: `{ text: refusalText(value), isError: true }`, with no `structuredContent` key.
3. The projection envelope stays identical: `{ text: JSON.stringify(value), isError: false, structuredContent: value }`, so the MCP structured content and the JSON text carry the same value.
4. `tool.ts` gains no new dependency on `run-action.ts` beyond the dispatch it already imports. Quoted from the entry: "tool.ts must not gain a new dependency on run-action.ts beyond the dispatch it already uses".
5. Launch receipt, status, result, acknowledgement, and completion replies are byte-identical to today's. Quoted from the entry: "Change no behavior: the launch receipt, status, result, acknowledgement, and completion projections must stay identical".
6. The harness cases in `src/mcp/handler.test.ts` keep passing untouched, and the delegation suite in `src/harness/delegation/run.test.ts` keeps passing.

## Design decisions

- The shared module is `src/harness/delegation/tool-result.ts`, the name the entry suggests. It owns only the two envelope helpers and their imports, so it stays a cohesive leaf module with no dependency on either half of the tool.
- The helpers keep their current names and signatures. Renaming them would touch every call site for no behavioral gain and would widen the diff beyond the duplication being removed.
- `tool-result.ts` imports `ToolResult` from `../../mcp/tools.js` and `refusalText`/`Refusal` from `./refusals.js`, following the existing NodeNext `.js` import convention for `src/`.
- `tool.ts` keeps its `refusal` and `refusalText` imports because argument validation and identity refusal still build refusals there; `run-action.ts` narrows its refusals import to `refusal` once `refusalResult` moves out.

## Preserved behavior

1. A refused harness call still answers with the refusal text and the error flag, and no structured content. The regression that must never occur is a refusal that loses its error flag or gains a structured payload. Representative existing test: `src/mcp/handler.test.ts` "refuses each harness path with its documented message and the error flag".
2. A successful projection still carries the same value as the JSON text and as the MCP structured content, including the terminal result's answer and `harness://runs/<runId>` link. The regression that must never occur is text and structured content drifting apart. Representative existing test: `src/mcp/handler.test.ts` result test asserting `{ runId, status, answer, runLink }`.
3. A launch still returns the receipt projection `{ runId, status }`. The regression that must never occur is a changed launch receipt shape. Representative existing test: `src/mcp/handler.test.ts` launch receipt case.
4. Run-addressed actions (status, result, acknowledgement, complete) still project through `projectRunStatus`, `projectRunResult`, and `projectHarnessAcknowledgement`. The regression that must never occur is a run-addressed reply changing shape. Representative existing test: `src/harness/delegation/run.test.ts` run records and settlement projection test.

## Assumptions

1. `src/harness/delegation/tool.ts:146-152` declares `function refusalResult(value: Refusal): ToolResult` and `function projection(value: Record<string, unknown>): ToolResult`.
2. `src/harness/delegation/run-action.ts:34-40` declares the same two functions verbatim.
3. `src/mcp/tools.ts:25` defines `export type ToolResult = { text: string; isError: boolean; structuredContent?: Record<string, unknown> }`.
4. `src/harness/delegation/refusals.ts:43-45` owns `export function refusalText(value: Refusal): string`.
5. `tool.ts` already imports `runActionResult` from `./run-action.js` at line 4, so the dispatch dependency already exists and must not grow.

## Existing functionality

1. `src/harness/delegation/refusals.ts` already owns the refusal text rendering; the shared envelope reuses `refusalText` rather than re-deriving it.
2. `src/harness/delegation/run-status.ts` already owns the status and result projections; the shared envelope only wraps their output, so no projection logic moves.
3. `src/harness/delegation/run.test.ts` and `src/mcp/handler.test.ts` already exercise both halves of the tool end to end, so they are the regression net for this move.

## Implementation steps

1. Create `src/harness/delegation/tool-result.ts` with the two exported helpers, importing `ToolResult` from `../../mcp/tools.js` and `refusalText`/`Refusal` from `./refusals.js`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/tool.ts`, delete the local `refusalResult` and `projection`, import both from `./tool-result.js`, drop the now-unused `Refusal` type import, and keep `refusal`/`refusalText` for validation and identity refusal. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/run-action.ts`, delete the local copies, import both from `./tool-result.js`, and narrow the refusals import to `refusal`. Checkpoint: `$janissary/scripts/run.mjs check-diff`; the full harness and delegation suites must pass untouched.

## Tests

No new tests. This is a pure refactor with no behavior change, so the existing suites are the verification: `src/mcp/handler.test.ts` covers both envelopes at the MCP boundary and `src/harness/delegation/run.test.ts` covers the run-addressed projections. Per testing practices, the baseline is green before the move and the same suites must stay green after it; the proposal explicitly requires the handler harness cases to keep passing untouched.

## Out of scope

- Any change to refusal codes, messages, or reasons.
- Any change to the projected status, result, receipt, or acknowledgement shapes.
- Renaming or restructuring the other helpers in either half of the tool.
- Moving `projectHarnessAcknowledgement` or any projection logic out of `run-action.ts` or `run-status.ts`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run the harness and delegation tests directly (`npx vitest run src/mcp/handler.test.ts src/harness/delegation/run.test.ts --project server`) and confirm they pass untouched. Finally grep `src/harness/delegation` for `function refusalResult` and `function projection` and confirm exactly one declaration of each, both in `tool-result.ts`, with `tool.ts` and `run-action.ts` importing them.
