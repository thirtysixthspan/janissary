# Harness delegation 8: register the `harness` MCP tool and its status projection

**Complexity: 5/10** — ~140 added lines across 4 MCP files, 7 requirements, 8 scenarios (p=5.66).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-1-run-record-settlement.md`, `harness-delegation-2-admission-retries.md`, `harness-delegation-3-cancellation-lifecycle.md`, `harness-delegation-4-deadline-result-wait.md`.

## Goal

One MCP tool, named `harness`, is the whole surface a caller harness uses to start and manage delegated work: nine named actions over one run service. This subplan registers that tool through the existing Zod definition and dispatch route, defines the launch and addressing fields, and builds the single projection that becomes both the structured MCP content and the JSON text result. It does not decide identity or refusals; those are the next two subplans.

## Requirements

1. The `harness` MCP tool advertises `launch`, `list`, `status`, `result`, `send`, `answer`, `cancel`, `progress`, and `complete`. (Source requirement 20.)
2. `launch` accepts `harness`, `context`, `command`, `model`, `effort`, `memoryId`, and `timeoutMs`. Actions that address an existing run use `runId`. (Source requirement 21.)
3. The caller can track a run by ID and retrieve its outcome, through `status` and `result`. (Source requirements 3 and 7.)
4. An empty `list` returns `runs: []`. List entries and `status` share `runId`, `status`, `reason`, `updatedAt`, and `resumeAt` when known. (Source requirement 32.)
5. `result` uses the same status shape and adds the final answer and run link when available. `waitMs` defaults to zero and accepts up to 30,000 milliseconds. (Source requirement 33; the wait itself is in subplan `harness-delegation-4-deadline-result-wait.md`.)
6. The launch receipt carries `runId` and the initial status. Follow-up and progress text use `message`; a clarification uses `questionId` and `answer`; the completed response uses `answer`. The run projection exposes the latest progress and the pending clarification when present. A clarification block event includes the matching `questionId` and question arguments. Each event carries `runId`, `event`, and the corresponding status snapshot. The final answer and `runLink` appear on the terminal event and on `result`. Timestamps are UTC ISO 8601 strings. (Source UI design 6.)
7. The tool returns MCP structured content and a JSON text representation produced from one projection. (Source implementation step 3.)

## Design decisions

- **One tool, one action enum.** The input schema declares `action` as the nine-value enum and the remaining fields as optional. Each action's required fields are checked by the tool's own validator, which returns the shared refusal shape rather than throwing. An unknown action is an `invalid_request`.

- **The tool name and the launch field are different things.** `harness` names the MCP tool, and `harness` is also the `launch` field naming the child's harness type. The field is required only for `launch`, validated against `HARNESS_COMMANDS`, and never read as the tool's own identity.

- **`launch` is the only action that takes launch fields.** `harness`, `context`, `command`, `model`, `effort`, `memoryId`, and `timeoutMs` are read only when `action` is `launch`; every other action reads `runId`. A call that mixes them is not silently reinterpreted: the fields for the other action are ignored as the schema says, and `runId` is required for actions that address a run.

- **One projection feeds both representations.** A pure projection produces a plain JSON value for each action result. The handler serializes that same value as the text content and returns it as structured content, so the two cannot disagree.

- **The action handlers are thin.** `src/mcp/dispatch.ts` routes the tool name to one handler, and the handler switches on `action` to call the run service. No business rule lives in the switch; refusals and ownership come from the service and the next two subplans.

- **Events are projected, not stored twice.** The event shape is derived from the run record and the event kind at projection time, so the record holds only the facts and the projection owns the wire names.

## Preserved behavior

None found. This subplan adds a new tool and changes no existing tool behavior.

## Assumptions

1. The baseline tool executor returns text and an error flag; `src/mcp/tools.ts:18` defines `ToolResult` as `{ text: string; isError: boolean }`. Structured content is added beside that text without changing the executor's return contract. (Source assumption 6.)

## Existing functionality

1. `src/mcp/tools.ts:75` holds the `TOOLS` array of `ToolDefinition` entries, each with a Zod input schema and a validator. Add the `harness` entry there.
2. `src/mcp/dispatch.ts:9` defines `createToolDispatch`, the one handler table and unknown-tool fallback shared by both endpoints. Route `harness` through it instead of adding a branch in the handler.
3. `src/mcp/handler.ts:21` defines `createHandler`, which validates each call and passes the request abort signal and identity to the executor. It is the only place the tool result is turned into an MCP response.
4. `src/mcp/executor.ts:24` defines `createLocalExecutor`, the local question/web/file dispatch. The harness handler joins this composition on the local endpoint and the far-side composition in subplan `harness-delegation-20-remote-run-host.md`.

## Implementation steps

1. Define `harnessInputSchema` and the `HARNESS_TOOL` entry in `src/mcp/tools.ts`, with the nine-action enum, the launch fields, `runId`, `message`, `questionId`, `answer`, and `waitMs`. Describe each action in one line and state that existing-run actions use `runId`.
2. Add the tool's validator: `launch` requires a nonblank `command` and a harness name; addressing actions require a nonblank `runId`; `send` requires `message`; `answer` requires both `questionId` and `answer`; `progress` requires `message`; `waitMs` is a whole number from 0 to 30,000. Delegate the deeper checks to admission and the run service.
3. Create `src/harness/delegation/tool.ts` with the action dispatcher and the pure result projection. The projection returns the receipt, the list object, the status object, the result object, or the acknowledgement for the mutating actions.
4. Route `harness` in `src/mcp/dispatch.ts` and compose it into `src/mcp/executor.ts` and the far-side executor. Extend `RunServiceOptions.startRun` in `src/harness/delegation/run-service.ts` to receive the admitted launch, so the local launch opened by the tool's `launch` action gets its harness, model, effort, memory, and timeout fields instead of an empty option set.
5. In `src/mcp/handler.ts`, return the projection as structured content beside the JSON text for this tool, leaving every other tool's response unchanged.
6. Extend `src/mcp/handler.test.ts` and `src/mcp/manager-http.test.ts` with the schema and projection cases below.
7. Update the existing tests that observe the registered tool list and the `startRun` signature: `src/commands/mcp.test.ts`, `src/mcp/manager.test.ts`, `src/mcp/executor.test.ts`, `src/harness/manager.test.ts`, and `src/harness/delegation/run.test.ts`. They fail only because the tool list gained `harness` and `startRun` now receives the admitted launch before the retire callback; no preserved behavior changes.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## UI design

1. **Structured MCP state and events.** The tool response is the only new surface. It carries the status fields, the latest progress, the pending clarification, and each event with its status snapshot. The child's own tab keeps the existing terminal and flags; each lifecycle event is delivered as one structured prompt in the original caller's terminal, where the terminal's existing wrapping and scrollback handle overflow. (Source UI design 4.)
2. **The launch receipt.** It is a compact object carrying `runId` and the initial status, with no tab path and no token. Follow-up, progress, clarification, and completion fields use the names in requirement 6.

## Tests

`src/mcp/handler.test.ts` and `src/mcp/manager-http.test.ts`:

- The advertised schema lists exactly the nine actions and the documented fields.
- Each action's required fields are enforced and an unknown action is refused.
- A `launch` result carries `runId` and the initial status.
- An empty `list` returns `runs: []`, and a populated list entry has exactly the shared fields.
- A `result` for a settled run adds the answer and the run link; `waitMs` accepts 0 and 30,000 and refuses a larger or fractional value.
- The text content parses to the same JSON value as the structured content for every action.
- Timestamps in a projection are UTC ISO 8601 strings.

## Out of scope

- Error codes, default messages, and the separate reason (subplan `harness-delegation-9-tool-refusals.md`).
- Identity, ownership, and the run resource (subplans `harness-delegation-10-caller-identity.md`, `harness-delegation-11-run-ownership.md`, and `harness-delegation-12-run-resource.md`).
- Caller-routed questions (subplans `harness-delegation-13-caller-question-routing.md` and `harness-delegation-14-clarification-answers.md`).
- Prompt delivery and lifecycle event delivery (subplans `harness-delegation-15-delivery.md` and `harness-delegation-16-event-delivery.md`).
- Remote dispatch (subplan `harness-delegation-21-remote-dispatch.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then call each of the nine actions against a scratch run from a harness tab and confirm that the text result parses to the structured content, that an empty list prints `runs: []`, and that a `result` with `waitMs` zero returns immediately while 30,000 waits for settlement.
