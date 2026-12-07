# Harness delegation 14: settle a caller-routed clarification with its matching answer

**Complexity: 4/10** — ~70 added lines, 6 requirements, 8 scenarios (p=5.18).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-13-caller-question-routing.md`.

## Goal

Once a child's question reaches its caller, the caller answers it with the `answer` action. This subplan makes that answer safe and final: it must match the pending question exactly, it must pass the same per-kind validation the human panel uses, it settles the child's waiting request directly so the child continues, and it can never revive a question that was aborted, answered, or ended with its run.

## Requirements

1. The caller can answer a child's clarification. (Source requirement 5.)
2. An `answer` settles only the matching pending question. (Source requirement 29.)
3. A matching clarification answer settles the pending question directly, so a child blocked on that request can continue. (Source requirement 37.)
4. An aborted pending clarification is removed, and a late answer is rejected with `invalid_state`. (Source UI design 7.)
5. Pending clarifications are released on terminal settlement. (Source implementation step 4.)
6. The answer is validated with the existing question and batch validators before it settles anything. (Source existing functionality 13.)

## Design decisions

- **Pending clarifications are keyed by question ID on the run record.** The record holds at most one pending clarification, with its ID, kind, options, and batch items. A second caller-routed question waits in the child's existing per-tab queue.

- **The answer names the run and the question.** The action requires `runId`, `questionId`, and `answer`. The run ID selects the record and the question ID selects the pending entry; either mismatch is refused.

- **Validation is the panel's validation.** A single answer is checked by `Questions.answer`'s per-kind rules, and a batch answer by `validateBatchAnswer`, so a caller cannot settle a question with a value the human panel would refuse.

- **Settlement resolves the waiting promise.** The child's MCP call resolves with the formatted answer, exactly as a panel answer does. The pending entry is cleared before the resolution is delivered.

- **Removal is the same on every ending.** MCP abort, explicit cancellation, the child exiting, and terminal settlement all clear the pending entry. A later `answer` finds nothing and returns `invalid_state`.

## Preserved behavior

None found. The existing human-panel cancellation behavior is pinned in subplan `harness-delegation-13-caller-question-routing.md` and is unchanged here.

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/questions.ts:104` defines `Questions.answer`, which validates a single or batch answer by kind and settles the queue entry. Mirror its validation for the caller route.
2. `src/shared/question-batch.ts:33` defines `validateBatchAnswer`. Use it unchanged for batch clarifications.
3. `src/mcp/executor.ts:36` shows the existing withdrawal callback wired to the request signal. Reuse that signal handling for the caller-routed entry.

## Implementation steps

1. Extend the pending-clarification entry in `src/harness/delegation/run-record.ts` with the resolver for the child's waiting call, and release it through one helper in `src/harness/delegation/run-settlement.ts` so abort, delivery failure, child exit, and terminal settlement all clear it the same way.
2. Implement answer validation and settlement in `src/harness/delegation/caller-question.ts`: find the pending question by ID, validate a single answer with the panel's per-kind rules and a batch answer with `validateBatchAnswer`, clear the entry, and resolve the waiting call with the formatted answer. A batch answer arrives as the JSON text of the id-keyed object, which is the same text the child receives.
3. Expose the action from `src/harness/delegation/run-service.ts` through the owned run lookup and dispatch it from `src/harness/delegation/run-action.ts`. Return `invalid_state` when no matching pending question exists, when it was already settled, or when the answer does not pass validation. Keep `run_not_found` for an unknown or inaccessible run.
4. Extend `src/mcp/executor.test.ts` and `src/harness/delegation/run.test.ts` with the cases below, and keep the clarification projection fixture in `src/mcp/handler.test.ts` type-correct for the extended entry.
5. Update `product/specs/harness.md` and `product/specs/agent-questions.md` with the caller answer behavior.

`src/harness/delegation/run-action.ts`, `src/harness/delegation/run-settlement.ts`, and the two spec files are added to this subplan's scope because the `answer` action dispatch, the shared clarification release on settlement, and the documented behavior have no other owner; the remaining files are the ones subplans 13 and 14 already share.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/mcp/executor.test.ts` and `src/harness/delegation/run.test.ts`:

- A matching answer settles the pending question and the waiting child receives the formatted text.
- An answer for the wrong question ID is refused with `invalid_state`.
- A second answer for the same question is refused with `invalid_state`.
- An invalid answer for the question's kind is refused and the question stays pending.
- Aborting the child's waiting call removes the pending entry and a later answer is refused.
- The child exiting while its question is pending releases the entry without a stuck promise.
- Terminal settlement clears any pending clarification.
- A batch clarification settles only with a complete, valid id-keyed answer.

## Out of scope

- Routing the question to the caller (subplan `harness-delegation-13-caller-question-routing.md`).
- The human panel's own answer path (existing behavior, unchanged).
- Delivering the answer prompt remotely (subplan `harness-delegation-22-remote-child-projection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then delegate a child that asks its caller a question, answer it with the reported IDs, and confirm the child continues with the answer. Answer again and confirm `Harness action is unavailable in the current state.` appears without changing the child's result.
