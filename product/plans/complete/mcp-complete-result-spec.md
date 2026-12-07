# Correct the MCP server spec's description of the `complete` action's reply

**Complexity: 1/10** — spec-only edit: no production lines, files, test scenarios, or new units, 3 stated requirements (p=2.56)

## Goal

`product/specs/mcp-server.md` says the `harness` tool's `complete` action answers an acknowledgement carrying at most the run ID and the changed field. The tool actually answers the settled run's full result, the same projection `result` returns. Correct the spec so it describes what `complete` returns, leaving the tool's behavior alone because `src/mcp/handler.test.ts` already pins it.

## Requirements

1. The `harness` tool section describes `send`, `answer`, and `progress` as answering the acknowledgement: the `runId` plus `message`, `questionId` with `answer`, or nothing beyond the run ID.
2. The same section describes `complete` as answering the settled run's full result rather than an acknowledgement: `runId`, `status`, `reason`, `updatedAt`, the recorded `answer`, and the `harness://runs/<runId>` link, since the run is terminal.
3. The `result` and `cancel` descriptions, the refusal codes, and the reply-envelope sentence do not change.
4. No source or test changes: `run-action.ts` already returns the full result for `complete`, and `src/mcp/handler.test.ts` asserts that shape.

## Design decisions

- Keep the existing acknowledgement sentence for `send`, `answer`, and `progress` and give `complete` its own sentence. This removes the false claim without rewriting the accurate part.
- Describe `complete` by its fields, matching how the paragraph already describes `result` and `cancel`, rather than by pointing at the `result` action's text.
- Treat the spec as the wrong side of the contract. The entry's alternative, changing `complete` to return an acknowledgement, would contradict the test at `src/mcp/handler.test.ts:690` and the delivered terminal event, so it is not taken.
- Do not mention `resumeAt`: settlement deletes it at `src/harness/delegation/run-settlement.ts:57`, so a successful `complete` never carries one.

## Preserved behavior

1. `result` keeps answering the snapshot plus the recorded answer and the terminal run link. Representative test: `src/mcp/handler.test.ts` "adds the answer and run link to a settled result" must keep passing.
2. `cancel` keeps answering the run's terminal status, again on a repeated cancel. Representative test: "returns the terminal status again on a repeated cancel instead of invalid_state" must keep passing.
3. `complete` keeps returning the full result projection of the settled record. Representative test: "lets the child report progress and complete its own run" must keep passing.

## Assumptions

1. `src/harness/delegation/run-action.ts:99` `case 'complete':` returns `projection({ ...projectRunResult(outcome.record) })`.
2. `src/harness/delegation/run-status.ts:38` `export function projectRunResult` spreads `projectRunStatus` and adds `runLink` once the status is terminal and `answer` when the record has one.
3. `src/harness/delegation/run-settlement.ts:57` `delete record.resumeAt;` runs on every settlement, so `complete` cannot return `resumeAt`.
4. `src/mcp/handler.test.ts:690` asserts `toMatchObject({ runId: 'run-1', status: 'completed', answer: 'done', runLink: 'harness://runs/run-1' })` for `complete`.

## Existing functionality

- `product/specs/mcp-server.md:67` already documents `result` as the snapshot plus the recorded `answer` and the terminal link; the corrected `complete` sentence follows that same field vocabulary.
- `src/harness/delegation/run-action.ts:53` shows the `result` action's reply is the same `projectRunResult` projection, so the two actions share one described shape.
- `src/harness/delegation/run-action.ts:103` is the single `complete` reply path; no code is touched.

## Implementation steps

1. Edit the `complete` clause in `product/specs/mcp-server.md` line 71: drop `complete` from the acknowledgement list and add a sentence saying it answers the settled run's full result, naming `runId`, `status`, `reason`, `updatedAt`, the recorded `answer`, and the terminal `harness://runs/<runId>` link. Leave `cancel`, the refusal codes, and the envelope sentence byte-for-byte unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Read the edited paragraph beside `src/harness/delegation/run-action.ts` and `src/harness/delegation/run-status.ts`, confirming every field named for `complete` is one `projectRunResult` returns and none is omitted. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan: no code changes, so no new automated tests. The existing `src/mcp/handler.test.ts` cases "lets the child report progress and complete its own run" and "refuses child progress and completion once the run is terminal" already pin the `complete` reply shape and must keep passing. Verify the documents by reading the edited spec against the code.

## Out of scope

- Changing the `complete` reply shape, `src/harness/delegation/run-action.ts`, or its tests.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Other specs' descriptions of delegation, including `product/specs/harness.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `product/specs/mcp-server.md` §The `harness` tool beside `src/harness/delegation/run-action.ts` and `src/harness/delegation/run-status.ts`: the acknowledgement sentence must no longer name `complete`, the `complete` sentence must name exactly the fields `projectRunResult` returns for a settled run, and the `result` and `cancel` text must be unchanged. The edit is incomplete if any action's described reply differs from the code or if unrelated sentences moved.
