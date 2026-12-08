# Expose the latest progress and pending clarification in the run projection

**Complexity: 3/10** — ~8 added lines across 2 files, 6 requirements, 5 scenarios (p=4.56)

## Goal

The harness delegation plan's UI design item 6 promises that "the run projection exposes the latest progress and pending clarification when present", but the shared status projection carries only the run ID, status, reason, update time, and resume time. Only lifecycle events carry the progress text and the pending question. A caller polling `status` on a `waiting_for_input` run therefore cannot learn the `questionId` it needs to `answer`, and depends entirely on an event written into its terminal arriving and being read. Moving the optional fields into the one shared projection makes `status`, `result`, `list`, the run resource, and every event agree.

## Requirements

1. `status` on a run with recorded progress includes `progress` set to the latest report ("The run projection exposes the latest progress … when present").
2. `status` on a run with a pending clarification includes its `questionId` and `question` ("… and pending clarification when present").
3. A run with no recorded progress and no pending clarification projects no `progress`, `questionId`, or `question` key; they are omitted, never sent as undefined or null.
4. Once the pending clarification is answered, released, or cleared by settlement, the projection no longer carries `questionId` or `question`.
5. `result`, `list` entries, and the `harness://runs/<runId>` resource read carry the same optional fields, since they are built from the same status projection.
6. A run event still carries `progress`, `questionId`, and `question` when present, now taken from the shared projection rather than added by the event projection.

## Design decisions

- Extend `RunStatusView` and `projectRunStatus` in `src/harness/delegation/run-status.ts` with optional `progress`, `questionId`, and `question`, each spread only when present, following the existing `resumeAt` pattern (Assumption 1).
- Remove the three fields and their spreads from `HarnessEventView` and `projectRunEvent` in `src/harness/delegation/tool.ts`, which inherit them from `RunStatusView` and `projectRunStatus` (Assumption 2).
- Keep the clarification's `arguments` and `resolve` host-local; only the ID and question text are projected, matching what events already expose.
- Do not amend the complete plan; the entry's alternative applies only if the narrower shape was intended, and the wider shape is what the plan states.

## Preserved behavior

1. A freshly published run projects exactly `runId`, `status`, `reason`, and `updatedAt`, with no extra keys. Regression: optional fields leaking as `undefined` keys. Test: `src/harness/delegation/run.test.ts` "publishes a record before provisioning begins with provisioning as the initial status".
2. A list entry has exactly the shared fields in the shared order when no progress or clarification exists. Test: `src/harness/delegation/run.test.ts` "projects an empty list as runs: [] and a populated entry with exactly the shared shape".
3. Run events keep carrying progress, the pending clarification, and on terminal the answer and run link, and drop the question once the run settles. Test: `src/mcp/handler.test.ts` "projects a run event with its status snapshot, progress, clarification, and terminal result".
4. A child's progress report is recorded and its completion answers the full result. Test: `src/mcp/handler.test.ts` "lets the child report progress and complete its own run".

## Assumptions

1. `src/harness/delegation/run-status.ts:27` "projectRunStatus" omits unknown fields with `...(record.resumeAt !== undefined && { resumeAt: record.resumeAt })`.
2. `src/harness/delegation/tool.ts:129` "projectRunEvent" adds `progress`, `questionId`, and `question` from `record.progress` and `record.pendingClarification`.
3. `src/harness/delegation/run-record.ts:105` "progress?: string;" and `:106` "pendingClarification?: RunClarification;" hold the latest progress and the pending question.
4. `src/harness/delegation/run-settlement.ts:127` "delete record.pendingClarification;" clears the question on release, and settlement clears it too.

## Existing functionality

1. `src/harness/delegation/run-status.ts:38` "projectRunResult" and `:46` "projectRunList" build on `projectRunStatus`, so they gain the fields with no change.
2. `src/harness/delegation/run-action.ts:39` "projectRunStatus(record)" answers the `status` action from the shared projection.
3. `src/harness/delegation/events.ts:17` "eventPrompt(projectRunEvent(record, event))" renders the event prompt from the event projection.

## Implementation steps

1. In `src/harness/delegation/run-status.ts`, add optional `progress`, `questionId`, and `question` to `RunStatusView` and spread them in `projectRunStatus` only when present, updating the projection's comment if needed. In `src/harness/delegation/tool.ts`, drop the three fields from `HarnessEventView` and their spreads from `projectRunEvent`. Example: `status` on a run waiting for input answers `{"runId":"run-1","status":"waiting_for_input","reason":"","updatedAt":"…","progress":"halfway","questionId":"q-1","question":"Which file?"}`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the status shape sentences in `product/specs/mcp-server.md` and the run resource and run events sentences in `product/specs/harness.md`. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/run.test.ts`: a new case projecting a run's status with the latest progress and a pending clarification's `questionId` and `question`, and with neither key once the clarification is released (Requirements 1, 2, 4); and `projectRunResult` and the list entry carry the same fields (Requirement 5).
- `src/mcp/handler.test.ts`: a new case where the child reports progress through the tool, a clarification is held on the run, and the caller's `status` action shows `progress`, `questionId`, and `question` (Requirements 1, 2); existing exact-shape list and event tests cover Requirements 3 and 6.

## Out of scope

- Projecting the clarification's kind or option arguments.
- Changing the remote child projection frames, which deliberately carry no progress or question text.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, from a harness tab, launch a delegated child, have it report progress and ask the caller a question with `audience: "caller"`, then call `harness` `status` on the run: the reply carries `progress`, `questionId`, and `question`. Answer it and call `status` again: `questionId` and `question` are gone. A reply lacking those keys while the question is pending shows the fix is missing.
