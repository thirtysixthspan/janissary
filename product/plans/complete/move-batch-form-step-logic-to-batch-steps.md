# Move the batch form's pure step logic into the batch steps module

**Complexity: 5/10** — ~40 added production lines, 2 files, 8 requirements, 9 scenarios, 4 new units (p=5.29)

## Goal

The batch question form keeps three pieces of pure computation inside the React component: the seeding of its form state from a saved draft (including the step clamp), the test for whether a step has a selection, and the draft answer update performed when the form advances. The designated pure module for seeding from a draft is `web/src/shared/questions/batch-steps.ts`, and the layering rule in `ai/guidelines/react-code-organization.md` keeps pure computation out of components. This change moves those three computations into `batch-steps.ts` as exported pure functions, so the component keeps only state, focus, key handling, and markup. The moved logic becomes reachable by unit tests without a render, which closes the gap where a change to the step clamp or the draft bookkeeping could break resume or drop a saved answer with no unit test failing. No user-visible behavior changes.

## Requirements

1. The seeded form state clamps a saved draft step into the valid question range, so a saved step above the last question seeds the last question and a saved step below zero seeds the first, as in `web/src/shared/questions/BatchQuestionForm.tsx:32` where `Math.min` and `Math.max` bound the step.
2. The seeded form state with no saved draft starts at step 0 with every question's input seeded from an empty draft and an empty answers record.
3. The seeded form state from a saved draft starts at the saved step, seeds each question's input from the saved answers, and copies the saved answers into the answers record.
4. The step-selection check reports true for a choose step whose selection is not empty and for a pick step with at least one checked label or a checked custom alternative, and false otherwise, including for ask and approve steps, as `hasSelectedAnswer` does at `web/src/shared/questions/BatchQuestionForm.tsx:40-48`.
5. The draft answer update drops the step's question id from the answers record when the step is not submit-enabled, so the server never receives an invalid draft value for that question.
6. The draft answer update sets the step's question id to the step's answer when the step is submit-enabled and the answer is defined, using the same value `stepAnswer` returns.
7. The draft answer update drops the step's question id when the step is submit-enabled but its answer is undefined, as the component's `advance` does today at `web/src/shared/questions/BatchQuestionForm.tsx:92-95`.
8. Moving the logic changes no observable behavior: Next, Back, Submit, Enter handling, focus placement, and the draft sent to the server are the same for every existing test.

## Design decisions

- The three functions live in `web/src/shared/questions/batch-steps.ts`, the module that already owns seeding from a draft (`seedStepFromDraft`), because the entry names it as the designated pure module and it already holds every helper the moved code calls. Based on the existing layering in `ai/guidelines/react-code-organization.md`.
- The form state type moves with its seeding function and is exported, so the component's `useState` keeps its type. Based on the existing `FormState` type at `web/src/shared/questions/BatchQuestionForm.tsx:24-28`.
- The draft answer update keeps the exact drop-or-set semantics of the component's current `advance`, including dropping the id when the answer is undefined. The entry requires that the server keep refusing invalid draft values, and the existing Back test "omits a choose step whose custom answer was cleared from the draft" pins that. Based on the entry's Proposal ("the drop-when-invalid rule").
- The component keeps `useState`, the refs, the focus effect, `onStepKeyDown`, `onFormKeyDown`, `advance`, `submit`, and the JSX. Only pure computation moves out. Based on the entry's Proposal.
- The moved functions take the question and input as arguments and never read component state, so they are testable without a render. Based on Assumption 4.
- If `batch-steps.ts` would exceed the 200-line limit after the move, the seeding and draft functions move into a new sibling module instead and `batch-steps.ts` is not compacted. Based on `ai/guidelines/code-guidelines.md`.

## Preserved behavior

