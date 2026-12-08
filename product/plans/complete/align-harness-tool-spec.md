# Align the MCP server spec's harness tool section with the tool's acknowledgements and description

**Complexity: 1/10** — spec-only edit with 0 production lines or files, 5 requirements (p=2.84)

## Goal

The `harness` tool section of `product/specs/mcp-server.md` promised a description and acknowledgements the tool does not produce. It says the `tools/list` entry "describes each action in one line", while `HARNESS_DESCRIPTION` groups several actions per line and never mentions `cancel`. It says "every other action reads `runId`" after `launch`, while `list` reads nothing. And it says `progress` answers "nothing beyond the run ID", while the tool echoes `message` for `progress` exactly as it does for `send`. A harness author or a later change working from the spec would expect text and replies that don't exist. This is a spec-only correction that makes the section describe what the tool returns today.

## Requirements

1. The spec says the `send` and `progress` acknowledgements carry `runId` and the `message` they were given ("rewrite the acknowledgement sentence so `send` and `progress` both echo `message`").
2. The spec says the `answer` acknowledgement carries `runId`, `questionId`, and `answer` ("`answer` echoes `questionId` and `answer`").
3. The spec no longer says any acknowledgement carries "nothing beyond the run ID" ("every acknowledgement names `runId`").
4. The spec describes what the tool description holds: the action enum, a launch line, a list-and-runId line, a combined read, send, answer, and complete line, the `waitMs` line, and the worked `launch` and `result` calls ("Replace 'describes each action in one line' with what `HARNESS_DESCRIPTION` ... actually holds").
5. The spec says `list` reads no field and every action other than `launch` and `list` reads `runId` ("exclude `list` from the actions that read `runId`").

## Design decisions

- Edit only the two affected paragraphs of the `### The harness tool` section in `product/specs/mcp-server.md`; the rest of the section already matches the code (Assumptions 1 to 3).
- Describe the tool description's content in prose rather than quoting it, since the spec describes behavior and not code (spec convention in `work-pull-request-issue.md` Step 5).
- Fold the existing "The tool description carries one worked `launch` call and one worked `result` call" sentence into the new description sentence so the worked calls are stated once.

## Preserved behavior

1. `progress` keeps echoing `message` in its acknowledgement; the regression would be a code change made to match the old spec's bare run ID. Pinned by `lets the child report progress and complete its own run` in `src/mcp/handler.test.ts`.
2. `send` keeps echoing `message`. Pinned by `admits the caller to read, send, answer, and cancel its own run` in `src/mcp/handler.test.ts`.
3. The advertised action enum stays the nine actions. Pinned by `advertises exactly the nine actions and the documented fields` in `src/mcp/handler.test.ts`.

## Assumptions

1. `src/harness/delegation/run-action.ts:78` — `send` returns `projectHarnessAcknowledgement(outcome.record, { message: request.message })`, and `progress` at `:96` does the same; `answer` at `:85` passes `questionId` and `answer`; `projectHarnessAcknowledgement` always sets `runId: record.runId`.
2. `src/harness/delegation/tool.ts:21` — `HARNESS_DESCRIPTION` holds an intro line, `action is one of ${ACTIONS}.`, a `launch starts a child from ...` line, `list returns the runs you own; every other action addresses one run by runId.`, `status and result read a run, send and progress take message, answer takes questionId and answer, and complete takes answer.`, the `result accepts waitMs ...` line, and the `launch example` and `result example` lines. No line names `cancel` beyond the enum.
3. `src/harness/delegation/tool.ts:110` — `if (action === 'list') return { action: 'list' };` reads no field.

## Existing functionality

None found.

## Implementation steps

1. In `product/specs/mcp-server.md`, `### The harness tool`, first paragraph: replace "and describes each action in one line" with a sentence saying the description lists the action enum, says what `launch` takes, says `list` returns the caller's runs while every other action addresses one run by `runId`, says what the read, `send`, `progress`, `answer`, and `complete` actions take, states the `waitMs` range, and carries one worked `launch` call and one worked `result` call; change "every other action reads `runId`" to say `list` reads no field and every remaining action reads `runId`; drop the now-duplicated closing worked-call sentence. Build: `$janissary/scripts/run.mjs check-diff`.
2. In the same section, the acknowledgement paragraph: rewrite the first sentence so every acknowledgement names `runId`, `send` and `progress` echo `message`, and `answer` echoes `questionId` and `answer`. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes; no tests are added. Verify by reading the edited paragraphs against `src/harness/delegation/tool.ts` and `src/harness/delegation/run-action.ts`, and against the `{ runId, message }` assertion in `lets the child report progress and complete its own run` in `src/mcp/handler.test.ts`.

## Out of scope

- Changing `HARNESS_DESCRIPTION` to add a `cancel` line or one line per action.
- The stale question-routing and memory-minting sentences in the MCP server and remote server specs, which are a separate backlog entry.
- User and developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the `### The harness tool` section of `product/specs/mcp-server.md` and confirm: no sentence says "nothing beyond the run ID" or "describes each action in one line"; `list` is not among the actions said to read `runId`; and each field the spec says an acknowledgement echoes matches the object built in `runActionResult`. The edit is incomplete if any of those phrases remain or if the spec names a description line `HARNESS_DESCRIPTION` does not contain.
