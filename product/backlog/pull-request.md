<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Answer a caller-routed batch whose question id is a prototype key such as `__proto__`, which the caller answer path currently drops.

Existing Issue: `batchAnswer` in `src/harness/delegation/caller-question.ts` rebuilds the parsed batch answer by assigning into a plain `{}`, so an id such as `__proto__` invokes the inherited setter instead of becoming an own key and `validateBatchAnswer` can never accept that batch, while the panel path and `product/specs/agent-questions.md` document prototype-shaped ids as exact keys. Severity: 3/10

Existing Risk: 3/10 - A delegated child that asks a batch question with a prototype-shaped id can never be answered and stays blocked until the run is cancelled or its deadline expires.

Proposal Risk: 1/10 - A null-prototype record plus a colocated test removes this failure; the residual risk is only that a future caller-side record builder repeats the plain-assignment pattern.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "keep prototype-shaped batch ids as exact keys when the caller answers". In `batchAnswer` in `src/harness/delegation/caller-question.ts`, create the answers record with `Object.create(null)` (or assemble it with `Object.fromEntries` after filtering the parsed entries) instead of a plain object literal, so assigning an id such as `__proto__` creates an own key rather than mutating the prototype; leave `validateBatchAnswer` in `src/shared/question-batch.ts` unchanged because it already checks `Object.hasOwn`. Add a case to the `clarification answers` block in `src/harness/delegation/run.test.ts`: a batch question with id `__proto__` answered with the JSON text `{"__proto__":"value"}` settles, and the waiting child receives an object whose own `__proto__` key holds the value (assert with `Object.hasOwn` and the value); keep an unknown extra id refused. No spec change is needed: `product/specs/agent-questions.md` already says prototype-shaped ids settle as exact keys and that caller answer validation matches the panel.