1. Back on a step whose answer is invalid sends a draft with that step's key removed, so the server never receives an invalid draft value. Negative assertion: the draft must not carry the invalid value for that question id. Existing test: "omits a choose step whose custom answer was cleared from the draft" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
2. A remounted form seeds from the saved draft's step and answers and ignores a later snapshot's step. Negative assertion: a later snapshot with a different step must not move the displayed step. Existing test: "seeds the step and answers from the draft on mount and ignores later snapshots" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
3. A blank ask step is saved as an empty string in the draft and is not dropped. Negative assertion: the blank ask's id must not be removed from the draft. Existing test: "saves a blank ask as an empty string in the draft" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
4. Submit sends one answer record keyed by every question id, with a pick step as a list. Negative assertion: no step's value may be replaced by another step's value or dropped from the record. Existing test: "sends one answerQuestion with the full id-keyed record" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
5. A pick step over its cap is dropped from the draft on Back. Negative assertion: the draft must not carry a pick list longer than the cap. Existing test: "omits a pick step over its cap from the draft on Back" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
6. Focus lands on the first radio of a choose step with no selection. Negative assertion: focus must not land on Next while the step is not selected. Existing test: "focuses the first radio when a choose step has no selection" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.

## Assumptions

1. The component's `enabled` value and the `enabled` value read inside `advance` are the same, because both come from `isStepSubmitEnabled` on the same question and input in one render. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:60` "const enabled = question ? isStepSubmitEnabled(question, input) : false;" and `:92` "const answer = enabled ? stepAnswer(question, input) : undefined;".
2. The step clamp is the only bounds logic in seeding. Anchor: `web/src/shared/questions/BatchQuestionForm.tsx:32` "const step = Math.min(Math.max(draft?.step ?? 0, 0), Math.max(batch.questions.length - 1, 0));".
3. `isStepSubmitEnabled` and `stepAnswer` are already exported from `web/src/shared/questions/batch-steps.ts` at lines 52 and 57 and are pure. Anchor: "export function isStepSubmitEnabled(step: PendingBatchQuestionView, input: StepInput): boolean".
4. The moved functions need only the existing helpers in `batch-steps.ts` plus the protocol types, so no import crosses into a component or a React module. Anchor: `web/src/shared/questions/batch-steps.ts:1-15` imports from `@shared/protocol`, `@shared/shared/question-choice`, and `./pick-selection`.
5. `BatchQuestionForm.test.tsx` already covers the component's rendering, drafts, submit, keyboard, and focus paths, so the existing file stays unchanged and proves the move. Anchor: the describe blocks "BatchQuestionForm rendering", "BatchQuestionForm drafts", "BatchQuestionForm submit", and "BatchQuestionForm keyboard and focus" in that file.

## Existing functionality

1. `seedStepFromDraft` in `web/src/shared/questions/batch-steps.ts:99` seeds one step's input from a draft and is called once per question by the seeding function.
2. `isChooseInput` and `isPickInput` in `web/src/shared/questions/batch-steps.ts:30` and `:34` narrow a step input to its kind and are used by the selection check.
3. `assembleBatchAnswer` in `web/src/shared/questions/batch-steps.ts:64` builds the submitted record from the inputs and is already used by the component's `submit`.
4. The test helpers `makeStep`, `askStep`, `chooseStep`, `pickStep`, `draft`, and `selection` at `web/src/shared/questions/batch-steps.test.ts:7-36` build the fixtures the new cases use.
5. The `makeBatch` helper at `web/src/shared/questions/BatchQuestionForm.test.tsx:18` shows how a batch view with a draft is built, for reference only.

## Implementation steps

