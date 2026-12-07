# Keep prototype-shaped batch ids as exact keys when a caller answers

**Complexity: 2/10** — one production line in one file plus a test; ~2 added lines, 1 file, 5 requirements, 3 scenarios, 0 new units (p≈3.8).

## Goal

A caller-routed batch question whose id is a JavaScript prototype key such as `__proto__` currently can never be answered: `batchAnswer` in `src/harness/delegation/caller-question.ts` assembles the parsed answer into a plain `{}` by assignment, so `answers['__proto__'] = value` invokes the inherited `Object.prototype.__proto__` setter instead of creating an own key. `validateBatchAnswer` then cannot find the id with `Object.hasOwn` and refuses every answer, leaving the waiting child blocked until cancellation or its deadline. The panel path already assembles a null-prototype record, and `product/specs/agent-questions.md` documents prototype-shaped ids as exact keys, so this restores the caller path to the documented contract.

## Requirements

1. `batchAnswer` carries every parsed id as an own key of the assembled answers record, including a prototype key such as `__proto__`, `constructor`, or `toString`.
2. A caller-routed batch question whose id is `__proto__` settles when the caller answers with the JSON text `{"__proto__":"value"}`.
3. The waiting child receives an id-keyed object whose own `__proto__` key holds `value`.
4. A batch answer carrying an unknown extra id is still refused and leaves the question pending.
5. A parsed value that is neither a string nor an array of strings still refuses the whole answer, as before.

## Design decisions

- Assemble the record with `Object.create(null) as Record<string, string | string[]>` instead of `{}`. A null-prototype object has no inherited `__proto__` setter, so assignment creates an own data property. This is the same pattern already used by the panel assembly in `web/src/shared/questions/batch-steps.ts` and by the test helper in `src/shared/question-batch.test.ts`.
- Leave `validateBatchAnswer` in `src/shared/question-batch.ts` unchanged: it already compares `Object.keys(answers).length` to the item count, checks each item with `Object.hasOwn`, and applies the shared per-kind check, so it accepts an own prototype-shaped key and rejects extras.
- Keep the per-entry type filter in the loop unchanged so malformed values still refuse the answer before validation.

## Preserved behavior

1. A complete, valid batch answer with ordinary ids still settles and the child receives the parsed object. Pinned by `settles a batch only with a complete, valid id-keyed answer` in `src/harness/delegation/run.test.ts`.
2. An incomplete answer, an answer with an unknown extra id, or a value failing its kind check is still refused with `invalid_state` and the question stays pending. Pinned by the same test.
3. An answer naming the wrong question id, a second answer for a settled question, and an answer from a non-owning caller are still refused. Pinned by `refuses an answer for the wrong question id and leaves the question pending`, `refuses a second answer for the same question`, and `refuses an answer from a caller that does not own the run`.
4. A run that settles or is cancelled still releases the waiting child with the cancellation answer. Pinned by `releases the waiting child when the run settles`.

## Assumptions

1. `src/harness/delegation/caller-question.ts:92` is the only record assembly on the caller answer path: `const answers: Record<string, string | string[]> = {};`.
2. `src/shared/question-batch.ts:39` already accepts own prototype-shaped keys: `if (!Object.hasOwn(answers, item.id)) return false;`.
3. `web/src/shared/questions/batch-steps.ts:70` is the established client-side assembly pattern: `const record = Object.create(null) as Record<string, string | string[]>;`.
4. `JSON.parse` yields an ordinary object whose `__proto__` entry is an own enumerable key, so `Object.entries(parsed)` already yields it.

## Existing functionality

1. `assembleBatchAnswer` in `web/src/shared/questions/batch-steps.ts` builds the panel's submitted record on a null prototype; the caller path can mirror it.
2. `validateBatchAnswer` in `src/shared/question-batch.ts` owns acceptance for both paths; no new validator is needed.
3. The `clarification answers` block in `src/harness/delegation/run.test.ts` already provides a `waiting(now, request)` helper that holds a batch question and records answers, so the new test reuses it.

## Implementation steps

1. In `batchAnswer` in `src/harness/delegation/caller-question.ts`, replace the plain object literal with `Object.create(null) as Record<string, string | string[]>`, leaving the loop and the final `validateBatchAnswer` call unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. Add one case to the `clarification answers` block in `src/harness/delegation/run.test.ts`: hold a batch with a single `__proto__` item through `waiting`, answer it with the literal text `'{"__proto__":"value"}'`, assert the answer settled (the service returns a record and the question is no longer pending), assert the child received one object for which `Object.hasOwn(answer, '__proto__')` is true and the own value is `'value'`, and assert `'{"__proto__":"value","extra":"no"}'` is refused while the question is still pending before the valid answer. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

One new test in the `clarification answers` block of `src/harness/delegation/run.test.ts`: `settles a batch whose id is a prototype key`. It covers the settling path for `__proto__`, the own-key assertion on the delivered object, and the refusal of an unknown extra id. The existing batch test keeps covering ordinary ids, incomplete answers, and kind failures.

## Out of scope

- The web panel assembly path, which already uses a null-prototype record.
- Any change to `validateBatchAnswer`.
- Spec changes: `product/specs/agent-questions.md` §Caller-routed questions already states that caller answer validation matches the panel and that prototype-shaped ids are exact keys.
- Help pages: no command, flag, or key binding changes.

## Verification

- `npm --silent run check:diff -- --quiet` after the source change and after the test.
- The new test fails before the fix (the answer is refused as `invalid_state`) and passes after it.
