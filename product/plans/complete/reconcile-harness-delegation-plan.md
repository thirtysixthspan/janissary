# Reconcile the completed harness delegation plan with the delivered code
**Complexity: 1/10** — 0 production lines and 0 production files, 6 requirements, all plan-text edits (p=2.95)

## Goal

The completed plan `product/plans/complete/harness-delegation.md` is the authority later review and fix runs check against, but several statements in it no longer match the delivered code: the clarification block event's shape, the settlement order, where the child-close, early-exit, and ownership-refusal tests live, the per-provider verification step, a size statistic, and about a dozen stale `path:line` anchors. Each mismatch produces a false finding or a misdirected fix. This change corrects the plan text only so it describes what the code, specs, and tests already do.

## Requirements

The pull request backlog entry asks to "Reconcile the completed plan with the delivered code where its event shape, settlement order, test placement, verification step, size statistic, and line anchors no longer match."

1. UI design item 6 says the blocked event and `status` carry the pending `questionId` and question text, and that the question's full arguments arrive in the caller-routed question prompt ("say the blocked event and `status` carry the pending `questionId` and question text").
2. The "One settlement entry point" design decision describes the order `settleRun` actually follows: latch, stop delivery, withdraw the continuation, release the clarification, record the terminal event, then clear the deadline and notify waiters.
3. Tests item 1 no longer claims `src/harness/delegation/run.test.ts` covers manual child close, early process exit, or child ownership refusals; the plan points those scenarios at the tests that do cover them in `src/harness/manager.test.ts` and `src/mcp/handler.test.ts`.
4. Verification asks to confirm model and effort selection for Claude and Codex and model selection only for OpenCode.
5. The Complexity line carries no line-count or file-count statistic.
6. Every stale `path:line` anchor in Existing functionality and UI design is replaced with an anchor that lands on what the plan describes, paired with its symbol or section name.

## Design decisions

- Edit the plan text and nothing else. The code, specs, and tests already agree with the corrected wording (Assumptions 1 through 4).
- Repoint Tests item 1 at the existing tests rather than adding new cases to `run.test.ts`, because the delivered tests already cover those scenarios at the layer where the behavior lives (Assumption 3).
- Remove the size figure from the Complexity line rather than updating it, following the guideline that a change-set figure goes stale with the next push. Keep the recorded 9/10 rating and its `p` value, which describe the plan as rated.
- Keep `path:line` anchors, as the plan template requires for Existing functionality, but correct each line and keep its quoted symbol or section name so a later drift is recognizable from the name.

## Preserved behavior

None found. Only a completed plan's text changes; no code, spec, or test changes.

## Assumptions

1. `projectRunStatus` adds only `questionId` and `question` for a pending clarification: `src/harness/delegation/run-status.ts:41` `questionId: pending.questionId, question: pending.question`. The full arguments are written by `callerQuestionPrompt` at `src/harness/delegation/caller-question.ts:150`.
2. `settleRun` at `src/harness/delegation/run-settlement.ts:51` stops `deliveryLoop`, calls `continuationStop`, calls `releaseRunClarification`, calls `recordRunEvent(record, 'terminal')`, then clears `deadlineTimer` and notifies `settlementWaiters`, in that order.
3. Child close and exit are covered by `settles cancelled with Child tab closed. when the child tab closes during provisioning` and its siblings near `src/harness/manager.test.ts:1456`; ownership refusals by `refuses the caller reporting progress with run_not_found` at `src/mcp/handler.test.ts:780` and `refuses the child as caller and the caller as child` at `src/mcp/handler.test.ts:820`.
4. Every OpenCode effort is refused at admission, as the plan's own "Select the variant through the private OpenCode session API" decision states.

## Existing functionality

None found.

## Implementation steps

1. Edit `product/plans/complete/harness-delegation.md`: rewrite the Complexity rationale without the size statistic; rewrite the "One settlement entry point" decision with the delivered order; rewrite UI design item 6's clarification sentence; repoint Tests item 1; narrow the Verification provider sentence; and correct the stale anchors (`src/harness/manager.ts:72` to `:90` `run`, `src/harness/tab-spawn.ts:66` to `:67` `spawnTab`, `src/harness/tab-spawn.ts:46` to `:47` `randomUUID()`, `src/mcp/handler.ts:21` to `:58` `createHandler`, `src/mcp/manager.ts:126` to `:143` `registerScope`, `product/specs/mcp-server.md:99` to `:113` § Remote relay, `product/specs/agent-memory.md:121` to `:123` § Remote, `src/remote/serve-provision.ts:101` to `:102`, `src/remote/serve-processes.ts:136` to `:147` `linkChanged`, `src/remote/serve-processes.ts:237` to `:245` `finish`, `src/mcp/question-tool.ts:178` to `:185` `validateQuestionArgs`, `product/specs/harness.md:668` to `:506` § Delegated child launch, and `product/specs/agent-questions.md:52` to `:56` § Question panel). Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes; no automated tests are added or affected. Verify by reading the edited plan and opening every anchor it cites.

## Out of scope

- Any change to code, specs, help, or tests.
- Re-rating the original plan's complexity.
- Adding run-service-level cases to `src/harness/delegation/run.test.ts`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then open every `path:line` anchor in `product/plans/complete/harness-delegation.md` and confirm each lands on the symbol or section the plan names; open `settleRun` and confirm the decision's order matches it; open the three cited test names and confirm they exist. An anchor landing on unrelated code, a test name that does not exist, or a settlement order that differs from the code shows the edit is incomplete.