1. In `web/src/shared/questions/batch-steps.ts`, add and export the form state type that `BatchQuestionForm.tsx` currently declares privately, add an exported seeding function that takes a pending batch view and returns that state (clamping the step and seeding each input with the existing `seedStepFromDraft`), add an exported selection-check function that takes a question and an input and returns whether a selection exists, and add an exported draft-update function that takes the answers record, a question, and an input and returns the updated record using the existing `isStepSubmitEnabled` and `stepAnswer`. The draft-update function keeps the drop-or-set rule of the component's current `advance`. Run `$janissary/scripts/run.mjs check-diff` after this step; it must stay green because the component still has its own copies.
2. In `web/src/shared/questions/BatchQuestionForm.tsx`, delete the private `FormState` type, `seedState`, and `hasSelectedAnswer`; initialize `useState` with the exported seeding function; compute `hasSelection` with the exported selection-check function; and replace the body of `advance`'s answers computation with a call to the exported draft-update function, keeping the `client.send` and `setState` calls exactly as they are. Remove imports that become unused (`isChooseInput`, `isPickInput`, `seedStepFromDraft`, `stepAnswer`, and the `StepInput` type when unused). The `useState`, refs, focus effect, `onStepKeyDown`, `onFormKeyDown`, `submit`, and JSX stay in the component. Run `$janissary/scripts/run.mjs check-diff`.
3. If `batch-steps.ts` exceeds the 200-line limit, move the seeding function and the draft-update function into a new sibling module under `web/src/shared/questions/` and import them back, leaving the selection check and existing helpers in place, rather than compacting the code. Run `$janissary/scripts/run.mjs check-diff`.
4. Add the unit cases listed under Tests to `web/src/shared/questions/batch-steps.test.ts`, reusing its existing fixture helpers. Run `$janissary/scripts/run.mjs check-diff`.

No spec under `product/specs/` changes, because no user-visible behavior changes. No help page changes, because no command, flag, or key binding changes.

## User interface

None. The component renders the same markup, focus placement, key handling, and buttons as before. The Back, Next, Submit, Cancel, Enter, Tab, and focus behaviors described by the existing tests stay identical.

## Tests

All new cases go in `web/src/shared/questions/batch-steps.test.ts`, mirroring its existing `describe` and `it` style and its fixture helpers.

1. In a new `describe` for the seeding function: "clamps a saved step above the last question to the last question" (draft step 5 over two questions seeds step 1), covering Requirement 1; "clamps a saved step below zero to the first question" (draft step -1 seeds step 0), covering Requirement 1; "starts at step zero with empty answers when there is no saved draft", covering Requirement 2; and "seeds the saved step, the saved answers, and each question's input from a saved draft", covering Requirement 3. The clamp cases must fail if either bound of the `Math.min` and `Math.max` expression is dropped.
2. In a new `describe` for the selection check: "reports a choose step with a selection and not one with an empty selection", covering Requirement 4; "reports a pick step with a checked label or a checked alternative and not an empty pick step", covering Requirement 4; and "reports false for ask and approve steps", covering Requirement 4.
3. In a new `describe` for the draft-update function: "drops the step's id when the step is not submit-enabled", using an approve step with a label absent from its options and an existing answer for that id, covering Requirement 5; and "sets the step's id to its answer when the step is submit-enabled", using a choose step with a declared label, covering Requirement 6. The drop case must fail if the drop branch is replaced with a set. Requirement 7 (submit-enabled with an undefined answer) gets no new case unless the implementer finds, by reading `refusesQuestionAnswer` in `src/shared/question-choice.ts` and the pick and choose paths, that such a combination is reachable; if it is not reachable, the report says so and the branch is verified by reading alone.
4. The existing `web/src/shared/questions/BatchQuestionForm.test.tsx` file stays byte-for-byte unchanged; its cases from Preserved behavior entries 1 through 6 must keep passing, covering Requirement 8.

## Out of scope

The change does not alter `BatchStepFields.tsx`, the pick selection module, the server, the protocol, the question kinds, the focus rules, or any help or spec text. It does not edit `BatchQuestionForm.test.tsx`. It does not change the draft wire format or the `updateQuestionDraft` call. It does not rewrite the component's key handlers or focus effect. Other entries in `product/backlog/pull-request.md` stay untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must report no lint, typecheck, or test failures.
2. Read `web/src/shared/questions/BatchQuestionForm.tsx` and confirm it no longer declares `seedState`, `hasSelectedAnswer`, or the `FormState` type, that its `advance` calls the exported draft-update function, and that it still contains `useState`, the focus `useEffect`, `onStepKeyDown`, `onFormKeyDown`, and the JSX. A reader who finds any of the three moved functions still declared in the component has found the move was not made.
3. Run the web test file for the form and confirm the test "omits a choose step whose custom answer was cleared from the draft" passes, then temporarily change the drop branch of the draft-update function to keep the id, confirm that test and the new drop case fail, and revert the change. A run where the Back test still passes with the id kept shows the drop rule is not guarded.
