# Share one per-question answer value check

**Complexity: 3/10** — ~20 added lines, 2 files, 11 scenarios (p=4.62)

## Goal

Before a batch can reuse the existing per-kind answer rules, those rules need one home instead of two. This subplan moves the private refusal logic out of `Questions` and combines it with the existing `pick` validator into one exported check that single questions, batch answers, and draft answers will all call. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It has no earlier subplan dependencies and must land before `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md` and `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`, both of which name it as a dependency.

## Requirements

24. "A blank `ask` field inside a batch is a valid answer" (user answer: "Blank counts"). The shared check accepts `""` for an `ask` question and introduces no blank check on that path.
24a. No existing test pins that a blank single `ask` answer resolves with `""`, so a new case in `src/questions.test.ts` must pin it (Requirement 24).
25. "carries a value that fails that question's kind check" (user answer: "All-or-nothing"). The shared check is the single place that decides a value fails; batch-wide id and completeness checks and the pending state belong to `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`.

## Design decisions

- The existing private `refusesAnswer` (`src/questions.ts:25`) and the existing exported `validatePickAnswer` (`src/shared/question-choice.ts:51`) become one exported check named `refusesQuestionAnswer` in `src/shared/question-choice.ts`. It takes the question's `kind`, `options`, `choices`, and `max` plus an answer of `string | string[]`, returns `true` when that answer must be refused, and receives `entry.choices ?? []` from `Questions.answer` exactly as today (`src/questions.ts:82`).
- The polarity is the inverse of `validatePickAnswer`: a `pick` list is refused when `validatePickAnswer(choices, max, answer)` is false, and a typed `pick` string is refused when it is blank (Assumptions 4 and 5).
- For a non-`pick` kind, a string is refused only when an `approve` label is absent from `options` or `choose` text is whitespace-only; an `ask` string, including `""`, is accepted, and any array answer is refused outside `pick` (Assumptions 1, 2, and 3).
- `validatePickAnswer` stays exported: `src/shared/question-choice.test.ts:144` exercises it directly, and the batch validators in `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md` reuse the same shared module rather than restating its rules.
- Single `question ask`, `approve`, `choose`, and `pick` answers keep their current verdicts. This is a refactor with no behavior change at this commit: no batch is registered yet and no production caller outside `Questions.answer` uses `validatePickAnswer` (`src/questions.ts:3` and `:82`); its only other callers are its colocated tests.
- The check stays pure and lives in the shared server module so a future batch validator and the manager call the same function rather than restating the rules, per `ai/guidelines/architecture-principles.md` §4.
- `null` is not a value for the check: `Questions.answer` keeps its `answer !== null` guard (`src/questions.ts:78`) and cancels through `finish(entry, answer ?? QUESTION_CANCELLED)` (`src/questions.ts:86`), so the cancellation path is untouched.
- Ordering: no earlier subplan dependency. Land this plan before `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md` and `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`. Each step below leaves the tree green at its own commit because no batch caller exists yet.

## Preserved behavior

1. A list answer to `ask`, `approve`, or `choose` stays refused and the question stays pending. Negative assertion: `Questions.answer` must not accept the list, resolve the question, or drop the pending entry. Test: `src/questions.test.ts` "refuses a list answer to ask, approve, and choose and keeps the question open".
2. A blank or whitespace-only `choose` answer stays refused and the question stays pending. Negative assertion: it must not resolve the question with blank text or clear the pending entry. Test: `src/questions.test.ts` "refuses a blank or whitespace-only choose answer and keeps the question open".
3. An over-cap `pick` list stays refused and the question stays pending. Negative assertion: it must not resolve the question or clear the pending entry. Test: `src/questions.test.ts` "refuses an over-cap pick list and keeps the question open".
4. An undeclared `pick` label stays refused and the question stays pending. Negative assertion: a label absent from `choices` must not resolve the question. Test: `src/questions.test.ts` "refuses an undeclared pick label and keeps the question open".
5. A repeated `pick` label stays refused and the question stays pending. Negative assertion: a duplicate label must not resolve the question. Test: `src/questions.test.ts` "refuses a repeated pick label and keeps the question open".
6. A blank or whitespace-only `pick` string stays refused and the question stays pending. Negative assertion: it must not resolve the question. Test: `src/questions.test.ts` "refuses a blank pick string and keeps the question open".
7. An empty `pick` list still resolves with `[]` and clears pending. Negative assertion: the empty list must not be treated as missing or refused. Test: `src/questions.test.ts` "resolves a pick answer with an empty list and clears pending".
8. A `null` answer still cancels the question and resolves the caller with `Question cancelled.`. Negative assertion: `null` must not be passed to the new check, return `false`, or leave the question pending. Test: `src/questions.test.ts` "reports cancellation to the waiting agent".

