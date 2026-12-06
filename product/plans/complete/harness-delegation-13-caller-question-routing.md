# Harness delegation 13: route a child's question to its caller

**Complexity: 4/10** — ~70 added lines, 5 requirements, 8 scenarios (p=5.20).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-3-cancellation-lifecycle.md`, `harness-delegation-8-harness-tool.md`, `harness-delegation-10-caller-identity.md`.

## Goal

A delegated child that needs a decision has two audiences: the human in the panel, or the harness that delegated to it. This subplan adds the `audience` field to the existing `question` tool, routes `audience: caller` to the child's immediate caller as a structured prompt, and leaves the omitted case on the existing human panel path. Matching an answer to the pending question is the next subplan.

## Requirements

1. A delegated child can call the existing `question` tool with `audience: caller` to wait for a reply from its immediate caller. (Source requirement 29.)
2. Omitting `audience` uses the existing human question panel, including for delegated children. (Source requirement 30.)
3. `audience` accepts only `caller` when present, and an unknown value is refused as `invalid_request`.
4. The caller route reuses the existing question argument, batch, and single-answer validation. (Source existing functionality 13.)
5. A caller-routed question is delivered to the immediate caller, not to the human panel, and its answer returns to the waiting child.

## Design decisions

- **`audience` is an optional field on the existing tool.** The default is absent. The schema and the shared validator both accept exactly `caller` as an explicit value, and the field is carried through the same `questionArguments` projection the remote relay uses.

- **The caller route is a second destination, not a second question system.** The question's kind, options, batch shape, and validation are the existing ones. Only the destination changes: the pending entry is associated with the run whose child asked, and the prompt is written into the direct caller's terminal instead of opening the panel.

- **The human path is untouched.** With no `audience`, `createLocalExecutor` registers the question exactly as today, so a delegated child that omits the field behaves like any other harness asking the human.

- **One pending question per child.** The existing per-tab queue rule still holds for the child: a second caller-routed question waits until the first settles. Pending entries are tracked by the server-generated question ID, which the `answer` action names.

- **Remote dispatch follows the owner.** On a remote host, the caller-targeted question is dispatched on the remote owner that holds the run state, while an ordinary question still uses the existing relay.

## Preserved behavior

1. An ordinary MCP question reaches the human panel. Cancelling it must never leave the MCP call pending or return a delegation error. Keep `returns Question cancelled. when the user cancels in the panel` in `src/mcp/executor.test.ts` passing. Remote replay must never open a second question. Keep `attaches a re-sent call to the in-flight question instead of registering a second` in `src/remote/mcp-relay.test.ts` passing. (Source preserved behavior 9.)

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/mcp/question-tool.ts:178` defines `validateQuestionArgs`, the single validator for single and batch questions. Extend its input with `audience` rather than adding a parallel parser.
2. `src/shared/question-batch.ts:33` defines `validateBatchAnswer`, and `src/questions.ts:104` `answer` validates a single answer by kind. Reuse both for the caller route.
3. `src/mcp/executor.ts:24` defines `createLocalExecutor`, which resolves the target tab and registers the question. Branch to the caller route before registration and leave the panel path unchanged.
4. `product/specs/agent-questions.md:52` describes the panel this route bypasses only when `audience: caller` is explicit.

## Implementation steps

1. Add `audience` to the question input schema in `src/mcp/tools.ts` and to `validateQuestionArgs` in `src/mcp/question-tool.ts`, accepting only `caller`. Keep the field out of the panel request when absent.
2. In `src/mcp/dispatch.ts`, forward the caller identity to the question handler: the shared dispatch only passes identity to its identity tools, and the asking tab's incarnation is the only way to find the child's run. Add the child-run lookup by incarnation to `src/harness/delegation/run-registry.ts` and the pending-clarification entry points to `src/harness/delegation/run-service.ts`. Add `src/harness/delegation/caller-question.ts` for the structured prompt and its delivery to the caller's terminal through the existing input path. In `src/mcp/executor.ts`, when `audience` is `caller`, resolve the asking child's run, find its direct caller, hold the pending entry, and type the prompt into that caller's terminal; otherwise call `managers.questions.register` exactly as today.
3. Ensure the structured prompt carries the question ID, the kind, the question text, and the option fields, so the caller can answer with the existing `answer` action.
4. Extend the far-side executor in `src/remote/serve-mcp-executor.ts` so the same routing happens on the host that owns the run state, and leave the ordinary question relay alone.
5. Extend `src/mcp/executor.test.ts` with the cases below, and update `src/mcp/dispatch.test.ts` because the question handler now receives the caller identity.
6. Update `product/specs/agent-questions.md` and `product/specs/harness.md` with the caller-routed question behavior.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/mcp/executor.test.ts`:

- A question with no `audience` opens the human panel exactly as before.
- A question with `audience: caller` from a delegated child delivers a structured prompt to the immediate caller and opens no panel.
- The same question from a nested child reaches its own direct caller, not the root caller.
- An unknown `audience` value is refused.
- A malformed batch is refused with the existing batch error, with or without `audience`.
- The preserved cancellation and remote-replay tests still pass unchanged.

## Out of scope

- Matching an `answer` to a pending question and releasing a waiting child (subplan `harness-delegation-14-clarification-answers.md`).
- The delivery queue's composer gating (subplan `harness-delegation-15-delivery.md`).
- Remote frame definitions (subplan `harness-delegation-19-remote-frames.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then delegate a child that asks with `audience: caller`, and confirm the prompt appears in the caller's terminal with a question ID and that no panel opens on either tab. Repeat without `audience` and confirm the human panel opens on the child's tab.
