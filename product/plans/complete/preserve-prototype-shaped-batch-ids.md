# Preserve prototype-shaped ids in batch answer assembly

**Complexity: 2/10** — ~1 added production line in 1 file, 6 requirements, 5 scenarios (p=4.06)

## Goal

The backlog finding reads "Handle a caller-supplied question id that is a JavaScript prototype key so its batch can be submitted." When a batch is submitted, the web client assembles one answer record keyed by each caller-supplied id. Today that record is a plain object literal, so an id spelled `__proto__` assigns the object's prototype instead of creating an answer key; the server then sees an incomplete record and refuses the whole batch, leaving **Submit** to do nothing while the batch stays pending. Building the record with a null prototype makes every caller id an own answer key, so batches with such ids settle like any other.

## Requirements

1. "an id spelled `__proto__` sets the object's prototype instead of adding an answer" — the assembled record has an own data property named `__proto__` carrying that step's answer.
2. "so its batch can be submitted" — the assembled record reaches the `answerQuestion` RPC with that own key intact after JSON serialization.
3. "keep the rule that every step contributes exactly one value" — each step contributes exactly one own key whose value is that step's answer, with no extra or missing key.
4. "Building the record with a null prototype leaves every ordinary id unchanged" — a batch whose ids are ordinary strings still produces the same keys and values it does today.
5. "the server's exact-key validator still rejects anything malformed" — a record missing an expected id, carrying an unknown id, or holding an invalid value remains refused.
6. "Confirm the draft path in web/src/shared/questions/BatchQuestionForm.tsx already uses a computed-key spread that preserves such a key and leave it alone" — saving progress on a step whose id is `__proto__` continues to keep that id as an own key in the draft.

## Design decisions

- Build the submitted record with a null prototype in `assembleBatchAnswer`, keeping the existing per-step assignment and `?? ''` fallback unchanged. A null-prototype object has no inherited `__proto__` setter, so the assignment creates an own data property for every id (Requirements 1 and 3).
- Leave `BatchQuestionForm.tsx` untouched. Its draft path already uses a computed key in an object literal, which creates an own data property; the change is confined to the submitted record (Assumption 2, Requirement 6).
- Leave the server validator untouched. It already checks own keys with `Object.keys` and `Object.hasOwn`, which work identically on a null-prototype record, so exact-key rejection keeps its current behavior (Assumption 3, Requirement 5).
- Cover the fix in both test files the finding names: the client assembly unit tests and the server-side answer-validation tests.
- Reflect the user-visible result in `product/specs/agent-questions.md` with one concise sentence stating that submitted batch ids are carried as exact keys, including names that spell a JavaScript prototype key.

## Preserved behavior

1. A mixed complete batch still assembles with a blank ask string, a pick list, and a typed alternative under their original ids. It must not drop the blank ask value or flatten the pick list. Pinned by `keys the record by caller id with a pick list intact, a typed alternative as a string, and a blank ask kept` in `web/src/shared/questions/batch-steps.test.ts`.
2. A one-question batch still settles as a record keyed by that single id. It must not produce an empty record or a different shape. Pinned by `returns a record keyed by the single id for a one-question batch` in `web/src/shared/questions/batch-steps.test.ts`.
3. Every step's id still appears in the assembled record even when its value is empty. It must not omit the id of a step with no value. Pinned by `leaves a step with no value out of the draft while the record carries every id` in `web/src/shared/questions/batch-steps.test.ts`.
4. The server still accepts a complete record that includes a blank ask value. It must not start refusing the empty string. Pinned by `accepts a complete record including a blank ask value` in `src/shared/question-batch.test.ts`.
5. The server still refuses a record missing an id. It must not start accepting an incomplete record. Pinned by `refuses a record missing an id` in `src/shared/question-batch.test.ts`.

## Assumptions

