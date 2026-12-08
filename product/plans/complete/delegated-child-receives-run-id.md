# fix(harness): tell a delegated child its run ID in the first prompt

**Complexity: 3/10** — ~12 added lines across 2 files, 7 requirements, 4 test scenarios (p=4.68)

## Goal

A delegated child must call the `harness` tool's `progress` and `complete` actions with its run's `runId`, and only the child may complete the run successfully. Today nothing the child receives names that ID: the first prompt carries only the caller's task and context, and the child's launch environment has no run variable. The child therefore cannot settle its own run without a follow-up from the caller. The pull request backlog entry asks that the product inject the ID "into the child's startup environment/prompt so complete is usable without a follow-up." This fix appends a short run note carrying the run ID, and naming the `progress` and `complete` actions, to the first prompt the run delivers.

## Requirements

1. The first prompt delivered to a delegated child names the run's ID — "the product should inject it into the child's startup environment/prompt".
2. The run note tells the child to hand in its final answer with the `harness` tool's `complete` action and that run ID — "so complete is usable without a follow-up".
3. The run note tells the child it can report progress with the `progress` action and the same run ID — `progress` addresses one run by `runId` exactly as `complete` does.
4. The first prompt keeps its order: task first, then non-blank context, then the run note last.
5. A blank or omitted context still contributes nothing; the run note follows the task directly.
6. Only the first prompt carries the run note; follow-ups queued with `send` are delivered exactly as the caller wrote them.
7. The run note names the ID the receipt returned to the caller, so the caller and child address the same run.

## Design decisions

- Carry the run ID in the first prompt rather than a new environment variable. The prompt reaches every harness through the existing delivery path on whichever host minted the run (see Assumption 3), while an environment variable would need a new spawn-option plumb through `openDelegated` and the remote launch frame, and an agent still has to be told to read it.
- Build the note in `delivery.ts` next to `firstPrompt`, since that module already owns the first prompt's shape (Existing functionality 1). `createDelivery` gains the run ID; `RunService.launch` already holds it when it queues the prompt.
- Append the note after the context so the caller's task stays first, matching the spec's "task first and context after it" order.
- Leave `enqueuePrompt` untouched so follow-ups stay verbatim.

## Preserved behavior

1. A follow-up sent during provisioning or a usage-limit pause queues behind the first prompt and is delivered verbatim; the regression to guard is a follow-up gaining the run note or jumping ahead of the first prompt. Test: `send > accepts a follow-up during provisioning and refuses one after settlement` in `src/harness/delegation/delivery.test.ts`.
2. An OpenCode child's first prompt is written only after its session selection resolves; the regression to guard is the run note change causing an early or duplicate write. Test: `OpenCode selection ordering > writes the first OpenCode prompt only after the session selection resolves` in `src/harness/delegation/delivery.test.ts`.

## Assumptions

1. The run ID is minted before the first prompt is queued: `src/harness/delegation/run-service.ts:107` `runId: this.newRunId()` precedes `record.delivery = createDelivery(launch.command, launch.context);` at line 116.
2. `progress` and `complete` are child-owned and run-addressed: `src/harness/delegation/run-ownership.ts:22` `progress: 'child'` and line 23 `complete: 'child'`; `src/harness/delegation/tool.ts:39` `action: 'complete'; runId: string; answer: string`.
3. A far-side launch mints its run ID in the far host's own `RunService` and the far child's MCP talks to that service: `src/remote/serve-delegation.ts:99` passes `newRunId` into the far service, and `src/remote/serve-delegation-launch.ts:213` reports `runId: record.runId` back to the caller.

## Existing functionality

1. `firstPrompt(command, context)` at `src/harness/delegation/delivery.ts:27` joins task and context; extend it with the run note.
2. `createDelivery(command, context)` at `src/harness/delegation/delivery.ts:31` seeds the queue; give it the run ID.
3. `RunService.launch` at `src/harness/delegation/run-service.ts:116` is the only caller of `createDelivery`.

## Implementation steps

1. In `src/harness/delegation/delivery.ts`, add an exported `runNote(runId)` that renders one paragraph, for example: `Janissary delegated run ID: run-1. Report progress with the janissary harness tool's progress action and hand in your final answer with its complete action, passing runId "run-1".` Make `firstPrompt` and `createDelivery` take the run ID and place the note last. Pass `record.runId` from `RunService.launch`. Update existing tests whose expected first prompt was the bare task to expect the task plus the note. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the new tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` where it describes the delegated child's first prompt. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/harness/delegation/delivery.test.ts`:

- `firstPrompt` with task, context, and run ID yields task, context, then the run note in that order (Requirements 1, 4).
- `firstPrompt` with blank or omitted context yields task then the run note (Requirement 5).
- `runNote` names the run ID, the `complete` action, and the `progress` action (Requirements 1–3).
- A `RunService.launch` with a fixed `newRunId` queues a first prompt whose note names the receipt's run ID, and a `send` follow-up is queued verbatim behind it (Requirements 6, 7).

## Out of scope

- A run-ID environment variable for the child process.
- The other backlog entries (Codex workspace trust, delivery of commands to child harnesses).
- User and developer documentation, which `update-documentation.md` owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually: from a harness tab with MCP on, launch a child with the `harness` tool `launch` action and command `say hi then complete`; the child's tab shows the task followed by the run note naming the receipt's run ID, and the child's `complete` call with that ID settles the run `completed`. Failure looks like a first prompt with no run ID, or a `run_not_found` refusal on the child's `complete`.
