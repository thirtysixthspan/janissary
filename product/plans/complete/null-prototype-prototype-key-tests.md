# Test prototype-shaped batch ids through a null-prototype record and a JSON round trip

**Complexity: 1/10** — 0 added production lines, 0 files edited, 3 requirements, 5 scenarios (p=3.22)

## Goal

The prototype-key tests for the batch validator and the batch steps module check answers that never reach the server in the shape they arrive in. The client test builds its record through `assembleBatchAnswer` and checks only the serialized string. The server test builds its record with `Object.fromEntries`, which yields an ordinary-prototype object, so it does not exercise the null-prototype record the repair plan names. Neither test parses the wire form back. A later change that drops or rewrites an own `__proto__` key on the way through the wire would still pass both. This plan changes only the tests so they build the answer as a null-prototype object, push it through `JSON.parse(JSON.stringify(...))`, and assert the parsed result, so the tests cover the real shape for ids such as `__proto__`, `constructor`, and `toString`.

## Requirements

1. "an id spelled `__proto__` sets the object's prototype instead of adding an answer" — after a null-prototype assembled record is JSON round tripped, the parsed record owns a `__proto__` key whose value is that step's answer, and the record's keys are exactly the batch ids in order.
2. "the server's exact-key validator still rejects anything malformed" — a JSON round tripped null-prototype record that owns `__proto__` is accepted by `validateBatchAnswer` when every id is present, and the same round tripped record without that key is refused.
3. "Building the record with a null prototype leaves every ordinary id unchanged" — for the ids `constructor` and `toString`, the round tripped record owns each id as a key with its answer, and the server refuses a round tripped record that omits `toString` or `constructor`, so an inherited prototype member never counts as an answer.

## Design decisions

- The production code is already correct and stays unchanged. `assembleBatchAnswer` in `web/src/shared/questions/batch-steps.ts` already builds a null-prototype record, and `validateBatchAnswer` in `src/shared/question-batch.ts` already checks own keys. The gap is in what the tests build and observe, so the change is confined to the two test modules (Assumptions 1 and 3).
- A test helper in each test module builds a null-prototype record from entries by assignment, the same way the production assembly fills its record. Assignment on a null-prototype object creates an own `__proto__` data property, which is the case the tests must pin (Requirement 1).
- Each test sends the record through `JSON.parse(JSON.stringify(...))` before asserting. The server receives a parsed object with an ordinary prototype, so the server test validates the parsed object. That is the path that makes an inherited `toString` or `constructor` visible to a membership check, which is what Requirement 3 guards.
- The string assertion `JSON.stringify(record)` in the client test is kept as the serialized form check and the parsed round trip is added beside it, rather than replacing an existing assertion with a weaker one.
- The server test replaces `Object.fromEntries` with the null-prototype helper and keeps its existing acceptance and refusal assertions for the missing-key case.

## Preserved behavior

1. A mixed complete batch still assembles a blank ask string, a pick list, and a typed alternative under their original ids. It must not drop the blank ask value or flatten the pick list. Pinned by `keys the record by caller id with a pick list intact, a typed alternative as a string, and a blank ask kept` in `web/src/shared/questions/batch-steps.test.ts`.
2. A one-question batch still settles as a record keyed by that single id. It must not produce an empty record or a different shape. Pinned by `returns a record keyed by the single id for a one-question batch` in `web/src/shared/questions/batch-steps.test.ts`.
3. Every step's id still appears in the assembled record even when its value is empty. It must not omit the id of a step with no value. Pinned by `leaves a step with no value out of the draft while the record carries every id` in `web/src/shared/questions/batch-steps.test.ts`.
4. The server still accepts a complete record that includes a blank ask value. It must not start refusing the empty string. Pinned by `accepts a complete record including a blank ask value` in `src/shared/question-batch.test.ts`.
5. The server still refuses a record missing an id. It must not start accepting an incomplete record. Pinned by `refuses a record missing an id` in `src/shared/question-batch.test.ts`.
6. The server still refuses a record with an unknown id. It must not accept an extra key. Pinned by `refuses a record with an unknown id` in `src/shared/question-batch.test.ts`.

## Assumptions

1. `web/src/shared/questions/batch-steps.ts:68` `const record = Object.create(null) as Record<string, string | string[]>;` is the production assembly and already yields a null-prototype record, so the client test exercises the production construction directly.
2. `src/shared/question-batch.test.ts:83` `const answers: Record<string, string | string[]> = Object.fromEntries([` builds the server test's `__proto__` record with an ordinary prototype, which is the case the entry names as not exercising the null-prototype shape.
3. `src/shared/question-batch.ts:56` `if (!Object.hasOwn(answers, item.id)) return false;` and `src/shared/question-batch.ts:54` `if (Object.keys(answers).length !== items.length) return false;` inspect own keys only, so a round tripped record needs no production change to pass.
4. `web/src/shared/questions/batch-steps.test.ts:87` `expect(JSON.stringify(record)).toBe('{"__proto__":"typed","notes":"memo"}');` is the only wire-shape assertion in the client test today; it checks the string and not a parsed object.
5. `JSON.parse` defines each parsed key as an own data property, including `__proto__`, so the parsed record has the same own keys the null-prototype record had.