1. `web/src/shared/questions/batch-steps.ts:68` `const record: Record<string, string | string[]> = {};` is the only assembly site, and `web/src/shared/questions/BatchQuestionForm.tsx:111` `answer: assembleBatchAnswer(batch.questions, state.inputs)` is its only production call site.
2. `web/src/shared/questions/BatchQuestionForm.tsx:97` `answers = answer === undefined ? state.answers : { ...state.answers, [question.id]: answer };` uses a computed key in an object literal, which defines an own data property even for `__proto__`, so the draft path needs no change.
3. `src/shared/question-batch.ts:54` `if (Object.keys(answers).length !== items.length) return false;` and `src/shared/question-batch.ts:56` `if (!Object.hasOwn(answers, item.id)) return false;` inspect own keys and behave the same for a null-prototype record.
4. `src/protocol/tab.ts:96` `id: string;` places no shape restriction on a caller id, so `__proto__` is a legal non-blank id at batch registration.

## Existing functionality

1. `stepAnswer` in `web/src/shared/questions/batch-steps.ts:57` already yields each step's single value, including pick lists, typed alternatives, and blank ask strings.
2. `validateBatchAnswer` in `src/shared/question-batch.ts:50` already validates an exact id-keyed record using `Object.keys` and `Object.hasOwn`.
3. `validateBatchShape` in `src/shared/question-batch.ts:35` already accepts any non-blank unique id via a `Set`, including `__proto__`.
4. The `assembleBatchAnswer` describe block in `web/src/shared/questions/batch-steps.test.ts:64` supplies the test pattern for the new client case.

## Implementation steps

1. In `web/src/shared/questions/batch-steps.ts`, change `assembleBatchAnswer` so its `record` starts as a null-prototype object typed as `Record<string, string | string[]>` instead of a plain object literal. Keep the loop body, the `stepAnswer` call, and the `?? ''` fallback exactly as they are, so each step still contributes one value. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the client test from the Tests section to the `assembleBatchAnswer` describe block in `web/src/shared/questions/batch-steps.test.ts`, beside the existing complete-record cases. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the server test from the Tests section to the `validateBatchAnswer` describe block in `src/shared/question-batch.test.ts`, beside the existing complete-record case. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/agent-questions.md`, extend the paragraph describing the submitted batch result with one sentence saying ids are carried as exact keys, including an id that spells a JavaScript prototype key, so every such batch settles as the same id-keyed object. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The panel keeps the same steps, controls, labels, and focus behavior; only the ownership of a key in the submitted record changes, which the human cannot see.

## Tests

1. Requirement 1, 2, and 3 — in `web/src/shared/questions/batch-steps.test.ts`, assemble a batch holding a `__proto__` id and one ordinary id. Assert the record owns a `__proto__` key carrying that step's answer, that its keys are exactly the two ids in order, and that a JSON round trip still owns the `__proto__` key with the same value.
2. Requirement 5 — in `src/shared/question-batch.test.ts`, build an answer record with a null prototype holding an own `__proto__` key plus one ordinary id for a batch with those two ids, and assert `validateBatchAnswer` accepts it; assert the same record without that own key is refused.
3. Requirement 4 and the entries in Preserved behavior are covered by the existing complete-record, single-id, blank-ask, and invalid-record cases in both files, which must keep passing unchanged.

## Out of scope

- Any edit to `web/src/shared/questions/BatchQuestionForm.tsx`; its draft path already preserves the key.
- Any change to `validateBatchAnswer`, `validateBatchDraft`, `validateBatchShape`, or the answerQuestion RPC contract.
- The separate backlog entry that refreshes help and spec command inventories, and any change to the pull request description.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Manual: through the app's local MCP endpoint, register a batch whose items include an id spelled `__proto__` and an ordinary id, answer both steps in the panel, and press **Submit**. The batch should resolve, and the agent should receive a compact JSON object containing `"__proto__":"<that step's answer>"` beside the ordinary id. A failure looks like **Submit** doing nothing, the batch staying pending, or an object missing the `__proto__` key.
