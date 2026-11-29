# Add batch view types alongside the single question view

**Complexity: 2/10** — ~45 added lines across 3 files, 2 requirements, 3 new types (p=4.22)

## Goal

The panel needs a wire shape for a pending batch before any manager or client can render one. This subplan declares the batch view and draft types in the one shared protocol module and adds a temporary optional field to the tab view that no builder populates yet. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. There is no API dependency on `let-one-question-call-ask-several-questions-at-once-1-shared-question-value-check.md`: both land before `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md`, which needs both.

## Requirements

3. "A batch may contain `ask`, `approve`, `choose`, and `pick` questions" (user answer: "All four"). The step view's `kind` is the existing `QuestionKind` union, so all four kinds are representable without a new discriminant.
3a. "add the new field or symbol alongside the old one, migrate consumers in the next subplan, and remove the old one in a third, with each step green on its own" (`ai/tasks/planning/decompose-plan.md:55`). At this commit `pendingBatch` is unpopulated everywhere: `buildTabView` emits no value for it even when a single question is pending.

## Design decisions

- `src/protocol/tab.ts` gains three type declarations beside `PendingQuestionView`: `PendingBatchQuestionView`, `PendingBatchDraft`, and `PendingBatchView`. `PendingBatchView` carries `kind: 'batch'`, `tab` (the owning tab label), `id` (the batch entry's server-assigned queue id, not a caller-supplied id — `src/questions.ts:41` `this.nextId++`), `questions` (the ordered list of step views), and `draft`. The client echoes `id` on `answerQuestion` and `updateQuestionDraft`; the answer record is keyed instead by the per-question caller ids. `questions` is ordered but may be empty at the type level — batch shape validation belongs to `let-one-question-call-ask-several-questions-at-once-3-batch-validation-and-formatting.md`.
- A `PendingBatchQuestionView` carries the caller's `id`, a required `header`, the question text in `question`, `kind: QuestionKind`, and the same optional kind fields the single view declares at `src/protocol/tab.ts:80`–`:88` (`options`, `choices`, `defaultOption`, `defaultOptions`, `max`), so a step can reuse the form controls that read those names (`web/src/shared/questions/ChoiceQuestionForm.tsx:6` `question: PendingQuestionView;`, `web/src/shared/questions/PickQuestionForm.tsx:18` `choices?: PendingQuestionView['choices'];`). It is a distinct type from `PendingQuestionView`: its `id` is the caller's per-question id rather than the server's `question-N`, and it adds `header`. It does not repeat `tab`; the batch view's `tab` is the tab for every step.
- A `PendingBatchDraft` carries `step`, a zero-based index into `questions` (the form displays `step + 1` as `Question <n> of <total>`), and `answers`, a record from each caller's question id to the existing `string | string[]` value shape (`src/protocol/core-rpc.ts:34` `answer: string | string[] | null`). `PendingBatchView.draft` is optional and absent until the human leaves a step with **Next** or **Back**; an absent draft means start at step 0 with no saved answers.
- The three new types are re-exported from `src/protocol.ts` in the existing `export type { … } from './protocol/tab.js';` block beside `PendingQuestionView` (`src/protocol.ts:129` and `:136`), keeping the `.js` extension required by `eslint.config.mjs:135`. The client reaches them through `@shared/protocol`, which maps to `src/protocol.ts` (`web/tsconfig.json:14` `"@shared/*": ["../src/*"]`, `web/vite.config.ts:51` alias); no local mirror is created under `web/src/`.
- `TabViewBase` (`src/protocol/tab.ts:95`) and `BuildTabViewContext` (`src/tab/view.ts:42`) each gain an optional `pendingBatch?: PendingBatchView` beside `pendingQuestion`. `src/tab/view.ts` imports the new type directly from its defining module (`../protocol/tab.js`) per `ai/guidelines/imports-and-barrel-files.md`; it does not destructure `pendingBatch` in `buildTabView` or add it to the returned `TabViewBase` at this commit. This is leg one of the additive three-step transition: leg two populates the field in `let-one-question-call-ask-several-questions-at-once-5-batch-view-projection.md`, and leg three folds it into a `pendingQuestion` union in `let-one-question-call-ask-several-questions-at-once-11-unify-pending-question-union.md`.
- Keeping `pendingQuestion` typed `PendingQuestionView | undefined` here is deliberate: widening it now would break every panel consumer that passes it into a form typed for a single question (`web/src/shared/questions/QuestionPanel.tsx:13` `question: PendingQuestionView;`), and those consumers cannot be updated until the batch form exists.

## Preserved behavior

1. A single pending question still reaches the client on `pendingQuestion` with its existing fields, while `pendingBatch` stays unset. Negative assertion: the change must not move, widen, or replace that single-question value, and must not populate `pendingBatch` as a side effect in `buildTabView`. Test that pins it: `src/tab/view.test.ts` "exposes the tab pending question" (`:708`).
2. The full-snapshot path still reads one pending question per tab from the question manager. Negative assertion: adding the optional field must not add a second lookup or change which manager method supplies the single view. Test that pins it: `src/tab/view.test.ts` "reads each tab's pending question from the question manager" (`:964`).

## Assumptions

1. Wire types have one definition in the server protocol module and are re-exported from `src/protocol.ts`: `src/protocol.ts:129` `export type {`, `PendingQuestionView,` at `:136`, and the defining source at `src/protocol.ts:141` `} from './protocol/tab.js';`.
2. The client resolves `@shared/protocol` to that one module: `web/tsconfig.json:14` `"@shared/*": ["../src/*"]` and `web/vite.config.ts:51` `alias: { '@shared': fileURLToPath(new URL('../src', import.meta.url)) }`.
3. The single pending view declares the kind fields a step must carry: `src/protocol/tab.ts:74` `export type PendingQuestionView = {`, with `kind: QuestionKind;` at `:77`, `question: string;` at `:78`, and `max?: number;` at `:88`.
4. The four question kinds are one union: `src/protocol/tab.ts:65` `export type QuestionKind = 'ask' | 'approve' | 'choose' | 'pick';`.
5. A tab view exposes its pending question as an optional field on the base shape: `src/protocol/tab.ts:132` `pendingQuestion?: PendingQuestionView;`.
6. The manager assigns every queue entry a server-side id: `src/questions.ts:41` `this.nextId++` — so the wire batch `id` is not a caller-supplied id.
7. An answer value is `string | string[]`, with `null` reserved for cancel: `src/protocol/core-rpc.ts:34` `| { method: 'answerQuestion'; params: { tab: string; id: string; answer: string | string[] | null } }`.
8. A server module already imports a wire type directly from its defining file with a `.js` extension: `src/questions.ts:2` `import type { QuestionChoice } from './protocol/tab.js';`.

## Existing functionality

1. The shared wire contract module that declares and re-exports view types: `src/protocol.ts:129` `export type {`.
2. The tab view type file that owns the presentation shapes: `src/protocol/tab.ts:74` `export type PendingQuestionView = {`.
3. The single pending view's kind fields that a step view reuses: `src/protocol/tab.ts:77` `kind: QuestionKind;` through `src/protocol/tab.ts:88` `max?: number;`.
4. The four-kind union reused as the step kind: `src/protocol/tab.ts:65` `export type QuestionKind = 'ask' | 'approve' | 'choose' | 'pick';`.
5. The tab-view builder's context type, which will carry the new field later: `src/tab/view.ts:42` `export type BuildTabViewContext = {`.
6. The direct-import precedent for a type defined in `src/protocol/tab.ts`: `src/questions.ts:2` `import type { QuestionChoice } from './protocol/tab.js';`.
7. The tests that pin the additive field leaving single-question projection alone: `src/tab/view.test.ts:708` `exposes the tab pending question` and `src/tab/view.test.ts:964` `reads each tab's pending question from the question manager`.

## Implementation steps

1. In `src/protocol/tab.ts`, declare `PendingBatchQuestionView`, `PendingBatchDraft`, and `PendingBatchView` beside `PendingQuestionView`, with one comment per field following the neighboring view types. Use the field names and decisions above: the step carries `id`, `header`, `question`, `kind`, and the five optional kind fields; the draft carries `step` and `answers`; the batch carries `kind: 'batch'`, `id`, `tab`, `questions`, and optional `draft`. No runtime value is added. The file has 92 code lines under the `max-lines` rule that skips blanks and comments (`eslint.config.mjs:62`), so the three declarations fit without extraction. Build command and green check: `$janissary/scripts/run.mjs check-diff`; no consumer changes in this step, so the tree stays green.
2. Re-export the three types from the existing `export type { … } from './protocol/tab.js';` block in `src/protocol.ts` beside `PendingQuestionView`, keeping the `.js` extension. Add the optional `pendingBatch` field to `TabViewBase` in `src/protocol/tab.ts` and to `BuildTabViewContext` in `src/tab/view.ts`, adding a direct type-only import of `PendingBatchView` from `../protocol/tab.js` in the latter; do not destructure it in `buildTabView` or add it to the returned object. Add the one `src/tab/view.test.ts` case from Requirement 3a. Build command and green check: `$janissary/scripts/run.mjs check-diff`; every existing consumer still compiles because the field is optional and unpopulated, and `src/tab/view.ts` has 175 code lines so it stays under the same limit.

## UI design

1. None found. This subplan declares data shapes only; the step panel is built in `let-one-question-call-ask-several-questions-at-once-8-reusable-fieldsets-and-batch-step-fields.md` and wired in `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.

## Tests

- `src/tab/view.test.ts` (colocated `src/**/*.test.ts`): add one case asserting that a tab view built with a single pending question exposes `pendingQuestion` unchanged and has no `pendingBatch` value (Requirement 3a). The existing "exposes the tab pending question" and "reads each tab's pending question from the question manager" cases keep passing and pin Preserved behavior 1 and 2.
- No other behavior needs a new test: this subplan declares types and one optional, unpopulated field. `$janissary/scripts/run.mjs check-diff` runs `npm run typecheck:diff` over both `src/` and `web/src/`, proving that the single wire contract still resolves from both sides through `@shared/protocol` and that no consumer broke on the optional field.

## Out of scope

1. Populating `pendingBatch` from a manager; that lands in `let-one-question-call-ask-several-questions-at-once-5-batch-view-projection.md`.
2. Widening `pendingQuestion` into a union and removing `pendingBatch`; that is the final migration in `let-one-question-call-ask-several-questions-at-once-11-unify-pending-question-union.md`.
3. Any answer validation, draft storage, or RPC change.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Reading-based check: read `src/protocol/tab.ts`, `src/protocol.ts`, and `src/tab/view.ts` and confirm the three new types are declared once in the tab protocol module and re-exported from `src/protocol.ts`, that `@shared/protocol` resolves to that one module (`web/tsconfig.json:14`, `web/vite.config.ts:51`), that `pendingQuestion` is still typed for a single question, and that `pendingBatch` is optional on both the base view and the builder context but is neither destructured nor emitted by `buildTabView`. A reader should find no second copy of any of these shapes under `web/src/` and no production caller populating `pendingBatch`. A failure looks like a local mirror type under `web/src/`, a widened `pendingQuestion`, or a `pendingBatch` value in a built tab view.
