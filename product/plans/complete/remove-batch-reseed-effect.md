# Remove the unreachable batch reseed effect

**Complexity: 3/10** — ~1 added production line, 2 files, 6 requirements, 8 test scenarios (p=4.39)

## Goal

The batch form carries an effect that reseeds its state when the batch id changes, but the question panel already keys the form by question id. A different batch therefore mounts a fresh form, and the effect's body never runs. This plan deletes the dead effect and the ref it alone used, so the keyed mount is the one reseed mechanism. A maintainer who reads the panel will then see the key as the reason a new batch starts clean, instead of trusting an effect that never fires and removing the key by mistake.

## Requirements

1. The batch form deletes the `seededIdRef` ref and the effect that reseeds from `batch` when `batch.id` differs from the ref.
2. The batch form still seeds its step and answers from the draft on mount, through the state initializer, and ignores later snapshots of the same batch.
3. When the panel shows a different batch, the form mounts fresh and takes its step and answers only from that batch's own draft, with nothing carried from the previous batch.
4. The question panel keys the batch form by `question.id`, and a comment at that render names the key as the reseed mechanism.
5. Focus after Next and Back, Escape cancel, Tab wrap, the over-cap omission from drafts, the composition-Enter guard, and the question text layout behave exactly as they do now.
6. No file outside the batch form still reads the removed ref.

## Design decisions

- Delete the effect instead of keeping it as a fallback. Its guard returns early for every render the panel can produce, so keeping it would keep a second reseed path that no test exercises (see Assumptions 2 and 3).
- Keep the `key` on `BatchQuestionForm` as the single reseed mechanism, and say so in a comment at the keyed render. The key is what makes the removal safe, so the comment belongs where the key is.
- Add one panel-level test that switches from one batch to another and asserts the new batch's step and selection. It passes before and after this change, because the removed effect never ran. Its value is as a guard: if someone removes the key, the second batch inherits the first batch's step and the test fails (see Tests).
- Change the spec by one sentence, because the spec describes the mount-time seed and a reader should learn that a different batch mounts fresh (see Assumption 5).

## Preserved behavior

1. The form seeds its step and answers from the draft on mount and ignores later snapshots of the same batch. It must not reset its step or answers from a later snapshot that carries the same id. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx`, "seeds the step and answers from the draft on mount and ignores later snapshots".
2. Focus after Next and Back follows the next step's kind. It must not move focus while the human is typing in a field. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx`, "follows the next step kind on Next and Back but not while typing".
3. Escape on a batch sends one cancel answer addressed to the batch tab and id. It must not send any other answer or a draft. Test: `web/src/shared/questions/QuestionPanel.test.tsx`, "Escape sends one cancel answer addressed to the batch tab and id".
4. Tab and Shift+Tab wrap through the step and the enabled footer controls. Focus must not leave the form. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx`, "wraps Tab and Shift+Tab through the step and the enabled footer controls".
5. A pick step over its cap is left out of the draft on Back. It must not keep an over-cap selection in the saved answers. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx`, "omits a pick step over its cap from the draft on Back".
6. A composing Enter does not advance the step. It must not call advance or submit while composition is active. Test: `web/src/shared/questions/BatchQuestionForm.test.tsx`, "does not advance on a composing Enter in the ask field ($composition)".
7. The question text stays visible and scrollable when a tall footer fills a short layer. It must not be clipped by the footer. Test: `web/src/shared/questions/QuestionPanel.test.tsx`, "keeps the question text visible and scrollable when a tall footer fills a short layer".

## Assumptions

1. `web/src/shared/questions/QuestionPanel.tsx:85` renders `<BatchQuestionForm key={question.id}` inside the branch where `question.kind === 'batch'`, so the key equals the batch's id.
2. `web/src/shared/questions/BatchQuestionForm.tsx:51` declares `const seededIdRef = useRef(batch.id);`, and the effect at `BatchQuestionForm.tsx:65` returns early on `if (seededIdRef.current === batch.id) return;`. Its body runs only when the same mounted instance sees a different `batch.id`.
3. Because of Assumption 1, a change of batch id changes the key, which unmounts and remounts the form and resets the ref. So the effect body cannot run in the panel. The form has one caller, `QuestionPanel.tsx:85`, and the tests render it directly without changing the id mid-mount.
4. `web/src/shared/questions/BatchQuestionForm.tsx:50` `const [state, setState] = useState<FormState>(() => seedState(batch));` already seeds the mount, so the removed effect is not needed for the first render.
5. `product/specs/agent-questions.md:64` says "The panel seeds its step and answers from the saved draft when it mounts for that batch", which already matches the key-based remount and needs only a clarifying sentence.