## Assumptions

1. A list answer is refused for every kind except `pick`: `src/questions.ts:26` `if (Array.isArray(answer)) return entry.kind !== 'pick';`.
2. An `approve` answer absent from `options`, including when `options` is undefined, is refused: `src/questions.ts:27` `if (entry.kind === 'approve' && !entry.options?.includes(answer)) return true;`.
3. A whitespace-only `choose` answer is refused while nonblank choose text is accepted verbatim: `src/questions.ts:28` `return entry.kind === 'choose' && answer.trim() === '';`.
4. A typed `pick` string must be nonblank and need not be a declared label: `src/shared/question-choice.ts:56` `if (typeof answer === 'string') return answer.trim() !== '';`.
5. A `pick` list is accepted when empty and otherwise checked for cap, exact label membership, and duplicates: `src/shared/question-choice.ts:57` `if (answer.length === 0) return true;` through `src/shared/question-choice.ts:62` `if (!labels.has(label) || seen.has(label)) return false;`.
6. `Questions.answer` bypasses both checks for a `null` answer: `src/questions.ts:78` `if (answer !== null && refusesAnswer(entry, answer)) return false;`.
7. A `null` answer resolves the caller with the cancellation text: `src/questions.ts:86` `this.finish(entry, answer ?? QUESTION_CANCELLED);`.
8. The `pick` branch passes `entry.choices ?? []` when `choices` is absent: `src/questions.ts:82` `!validatePickAnswer(entry.choices ?? [], entry.max, answer)`.
9. The `ask` form submits its text field with no blank check: `web/src/shared/questions/FreeTextQuestionForm.tsx:20` `onSubmit(answer);`.
10. That form is the one rendered for `ask`: `web/src/shared/questions/QuestionPanel.tsx:87` `question.kind === 'ask' ?`.

## Existing functionality

1. The private single-answer refusal: `src/questions.ts:25` `function refusesAnswer(entry: QueuedQuestion, answer: string | string[]): boolean`.
2. The shared `pick` answer validator: `src/shared/question-choice.ts:51` `export function validatePickAnswer(`.
3. The manager entry point that applies both checks before settling an answer: `src/questions.ts:75` `answer(tab: string, id: string, answer: string | string[] | null): boolean`.
4. The cancellation constant used by the untouched `null` path: `src/questions.ts:5` `export const QUESTION_CANCELLED = 'Question cancelled.'`.
5. Colocated server tests for the manager: `src/questions.test.ts:4` `describe('Questions', () => {`.
6. Colocated tests for the shared choice module: `src/shared/question-choice.test.ts:144` `describe('validatePickAnswer', () => {`.

## Implementation steps