## Existing functionality

1. `assembleBatchAnswer` in `web/src/shared/questions/batch-steps.ts:64` ("`export function assembleBatchAnswer(`") already produces the per-step record the client test asserts on.
2. `validateBatchAnswer` in `src/shared/question-batch.ts:50` ("`export function validateBatchAnswer(`") already validates an exact id-keyed record and needs no change.
3. The `item` helper in `src/shared/question-batch.test.ts:10` ("`function item(id: string, header: string, ...`") already builds batch items for the server tests.
4. The `askStep` helper in `web/src/shared/questions/batch-steps.test.ts:11` ("`function askStep(id = 'a')`") already builds the steps the client test assembles.

## Implementation steps

1. In `src/shared/question-batch.test.ts`, add a helper that builds a null-prototype answer record from id and answer entries and a helper that returns `JSON.parse(JSON.stringify(...))` of a record. Replace the `Object.fromEntries` construction in the `accepts a prototype-shaped id held as an own key and refuses it when missing` case with a round tripped null-prototype record, and add the `constructor` and `toString` cases from the Tests section beside it. Keep the existing accepted-complete, missing-id, unknown-id, and invalid-value cases unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/batch-steps.test.ts`, extend the `keeps a prototype-shaped id as an own key carrying that step's answer` case so that, after the existing serialized-string assertion, it parses `JSON.stringify(record)` and asserts the parsed object owns `__proto__` with the step's answer and its keys are exactly the two ids in order. Add one case for `constructor` and `toString` ids through the same round trip. Keep every other case unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Make no change to `src/shared/question-batch.ts`, `web/src/shared/questions/batch-steps.ts`, `web/src/shared/questions/BatchQuestionForm.tsx`, or any spec or documentation file.

## UI design

None. The change is confined to test modules, and no panel, control, label, or focus behavior changes.

## Tests

1. Requirement 1, in `web/src/shared/questions/batch-steps.test.ts`: assemble a batch holding a `__proto__` id and one ordinary id, then assert the record owns a `__proto__` key with that step's answer, that its keys are exactly the two ids in order, and that `JSON.parse(JSON.stringify(record))` still owns the `__proto__` key with the same value.
2. Requirement 1, in `web/src/shared/questions/batch-steps.test.ts`: assemble a batch holding `constructor` and `toString` ids beside a `__proto__` id, then assert the parsed round trip owns each id as a key with its answer and that the keys are exactly those ids in order.
3. Requirement 2, in `src/shared/question-batch.test.ts`: build a null-prototype record holding an own `__proto__` key plus one ordinary id, round trip it, and assert `validateBatchAnswer` accepts it for a batch with those two ids; assert the round tripped record without the `__proto__` key is refused.
4. Requirement 3, in `src/shared/question-batch.test.ts`: for a batch whose ids are `__proto__`, `constructor`, `toString`, and `note`, assert a round tripped null-prototype record holding all four ids is accepted, and assert the same record without `toString` is refused and the same record without `constructor` is refused.
5. The existing cases named in Preserved behavior stay unchanged and must keep passing.

## Out of scope

- Any production change, including `assembleBatchAnswer`, `validateBatchAnswer`, `validateBatchDraft`, `validateBatchShape`, and the answerQuestion RPC contract.
- Any edit to `web/src/shared/questions/BatchQuestionForm.tsx`, whose draft path already preserves the key.
- The spec. `product/specs/agent-questions.md` already states that ids are carried as exact keys, including a prototype key name, from the repair; a test-only change alters no behavior.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`, and the other pull-request backlog entries.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Detection check, client: temporarily change `Object.create(null)` in `web/src/shared/questions/batch-steps.ts:68` to `{}`, run `$janissary/scripts/run.mjs check-diff`, and observe the `keeps a prototype-shaped id as an own key` case fail because the `__proto__` answer is not an own key. Revert the file with `git checkout -- web/src/shared/questions/batch-steps.ts` and confirm `git status` shows no production change.
3. Detection check, server: temporarily change `Object.hasOwn(answers, item.id)` in `src/shared/question-batch.ts:56` to `item.id in answers`, run the server tests, and observe the `toString` or `constructor` refusal case fail because the inherited member is accepted. Revert with `git checkout -- src/shared/question-batch.ts` and confirm `git status` shows no production change.
4. Reading check: open `src/shared/question-batch.test.ts` and confirm no `Object.fromEntries` remains in the answer construction, and that the prototype-key case builds its record through a null-prototype helper and round trips it through `JSON.parse(JSON.stringify(...))`. A missing round trip or an ordinary-prototype construction means the change was not made correctly.
