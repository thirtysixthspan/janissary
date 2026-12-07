# Route every pending-clarification write through the settlement helper

**Complexity: 4/10** — ~17 added lines in 2 production files, 5 behavioral requirements, 6 test scenarios (p=4.69).

## Goal

The run record's pending caller question is written in two places: `beginClarification` and `endClarification` assign and delete `record.pendingClarification` directly, while `setRunClarification` in `run-settlement.ts` is the declared owner of that field and now has no production caller. The direct path skips the helper's terminal guard and its `updatedAt` bump, so a run's status snapshot keeps a stale timestamp for as long as a question is pending, and the helper's remaining test callers still build the old `{ questionId, question }` shape that the required `arguments` field no longer accepts. Type checking does not see the stale shape because tests are outside the tsconfig. Routing both writes through the helper makes the field's shape and timestamp consistent no matter which path holds or clears it.

## Requirements

1. Holding a caller-routed question writes the pending entry through `setRunClarification`, storing the full `RunClarification` shape: the generated `questionId`, the question text, and the validated `arguments`.
2. Clearing the pending entry (answer, abort, delivery failure) writes through the same helper.
3. Both writes advance the run's `updatedAt` through an injectable clock, so the status projection reflects when the question became pending and when it was cleared.
4. The helper's terminal guard still applies: a settled run accepts no pending entry, and holding a question on it yields no question ID.
5. The queue semantics are unchanged: a second caller-routed question waits until the first is cleared, then proceeds.
6. Every `setRunClarification` call site in the tests passes the complete shape, including `arguments`.
7. The `RunRecord` comment names only the clarification ID and text as projected, since `projectRunEvent` carries no arguments.

## Design decisions

- **The helper stays the only writer, and the clock is a parameter.** `setRunClarification` already guards `terminalStatus` and sets `updatedAt`; `beginClarification` and `endClarification` gain a trailing `now: () => string` parameter defaulting to the system clock, matching how `opencode-session.ts` defaults its wait clock. Tests inject the existing `clock()` helper, so timestamp assertions are deterministic.
- **The resolver and waiter fields stay in `caller-question.ts`.** They are host-local runtime handles, not part of the projected clarification. `beginClarification` sets `clarificationResolve` only after the helper accepts the entry, and `endClarification` keeps waking the queue and resolving the waiting call after the helper clears the entry.
- **Settlement keeps its own delete.** `settleRun` removes the pending entry as part of the one terminal write, after it has already set `terminalStatus`; routing that through `setRunClarification` would be refused by the helper's own guard. This repair unifies the two non-terminal write paths named by the finding, not terminal cleanup, which is subplan 14's scope.
- **Do not widen the projection.** The finding asks for the comment to match the code, not for the arguments to be projected; they stay on the record for answer validation.

## Preserved behavior

1. A delivered caller question still opens no panel and waits for the caller's answer. Pinned by `delivers a structured prompt to the immediate caller and opens no panel` and `reaches a nested child its own direct caller instead of the root` in `src/mcp/executor.test.ts`; the regression to guard against is a second visible question surface.
2. Clearing a pending entry still resolves the waiting call with its answer. Pinned by `returns the answer to the waiting child and clears the pending entry` in `src/mcp/executor.test.ts`; the regression to guard against is a cleared entry whose promise never settles.
3. Terminal settlement still clears the pending entry and latches the terminal timestamp. Pinned by `clears a pending clarification when the run settles` in `src/harness/delegation/run.test.ts`; the regression to guard against is a terminal record that keeps a pending question or rewrites its settled timestamp.
4. The event projection still emits `questionId` and `question` and no `arguments`. Pinned by `projects a run event with its status snapshot, progress, clarification, and terminal result` in `src/mcp/handler.test.ts`; the regression to guard against is leaking the raw arguments into the projected view.

## Assumptions

