# Add pure step logic for a batch form

**Complexity: 4/10** — ~110 added lines in one new pure module, 6 requirements, 15 test scenarios (p=5.03)

## Goal

The batch form should hold no rules, only markup and intents. This subplan adds a pure module beside the question components that decides whether a step is answerable, extracts its answer, assembles the full record, and seeds a step from a saved draft. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md` for the exported per-question value check `refusesQuestionAnswer` and on `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md` for the `PendingBatchView`, `PendingBatchQuestionView`, and `PendingBatchDraft` types. The draft values it produces must match the verdict of `validateBatchDraft` from `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md`, which calls that same shared check; the validator need not land first. Land this plan after the first two and before `let-one-question-call-ask-several-questions-at-once-8-reusable-fieldsets-and-batch-step-fields.md` and `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`, which consume the module. The `pick` helpers already exist.

## Requirements

16. "Within that object a `pick` value is a JSON array of checked labels, or the plain typed alternative string, and every other kind's value is a string" (user answer: "pick values stay arrays, every other kind is a string"). The module returns the id-keyed record in the `string | string[]` value shape; text serialization lands in `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md`.
20. **Next** is enabled only once the current step has a valid answer (user answer: "Next is enabled once that step has a valid answer"). The pure module exposes a per-step validity decision the form reads.
21. Answers already given are kept when the human goes **Back** (user answer: "answers are kept when going Back").
24. "A blank `ask` field inside a batch is a valid answer" (user answer: "Blank counts"). The step logic must not treat `""` as an invalid `ask` value.
24a. A blank `ask` field inside a batch "reaches the agent as `""` under its id" (source plan Requirement 24, user answer: "Blank counts"). The assembled record carries `""` as that step's value.
32. "A mounted panel seeds its step and answers from the server draft only when it mounts for that batch id, and a later snapshot never overwrites what the human is entering" (user answer: "Seed on mount"). This module supplies the draft value to seed; the mount-only gating is `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`.

## Design decisions

- A new `web/src/shared/questions/batch-steps.ts` holds only pure functions, named after the verbs in `pick-selection.ts`: `isStepSubmitEnabled` takes a step view and its current input and returns the validity decision the form reads for **Next**; `stepAnswer` takes the same two and returns that step's `string | string[]` value, or nothing when the step has no value; `assembleBatchAnswer` takes the ordered step views and their inputs and returns one id-keyed record with one value per step; `seedStepFromDraft` takes a step view and the batch draft and returns that step's initial input. Describe each contract in prose, with no hook prefix, no React import, and no function bodies. The batch view types arrive from `@shared/protocol` (`web/tsconfig.json:14` `"@shared/*": ["../src/*"]`), and a relative import of the sibling module stays extensionless per `eslint.config.mjs:170` `'import-x/extensions': ['error', 'never', { css: 'always' }]`. The file stays in the existing `web/src/shared/questions/` feature directory with its test colocated, per `ai/guidelines/react-code-organization.md:9` "## 1. Organize by feature, not by file type".
- Validity is decided by kind with no rule restated. For `ask`, `approve`, and `choose` the module calls the exported `refusesQuestionAnswer` delivered by `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md`, passing the step's `kind`, `options`, `choices`, and `max` plus its current answer, and negates the verdict: a blank `ask` `""` is valid (Requirement 24), an `approve` label absent from `options` is not, and a whitespace-only `choose` is not. For `pick` it calls `isPickSubmitEnabled(state, step)` and builds the answer with `pickAnswer(state, step)`, since `pick-selection.ts` already owns label membership, the cap, and typed-text trimming; the over-cap case is the one that disables **Next**.
- `assembleBatchAnswer` omits a step that has no value at all (nothing chosen for `approve` or `choose`), so a draft never carries a value `validateBatchDraft` would refuse. An empty `ask` string and an empty `pick` list are values rather than missing ones and are kept, matching the shared check that accepts both. The record the module returns, unlike the draft, carries one value for every step so the server's completeness check sees every caller id (source plan Requirement 25).
- `seedStepFromDraft` reads the draft's saved answers: `ask` seeds its text including `""`, `approve` and `choose` select a saved label, and a `choose` value that is not a declared label selects `CUSTOM_ANSWER_LABEL` and puts that text in the typed field, per the source plan's seed decision at `let-one-question-call-ask-several-questions-at-once.md:64` "a `choose` value that is not a label seeds the `Type your own answer` row with that text". A `pick` value seeds through `initialPickSelection` plus the existing setters in `pick-selection.ts`: a list sets the checked labels, a typed string sets the alternative row. The shared reserved label is imported, not copied: `src/shared/question-choice.ts:5` `export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`.
- Answers live in the form's own component state, a `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md` concern; this module only supplies the value to restore when the form mounts for a batch (Requirement 21). Seeding happens only on that mount; deciding when to call the seed function is the form's job, not this module's.
- Ordering: land after `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md` and `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md`, which supply its imports, and before the step fields and form subplans, which consume it. Each step below leaves the tree green at its own commit because no production consumer imports the module until those subplans land.

## Preserved behavior

1. The pure `pick` helpers keep their verdicts: `web/src/shared/questions/pick-selection.ts:16` `initialPickSelection` seeds from `defaultOptions`, `web/src/shared/questions/pick-selection.ts:49` `isPickSubmitEnabled` refuses a checked count above `max`, and `web/src/shared/questions/pick-selection.ts:59` `pickAnswer` returns checked labels or trimmed typed text. Negative assertion: `batch-steps.ts` must not copy, widen, or replace any pick rule, and the helpers' tests must stay green unchanged. Test that pins it: `web/src/shared/questions/pick-selection.test.ts:126` "is disabled while more labels are checked than the cap allows" (representative of that colocated `web/src/**/*.test.ts` file).

## Assumptions

1. Pure `pick` selection logic already exists and is reused rather than copied: `web/src/shared/questions/pick-selection.ts:16` `initialPickSelection`, `web/src/shared/questions/pick-selection.ts:49` `isPickSubmitEnabled`, and `web/src/shared/questions/pick-selection.ts:59` `pickAnswer`.
2. The batch view, its ordered per-question views, and its optional draft are delivered by `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md`, declared beside today's `src/protocol/tab.ts:74` `export type PendingQuestionView = {`; an absent draft means start at step 0 with no saved answers.
3. A draft answer uses the same `string | string[]` shape as a final answer, so a step seeds from it directly: `src/protocol/core-rpc.ts:34` `answer: string | string[] | null` (with `null` reserved for cancel) and the draft record delivered by subplan 2, whose values carry that union without `null`.
4. A blank `ask` answer is valid today: `web/src/shared/questions/FreeTextQuestionForm.tsx:20` `onSubmit(answer);` runs with no blank check.
5. Components must not decide business rules: `ai/guidelines/react-code-organization.md:53` "Components render; they do not decide".
6. The per-question value check is one exported function delivered by `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md`, combining today's `src/shared/question-choice.ts:51` `export function validatePickAnswer(` with the manager's refusal rules; `validateBatchDraft` calls that same check once per draft value.

## Existing functionality

1. The pure pick selection helpers: `web/src/shared/questions/pick-selection.ts:16` `initialPickSelection`, `web/src/shared/questions/pick-selection.ts:49` `isPickSubmitEnabled`, and `web/src/shared/questions/pick-selection.ts:59` `pickAnswer`.
2. The reserved typed-answer label shared by server and client: `src/shared/question-choice.ts:5` `export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`, imported by the client at `web/src/shared/questions/pick-selection.ts:2` `import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';`.
3. The shared wire contract that re-exports the view types: `src/protocol.ts:129` `export type {`.
4. The client alias that resolves `@shared/protocol` to that one contract: `web/tsconfig.json:14` `"@shared/*": ["../src/*"]`.
5. The single pending view whose kind fields a step view carries: `src/protocol/tab.ts:74` `export type PendingQuestionView = {`, with `kind: QuestionKind;` at `:77` and `max?: number;` at `:88`.
6. The client test convention for pure question logic: `web/src/shared/questions/pick-selection.test.ts:27` `describe('initialPickSelection', () => {`.
7. The feature directory that owns the new module and its colocated test: `ai/guidelines/react-code-organization.md:9` "## 1. Organize by feature, not by file type".

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`; each step leaves the tree green at its own commit.

1. Create `web/src/shared/questions/batch-steps.ts` with the four pure exports named in Design decisions — `isStepSubmitEnabled`, `stepAnswer`, `assembleBatchAnswer`, and `seedStepFromDraft`. Describe each contract in prose (inputs, kind-specific verdict or value, and what an absent value means) with no hook prefix, no React import, and no function bodies. Import the batch view types from `@shared/protocol`, `CUSTOM_ANSWER_LABEL` and `refusesQuestionAnswer` from `@shared/shared/question-choice`, and the pick helpers from the sibling `pick-selection` module with no extension. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the tree stays green because no production consumer imports the module yet.
2. Add the colocated `web/src/shared/questions/batch-steps.test.ts` covering the scenarios in Tests, and confirm the existing `web/src/shared/questions/pick-selection.test.ts` is unchanged. Build command and green check: `$janissary/scripts/run.mjs check-diff`; every existing pick-selection case must pass, proving the module delegates to those helpers rather than replacing them.

## UI design

1. None found. This subplan supplies pure logic to a component built in `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`; it adds no surface of its own.

## Tests

- New `web/src/shared/questions/batch-steps.test.ts` (colocated `web/src/**/*.test.ts`): `isStepSubmitEnabled` gates **Next** for each kind — a blank `ask` step valid with `""` (Requirements 20, 24, 24a), a declared `choose` label and an `approve` label in `options` valid while a whitespace-only `choose` and an undeclared `approve` label are not (Requirement 20), and a `pick` step disabled while more labels are checked than `max` (Requirement 20).
- Same file: `assembleBatchAnswer` returns a record keyed by each step's caller id with a `pick` list intact and a typed `pick` alternative kept as a string, and a one-question batch still returns a record keyed by that one id (Requirement 16); a step with no value is absent from the draft while the record carries every id (Requirement 16).
- Same file: `seedStepFromDraft` restores a saved `ask` text including `""`, an `approve` label, a declared `choose` label, a `choose` typed value into the `CUSTOM_ANSWER_LABEL` row, and a `pick` selection (Requirement 32).
- The existing `web/src/shared/questions/pick-selection.test.ts` keeps passing unchanged, pinning Preserved behavior 1 — that the batch logic reuses rather than replaces the pure `pick` helpers.

## Out of scope

1. Rendering any step control; that lands in `let-one-question-call-ask-several-questions-at-once-8-reusable-fieldsets-and-batch-step-fields.md`.
2. Sending a draft or an answer over the wire; that lands in `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`.
3. Deciding when seeding happens on mount; that is `let-one-question-call-ask-several-questions-at-once-9-batch-question-form.md`'s concern.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Reading-based check: read `web/src/shared/questions/batch-steps.ts` and `web/src/shared/questions/batch-steps.test.ts` and confirm no React import, no `use` prefix on a plain function, exactly the four named pure exports, that every `pick` decision delegates to `pick-selection.ts`, that non-`pick` validity calls `refusesQuestionAnswer` once instead of restating its rules, and that `choose` seeding uses the imported `CUSTOM_ANSWER_LABEL` rather than a literal. A reader should find a blank `ask` step reported valid with `""`, an over-cap `pick` step disabled, a record keyed by caller ids with the `pick` list intact, and a `choose` typed value seeding the custom-answer row. A failure looks like a copied `pick` rule, a blank check on `ask`, a hard-coded `Type your own answer` string, or a record keyed by step index instead of caller id.
