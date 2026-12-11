# Move question answering and draft sends into a feature hook

**Complexity: 4/10** — about 45 added production lines across 2 edited files carrying 6 requirements and 10 scenarios (p=5.18)

## Goal

`QuestionPanel` and `BatchQuestionForm` in `web/src/shared/questions/` construct `answerQuestion` and `updateQuestionDraft` sends inline at three sites and take the whole `JanusClient`, while sibling `ChoiceQuestionForm` takes a narrow `onSubmit` callback and the app shell elsewhere wraps protocol sends in encapsulated hooks. Moving those sends into one hook that owns the wire shapes, and passing callbacks to the batch form in place of its client, leaves the components rendering and deciding, with no observable behavior change.

## Requirements

1. A new hook `web/src/shared/questions/useQuestionActions.ts` takes the client once and returns `answer(tab, id, value)`, `answerBatch(tab, id, answer)` and `updateDraft(tab, id, step, answers)`, issuing exactly today's `client.send({ method: 'answerQuestion', … })` and `client.send({ method: 'updateQuestionDraft', … })` payloads.
2. `QuestionPanel` keeps its `client` prop, so its callers in `web/src/MountedViewLayers.tsx` and `web/src/plugins/PluginBody.tsx` are unchanged, but calls the hook itself and its `respond` and `cancelBatch` functions call the hook's `answer` in place of inline sends.
3. `BatchQuestionForm` takes no `client` prop. It takes callbacks in place of it, and its `advance` calls the draft callback and its `submit` calls the answer callback, so the form no longer constructs any protocol send.
4. In `advance`, the draft callback runs first, then the local step and answers state updates, then `onStepChange`, preserving today's ordering exactly.
5. `web/src/shared/questions/BatchQuestionForm.test.tsx` asserts through the callback props instead of a fake client, while `web/src/shared/questions/QuestionPanel.test.tsx` passes unchanged against the fake client at the panel boundary, proving the wire payloads did not change.
6. No observable behavior changes: the same payloads go to the same methods with the same `tab`, `id`, `answer`, `step` and `answers` values, cancel still sends `answer: null` for both single questions and batches, and no focus, step, seeding or keyboard behavior moves.

## Design decisions

- Build the hook from `useCallback` wrappers around `client.send`, one per returned function with `[client]` as the dependency, following the `useAppCommands` precedent for a hook whose whole job is wrapping sends in callbacks.
- Keep `answer` and `answerBatch` as separate returned functions even though both send `answerQuestion`, because the plain answer is `string | string[] | null` while the batch answer is the id-keyed `Record<string, string | string[]>`, and separate signatures keep each call site typed to the shape it sends.
- Give `BatchQuestionForm` narrow callbacks bound by the panel, mirroring `ChoiceQuestionForm`: `onDraft(step, answers)` and `onAnswer(answers)`, where the panel supplies the batch's `tab` and `id` from the batch it renders. The panel is the component that already owns the batch's identity for `cancelBatch`, so the batch form does not need to pass its own `tab` and `id` back up.
- Keep the guards in the panel: `respond` still returns early when there is no question or the question is a batch, and `cancelBatch` still returns early when the question is not a batch. The hook is a dumb send wrapper with no guard of its own.
- Substitute the draft callback for the inline draft send in `advance` in place, leaving the following `setState` and `onStepChange` lines untouched, so the ordering the proposal risk names cannot drift during the move.

## Preserved behavior

1. A single approve answer sends `answerQuestion` with the chosen label, the question's tab and id. The regression to avoid is a malformed answer the server validates away, leaving the panel open with the answer lost. Representative test: `renders approve options and sends the chosen label` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. A free-text answer sends the typed text, and Cancel and Escape send `answer: null`, for single questions. The regression to avoid is cancel submitting an empty string instead of the cancel marker. Representative tests: `renders a text input and sends the typed answer` and `sends the cancel marker` in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. Leaving a batch step with Next or Back sends one `updateQuestionDraft` with the new step and the accumulated answers, and typing alone sends nothing. The regression to avoid is a draft saved on typing, or a step saved without the answer just left. Representative test: `seeds the saved step and answers when a remounted panel reads a batch snapshot` in `web/src/shared/questions/QuestionPanel.test.tsx`, which asserts the draft payload at the panel boundary.
4. Escape on a batch sends one `answerQuestion` with `answer: null` addressed to the batch tab and id, and stops propagation. The regression to avoid is a batch cancel addressed to a single question or double-handled by the window listener. Representative test: `Escape sends one cancel answer addressed to the batch tab and id` in `web/src/shared/questions/QuestionPanel.test.tsx`.
5. Submitting a batch sends one `answerQuestion` whose answer is the full id-keyed record assembled from every step. The regression to avoid is a partial record or a second send for earlier steps. Representative test: `sends one answerQuestion with the full id-keyed record` in `web/src/shared/questions/BatchQuestionForm.test.tsx`, rerouted to the answer callback by Requirement 5.
6. `onStepChange` fires on Next and Back with the new step and not while typing, after the draft is saved. The regression to avoid is the panel title and the server draft step diverging, or the step being reported for an unadvanced edit. Representative test: `reports each step it moves to through onStepChange on Next and Back, not while typing` in `web/src/shared/questions/BatchQuestionForm.test.tsx`.

## Assumptions