## Existing functionality

1. `web/src/shared/questions/QuestionPanel.tsx:85`, `key={question.id}` on `BatchQuestionForm`, is the remount mechanism the plan relies on.
2. `web/src/shared/questions/BatchQuestionForm.tsx:28`, `function seedState(batch: PendingBatchView): FormState`, builds the step, inputs, and answers from the draft, and the state initializer at `BatchQuestionForm.tsx:50` already calls it.
3. `web/src/shared/questions/QuestionPanel.test.tsx`, "fits a batch shown again from its saved draft step, not a step held before another question", already pins a remount through an intervening question, so the new test extends existing coverage to a direct switch.

## Implementation steps

1. In `web/src/shared/questions/BatchQuestionForm.tsx`, delete the `seededIdRef` declaration on line 51 and the reseed effect on lines 65 to 69. `useEffect` and `useRef` stay imported because the focus effect and the other refs still use them. `seedState` stays because the state initializer uses it. Run `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/QuestionPanel.tsx`, add one JSX comment immediately above the `question.kind === 'batch'` branch of the keyed render. The comment says the key remounts the batch form for each batch id, so a different batch starts from its own saved draft. This is a comment-only change in that file. Run `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/shared/questions/QuestionPanel.test.tsx`, add one test directly after "fits a batch shown again from its saved draft step, not a step held before another question". It renders `batchView()`, selects "stable" and clicks Next so the panel shows "Question 2 of 2", then rerenders with `batchView({ id: 'batch-2', draft: { step: 0, answers: {} } })`. It asserts "Question 1 of 2" is shown, the "stable" radio is unchecked, and the fit key is `batch-2:0`. Run `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/agent-questions.md`, add one sentence after the sentence on line 64 that says showing a different batch mounts a fresh panel, so that batch starts from its own saved draft. Run `$janissary/scripts/run.mjs check-diff`.

No help page changes. The command inventory, key bindings, and the MCP tool are unchanged.

## User interface

1. The batch panel renders the same markup, the same question text, and the same footer before and after the change.
2. Focus after Next and Back, Escape, Tab wrap, and the composing-Enter guard behave as they do now.
3. No new state, empty, loading, busy, failed, disabled, or overflow state is added.
4. No key binding or accessibility attribute changes.

## Tests

1. `web/src/shared/questions/QuestionPanel.test.tsx`: the new test covers Requirement 3. It asserts the second batch's first step appears with no selection from the first batch, and that the fit key reports the second batch.
2. The existing seed-on-mount test in `web/src/shared/questions/BatchQuestionForm.test.tsx` covers Requirement 2 and must pass unchanged.
3. The existing Escape, Tab-wrap, over-cap, composition-Enter, and question-text layout tests cover Requirement 5 and must pass unchanged.
4. No test is removed, because no test exercises the removed effect alone.
5. Failing-before reasoning: the new test passes on the code before this change, since the removed effect never ran. It is a characterization guard, not a red-first test. It fails after the change only if the `key` is removed, because the second batch would then keep the first batch's step. That is the reason it exists, and it is recorded here so a reviewer does not expect it to fail on the current branch.

## Out of scope

1. The other entries in `product/backlog/pull-request.md` stay in place.
2. `documentation/user-documentation/` and `documentation/developer-documentation/` are not edited.
3. `BatchStepFields`, the MCP question tool, and the protocol tab comment are unchanged.
4. No behavior changes. If a reviewer finds a case where the key does not remount, that is a separate defect, not part of this removal.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Reading check: run a search for `seededIdRef` under `web/src`. It must return no matches. Then open `web/src/shared/questions/QuestionPanel.tsx` and confirm the batch branch still passes `key={question.id}` to `BatchQuestionForm` and has the new comment above it.
3. Mutation check, then restore: temporarily remove `key={question.id}` from the batch branch in `QuestionPanel.tsx`, run the new test, and confirm it fails with "Question 2 of 2" still shown after switching to the second batch. Restore the key, rerun `check-diff`, and confirm it passes. A reader who wants proof that the key is the reseed mechanism can do exactly this.
