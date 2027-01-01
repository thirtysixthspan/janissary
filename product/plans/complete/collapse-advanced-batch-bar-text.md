# Cover collapsing a batch after advancing to a later step inside the panel

**Complexity: 1/10** — 0 production lines, 0 production files, 4 requirements (p=3.12)

## Goal

No test collapses a batch after advancing to a later step inside the panel, so the collapsed bar could name the seeded step instead of the current one. The existing case "shows the seeded batch step title and question in the collapsed bar only" in `web/src/shared/questions/QuestionPanel.test.tsx` covers only a batch seeded at step 1 by its draft, with no internally reported step, and `web/src/shared/questions/collapsed-bar-text.test.ts` calls `collapsedBarText` directly with explicit indexes. Passing only `seedStepIndex(question)` instead of `reportedBatchStep ?? seedStepIndex(question)` to `collapsedBarText` in `web/src/shared/questions/QuestionPanel.tsx` would pass every case while naming the seeded step in the bar. This fix adds the missing panel-driven case, with no production behavior change.

## Requirements

1. A new case in `web/src/shared/questions/QuestionPanel.test.tsx` renders the two-step `batchView()` batch with no draft, selects the `stable` radio, clicks **Next** to advance inside the panel, and then clicks **Roll up question**. Source: "No case drives the panel's own step change — selecting an answer, clicking Next, then collapsing".
2. After that collapse the collapsed bar text is exactly `Question 2 of 2 Notes?`, naming the internally reported current step rather than the seeded step 1. Source: "which should show "Question 2 of 2 Notes?" for the batch in those helpers".
3. The new case fails if the bar text is computed from only `seedStepIndex(question)`, while the seeded-step case keeps passing, so the two cases together pin both sides of the step choice. Source: "passing only `seedStepIndex(question)` instead of `reportedBatchStep ?? seedStepIndex(question)` to `collapsedBarText` … passes every new case while naming the seeded step in the bar".
4. The new case shows the bar text only while collapsed, matching the seeded case: no `.question-panel-bar-text` before collapsing and none again after expanding. Source: the existing seeded case title, "shows the seeded batch step title and question in the collapsed bar only".

## Design decisions

- Add one new case beside the seeded collapsed-bar case in `web/src/shared/questions/QuestionPanel.test.tsx`, reusing its `batchView()` fixture and `.question-panel-bar-text` assertion style. This keeps the change to the one named test file and preserves every behavior the seeded case pins.
- Drive the step change through the panel's own controls — the `stable` radio and **Next** — exactly as the existing batch-advance cases do, and render the batch with no draft so `seedStepIndex(question)` is 0 while the reported step is 1. Only that separation makes a seed-only bar text fail.
- Assert the literal expected bar text `Question 2 of 2 Notes?` worked out from the fixture's second step and the spec's batch-bar wording. Do not reuse `collapsedBarText` or any production helper to derive the expected value.
- Change no production code, styles, specs, or help pages. Showing the current step's title and question in the batch bar is already the behavior `product/specs/agent-questions.md` states, so this is a test-strength repair only.

## Preserved behavior

1. A batch seeded at step 1 by its draft shows `Question 2 of 2 Notes?` in the collapsed bar only. This must keep passing, and the seeded step must never be displaced by a missing reported step. Pinned by `shows the seeded batch step title and question in the collapsed bar only` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. Next and Back retitle a batch to the step shown. The batch title must never lag behind the step the form is showing. Pinned by `retitles a batch as Next and Back move between its steps` in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. Collapsing and expanding keeps the batch form mounted with its answers and current step. Step state must never be lost on a roll-up and roll-down. Pinned by `hides a batch title inside the form wrapper while collapsed and shows it again on expand` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The bar text receives the reported batch step when present and otherwise the seeded step, at `web/src/shared/questions/QuestionPanel.tsx:90`, `barText={collapsedBarText(question, question.kind === 'batch' ? (reportedBatchStep ?? seedStepIndex(question)) : undefined)}`.
2. The reported batch step is the panel state stored from the form's step change for this batch, at `web/src/shared/questions/QuestionPanel.tsx:33`, `const reportedBatchStep = question?.kind === 'batch' && reportedStep?.batchId === question.id ? reportedStep.step : undefined;`.
3. Advancing a step reports the new step to the panel, at `web/src/shared/questions/BatchQuestionForm.tsx:76`, `onStepChange?.(state.step + direction);`.
4. With no draft the seeded step index is 0, at `web/src/shared/questions/batch-steps.ts:116`, `return Math.min(Math.max(batch.draft?.step ?? 0, 0), Math.max(batch.questions.length - 1, 0));`.
5. The spec already requires the batch bar to name the current step, at `product/specs/agent-questions.md:60`, `For a batch the bar shows its step title \`Question <n> of <total>\` and then the current step's question.`

## Existing functionality

1. The `batchView()` test fixture with a `choose` step `Channel?` and an `ask` step `Notes?`, at `web/src/shared/questions/QuestionPanel.test.tsx:55`, `function batchView(overrides: Partial<PendingBatchView> = {}): PendingBatchView {`, reused unchanged so the seeded step is 1 (`Channel?`) and the advanced step is 2 (`Notes?`).
2. The panel-driven advance already used by the batch cases, clicking the `stable` radio then **Next**, at `web/src/shared/questions/QuestionPanel.test.tsx:960`, `await userEvent.click(screen.getByRole('radio', { name: 'stable' }));`, reused so the new case exercises the panel's own step change rather than a seeded draft.
3. The collapsed-bar assertion style of the seeded case, reading `.question-panel-bar-text` text while collapsed and its absence otherwise, at `web/src/shared/questions/QuestionPanel.test.tsx:1366`, `it('shows the seeded batch step title and question in the collapsed bar only', async () => {`, which the new case follows.

## Implementation steps

1. Add the new case after the seeded collapsed-bar case in `web/src/shared/questions/QuestionPanel.test.tsx`: render `batchView()` with no draft, assert no bar text, click the `stable` radio, click **Next**, click **Roll up question**, assert the bar text is exactly `Question 2 of 2 Notes?`, then click **Roll down question** and assert the bar text is gone. No production file changes. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`, new case "shows the current batch step in the collapsed bar after advancing inside the panel": selecting `stable` and clicking **Next** then **Roll up question** covers Requirement 1, the literal `Question 2 of 2 Notes?` assertion covers Requirement 2, the no-draft fixture covers Requirement 3 because a seed-only bar text would read `Question 1 of 2 Channel?` and fail, and the before-collapse and after-expand absence assertions cover Requirement 4. The existing seeded case in the same file pins the preserved seeded-side behavior named above, and `web/src/shared/questions/collapsed-bar-text.test.ts` already pins the helper's explicit-index behavior.

## Out of scope

- Any production change to the step reporting, the bar text computation, or the batch form.
- New direct `collapsedBarText` cases; the helper's explicit-index behavior is already covered in `web/src/shared/questions/collapsed-bar-text.test.ts`.
- Spec and help edits, since the behavior is unchanged and already specified.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm fault detection by hand: temporarily replace `reportedBatchStep ?? seedStepIndex(question)` with only `seedStepIndex(question)` in the `barText` prop in `web/src/shared/questions/QuestionPanel.tsx`, rerun `$janissary/scripts/run.mjs check-diff`, and confirm only the new advanced-step case fails while the seeded-step case still passes; restore the expression and confirm the check passes again. The repair has failed if the new case passes under the seed-only mutation, if the expected bar text is wrong, or if any other case in the file changes its result.