1. The three inline send sites are `respond` at `web/src/shared/questions/QuestionPanel.tsx:53`, `cancelBatch` at line 61, and the `advance` and `submit` functions at `web/src/shared/questions/BatchQuestionForm.tsx:69` and line 79.
2. `QuestionPanel`'s callers pass `client` at `web/src/MountedViewLayers.tsx:136` and `web/src/plugins/PluginBody.tsx:174`, so keeping the panel's `client` prop leaves both unchanged.
3. The wire shapes are fixed at `src/protocol/core-rpc.ts:34` for `answerQuestion`, whose answer is `string | string[] | Record<string, string | string[]> | null`, and line 37 for `updateQuestionDraft`, whose answers are `Record<string, string | string[]>`.
4. `assembleBatchAnswer` at `web/src/shared/questions/batch-steps.ts:66` returns the `Record<string, string | string[]>` the batch submit sends, and `withStepAnswer` at line 134 returns the record `advance` saves, so the callbacks carry those same records unchanged.
5. `BatchQuestionForm` has exactly one production caller, the panel at `web/src/shared/questions/QuestionPanel.tsx:89`, so replacing its `client` prop touches no other production file.

## Existing functionality

1. `ChoiceQuestionForm` at `web/src/shared/questions/ChoiceQuestionForm.tsx:6` takes `onSubmit: (answer: string) => void` and `onCancel: () => void` and constructs no send; the batch form's new callbacks follow this shape.
2. `useAppCommands` at `web/src/useAppCommands.ts:4` is the precedent for a hook that takes `JanusClient` once and returns `useCallback` wrappers that call `client.send`, with `[client]` dependencies.
3. `useAnswerButtons` at `web/src/shared/questions/useAnswerButtons.ts:11` is the sibling hook in the same feature, returning named callbacks from the feature directory.
4. `JanusClient.send` at `web/src/shared/ws/ws.ts:119` takes an `RpcCall` and is the only method the hook calls.

## Implementation steps

1. Create `web/src/shared/questions/useQuestionActions.ts` exporting `useQuestionActions(client)`, returning `answer`, `answerBatch` and `updateDraft` as `useCallback` wrappers issuing today's payloads verbatim. Build with `$janissary/scripts/run.mjs check-diff`.
2. Rewire `QuestionPanel.tsx`: call the hook with its `client` prop, replace the inline sends in `respond` and `cancelBatch` with hook `answer` calls keeping their guards, and pass `BatchQuestionForm` the panel-bound `onDraft` and `onAnswer` callbacks in place of `client={client}`. Build with `$janissary/scripts/run.mjs check-diff`.
3. Rewire `BatchQuestionForm.tsx`: replace the `client` prop with `onDraft` and `onAnswer`, call `onDraft` in place of the draft send in `advance` leaving the state update and `onStepChange` lines in place, and call `onAnswer` in place of the answer send in `submit`. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add `web/src/shared/questions/useQuestionActions.test.ts` driving the hook with `renderHook` against a fake client, and update `BatchQuestionForm.test.tsx` to render with callback spies and assert through them. Confirm `QuestionPanel.test.tsx` passes unchanged. Build with `$janissary/scripts/run.mjs check-diff`.
5. Confirm no spec or documentation text needs a change: `product/specs/agent-questions.md` already describes the panel's observable answers, drafts and cancellation, and no command, flag, key binding or visible behavior changes, so `help/` and `documentation/user-documentation/` are untouched. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/useQuestionActions.test.ts` (new): `answer` sends `answerQuestion` with the given tab, id and string value; `answer` sends `answer: null` for cancel; `answer` sends a `string[]` value unchanged; `answerBatch` sends `answerQuestion` with the id-keyed record unchanged; `updateDraft` sends `updateQuestionDraft` with tab, id, step and answers unchanged. Requirements 1 and 6.
- `web/src/shared/questions/BatchQuestionForm.test.tsx` (updated): the render helper passes `onDraft` and `onAnswer` spies instead of a fake client; draft cases assert the callback's step and answers on Next and Back and that neither callback fires while typing or on Cancel; submit cases assert one `onAnswer` call with the assembled record; the keyboard cases that asserted no send now assert neither callback fired. Requirements 3, 4 and 5.
- `web/src/shared/questions/QuestionPanel.test.tsx` passes unchanged against the fake client at the panel boundary, pinning every wire payload through the hook. Requirement 5.

## Out of scope

- Changing any payload value, method name, ordering, guard or cancel marker.
- Giving `QuestionPanel` callback props in place of its `client` prop, or touching its callers in `MountedViewLayers.tsx` or `PluginBody.tsx`.
- Collapsing `answer` and `answerBatch` into one function, or changing the `RpcCall` wire contract in `src/protocol/core-rpc.ts`.
- Any other child form (`ChoiceQuestionForm`, `PickQuestionForm`, `FreeTextQuestionForm`) changing its props; they already take callbacks.
- Any spec, `help/` or user-documentation change; no observable behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then run `npx vitest run web/src/shared/questions/useQuestionActions.test.ts web/src/shared/questions/BatchQuestionForm.test.tsx web/src/shared/questions/QuestionPanel.test.tsx` and confirm all three suites pass. The visible failure this guards against is a panel that stays open after answering because a malformed send was validated away, or a batch whose saved step and shown step diverge because the draft callback moved after the local state update, which the unchanged panel suite and the hook suite would each show.