1. `src/harness/delegation/run-settlement.ts:75` declares `export function setRunClarification(`, and it returns `false` for a terminal record before touching the field.
2. `src/harness/delegation/caller-question.ts:44` is the only production assignment to the field: `record.pendingClarification = {`, and `src/harness/delegation/caller-question.ts:63` is the only production delete outside settlement: `delete record.pendingClarification`.
3. `src/harness/delegation/run-record.ts:27` declares `RunClarification` with a required `arguments: QuestionArgs`, so the old test shape is incomplete data even though it still compiles at runtime.
4. `src/harness/delegation/tool.ts:136` projects only `record.pendingClarification.questionId` and `record.pendingClarification.question`, so the `run-record.ts:65` comment claiming the arguments are projected is wrong.
5. `src/harness/delegation/run.test.ts:49` defines `clock()`, an ascending deterministic timestamp source that both the existing tests and the new ones can inject.

## Existing functionality

1. `src/harness/delegation/run-settlement.ts:36` defines `settleRun` as the one terminal entry point; it already deletes the pending entry at line 43, so this repair must not duplicate that cleanup.
2. `src/harness/delegation/caller-question.ts:27` owns the per-run queue: `while (record.pendingClarification !== undefined && record.terminalStatus === undefined && !signal.aborted)`, which the repair leaves untouched.
3. `src/harness/delegation/run.test.ts:266` already exercises `setRunClarification` followed by settlement, so it is the natural place to extend the shape and timestamp assertions.

## Implementation steps

1. In `src/harness/delegation/caller-question.ts`, import `setRunClarification` from `./run-settlement.js`, add a local clock type and a system-clock default, and replace the direct assignment in `beginClarification` with a `setRunClarification(record, { questionId, question, arguments: request }, now())` call. Return `undefined` without storing the resolver when the helper refuses. Replace the direct delete in `endClarification` with `setRunClarification(record, undefined, now())`, keeping the resolver, waiter, and answer handling after it. Each step ends with `$janissary/scripts/run.mjs check-diff` green.
2. In `src/harness/delegation/run-record.ts`, correct the `clarificationResolve` comment so it says only the clarification's ID and text are projected, with the arguments staying host-local for validation.
3. In `src/harness/delegation/run.test.ts`, update both `setRunClarification` call sites (lines 270 and 1028) to pass `arguments`, extend the clarification test to assert `updatedAt` moves on hold and on settlement with the full shape round-tripping, and add a test that holds and clears through `beginClarification`/`endClarification` with the injected clock, plus a queued second question that proceeds when the first is cleared. Run `$janissary/scripts/run.mjs check-diff`.
4. In `src/mcp/handler.test.ts`, update the `setRunClarification` call at line 781 to pass `arguments`; the projection assertions stay unchanged. Run `$janissary/scripts/run.mjs check-diff`.
5. In `product/specs/harness.md` § Delegated caller questions, note that holding or clearing the pending question advances the run's update time.
6. Run `$janissary/scripts/run.mjs check-diff` and leave the tree green.

## Tests

`src/harness/delegation/run.test.ts`:

- Extending `clears a pending clarification when the run settles` covers requirements 3, 6, and 7: the entry round-trips with its `arguments`, setting it advances `updatedAt` past the publication time, and settlement advances it again while clearing the entry.
- Holding and clearing through `beginClarification`/`endClarification` covers requirements 1, 2, and 3: the stored shape is complete, both writes advance `updatedAt`, and the waiting call resolves with the answer.
- A second question queued behind a pending one covers requirement 5: it stays pending behind the first and proceeds only after the first is cleared.
- Holding on a settled record covers requirement 4: `beginClarification` returns `undefined` and stores nothing.

`src/mcp/handler.test.ts`:

- The updated call site keeps `projects a run event with its status snapshot, progress, clarification, and terminal result` passing with a complete shape, covering requirement 6.

## Out of scope

- Releasing the pending resolver and waiting queue from terminal settlement; that is the declined finding owned by subplan 14 (`harness-delegation-14-clarification-answers.md`).
- Projecting the clarification's `arguments`; the repair only corrects the comment that claimed they are projected.
- Changing the `answer` action's dispatch, which is also subplan 14's scope.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read `src/harness/delegation/caller-question.ts` and confirm neither `beginClarification` nor `endClarification` assigns or deletes `pendingClarification` directly, and run the clarification tests in `src/harness/delegation/run.test.ts` to see the timestamp assertions pass with the injected clock.