1. In `src/shared/question-choice.ts`, add the exported `refusesQuestionAnswer` beside `validatePickAnswer`, plus a type-only import of `QuestionKind` from `../protocol.js` next to the existing `QuestionChoice` import at `src/shared/question-choice.ts:1`; both relative imports keep the `.js` extension required by `eslint.config.mjs:135`. Describe the contract in prose: given `kind`, `options`, `choices`, `max`, and a `string | string[]` answer it returns whether that answer must be refused; a string is accepted for `ask` including `""`, refused for `approve` when its label is not in `options` and for `choose` when whitespace-only, and for `pick` only when nonblank; an array is refused for every kind except `pick`, where the decision is `!validatePickAnswer(choices, max, answer)`. Keep `validatePickAnswer` exported for its direct test callers. The check is pure and does no I/O. The file is 70 lines today, so the 200-line `max-lines` limit is not at risk. Build command and green check: `$janissary/scripts/run.mjs check-diff` must pass with no new failures; no caller changed yet, so the tree stays green.
2. In `src/questions.ts`, delete the private `refusesAnswer` and make `Questions.answer` call `refusesQuestionAnswer` once for every non-null answer with `entry.kind`, `entry.options`, `entry.choices ?? []`, `entry.max`, and `answer`; remove the now-redundant separate `pick` branch at `src/questions.ts:79`–`:85`. Keep the `answer !== null` guard and the `finish(entry, answer ?? QUESTION_CANCELLED)` call unchanged, and keep the one import from `./shared/question-choice.js` at `src/questions.ts:3`. Add the blank-`ask` case to `src/questions.test.ts` (Requirement 24a). Build command and green check: `$janissary/scripts/run.mjs check-diff`; every existing verdict named under Preserved behavior and the new blank-`ask` case must pass, leaving the tree green. `src/questions.ts` is 145 lines today and gets shorter, so no extraction is needed.

## UI design

1. None found. This subplan changes only a server-side validation helper and adds no user-visible surface; the step fields arrive in `let-one-question-call-ask-several-questions-at-once-8-reusable-fieldsets-and-batch-step-fields.md` and the batch form and footer in `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`.

## Tests

- `src/shared/question-choice.test.ts`: import `refusesQuestionAnswer` and assert it accepts a blank `ask` string (Requirement 24), an empty `pick` list, and nonblank `choose` text; assert it refuses an `approve` label absent from `options`, a whitespace-only `choose`, a blank `pick` string, an over-cap `pick` list, an undeclared `pick` label, a repeated `pick` label, and an array on `ask`, `approve`, or `choose` (Requirement 25). Place the cases beside the existing `validatePickAnswer` cases in this colocated `src/**/*.test.ts` file.
- `src/questions.test.ts`: add a case that a blank `ask` answer resolves with `""` and clears pending (Requirement 24a). The eight cases named under Preserved behavior keep passing unchanged and pin every single-question verdict across the refactor.

## Out of scope

1. Batch shape, id, and header validation; that lands in `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md`.
2. Any new wire type, RPC, or panel behavior.
3. Serializing a batch answer to text; that lands in `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md`.
4. Batch-wide answer completeness, unknown-id checks, and keeping a refused batch pending; that lands in `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md`. This subplan only concentrates the per-question check.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check against the running app: build and start it with `npm run build` and `node bin/janus.mjs --no-open <scratch project dir>` as described in `ai/tasks/workspace/start-application.md`, connect, and in a shell tab type `question ask "Anything?"`. Leave the answer field empty and press Submit. The panel closes and the waiting command completes with the empty string — the transcript shows the typed command with an empty answer line, not `Question cancelled.` and not a refusal. A failure looks like a blank `ask` being rejected or cancelled, or the question staying pending. Invalid values cannot be submitted through the single-question forms (they disable Submit), so the refusal half of this check is the `src/shared/question-choice.test.ts` cases in `check-diff`, not a UI interaction.
3. Reading-based check: read `src/shared/question-choice.ts` and `src/questions.ts` and confirm there is exactly one exported per-question value check, `refusesQuestionAnswer`, that `Questions.answer` calls it for every non-null single answer with no separate `pick` branch left, that `validatePickAnswer` is still exported, and that no blank check was added to the `ask` path. A reader should find the old private `refusesAnswer` gone and the `null` cancellation branch untouched.
