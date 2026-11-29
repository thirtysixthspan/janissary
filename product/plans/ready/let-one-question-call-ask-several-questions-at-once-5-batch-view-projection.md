# Project the pending batch and its draft into the tab view

**Complexity: 2/10** — ~3 added production lines, 2 files, 3 requirements, 4 scenarios (p=3.92)

## Goal

The saved step and answers must reach the client inside the tab snapshot so they survive a tab switch and a page reload. This subplan connects the manager's batch projection to the tab view fields added earlier, without changing the type a single question uses. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md` for the `PendingBatchView` type and the additive `pendingBatch` fields, and on `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md` for `pendingBatchFor` and the server-held draft; land it after both. No client consumer reads the new field until `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`, and `let-one-question-call-ask-several-questions-at-once-11-unify-pending-question-union.md` folds it into the final union.

## Requirements

28. Switching away from a tab with a pending batch and back returns to the step the human last moved to with **Next** or **Back** (user answers: "Keep step + answers", "Next/Back only"). The tab view must carry the saved step.
29. Switching away and back keeps the answer of every step the human left with **Next** or **Back** (user answers: "Keep step + answers", "Next/Back only"). The tab view must carry the saved answers.
31. The saved step and answers also survive a page reload while the batch is pending (user answer: "Server-held draft … so they also survive a page reload"). Because the draft lives on the server `Questions` entry, a fresh snapshot after reload carries it; a server restart still clears it.

## Design decisions

- `src/tab/view-operations.ts` supplies `pendingBatch: managers.questions.pendingBatchFor(tab.label)` next to the existing `pendingQuestion` call, so the full snapshot (`buildTabViews` at `src/tab/view-operations.ts:22`) and the single-tab update (`managerTabView` at `src/tab/view-operations.ts:75`) cannot disagree about what a tab shows.
- `src/tab/view.ts` copies the optional field from `BuildTabViewContext` into the object returned by `buildTabView`, exactly as it does for `pendingQuestion` at `src/tab/view.ts:177`. No new state is introduced on the tab record; the server remains the single source of truth per `ai/guidelines/architecture-principles.md` §1. After subplan 2 the file is about 175 code lines, so the two added lines stay under the 200-line `max-lines` at `eslint.config.mjs:62`; no extraction is needed.
- `pendingQuestion` stays typed for a single question. The client consumes `pendingBatch` only after `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`, and the two fields collapse into the final union in `let-one-question-call-ask-several-questions-at-once-11-unify-pending-question-union.md`.
- The server-held draft and the dirty-on-draft callback come from subplan 4; this subplan adds no callback and no event. A fresh state broadcast built by `buildManagedTabView` then carries the saved step and answers on `pendingBatch`, with no client mutation of that state.

## Preserved behavior

1. A single pending question still reaches the client on `pendingQuestion` with its single-question shape when a snapshot is built through the manager. Negative assertion: adding `pendingBatch` must not widen, retype, move, or replace the `pendingQuestion` value, and the manager's single-question lookup stays untouched. Test that pins it: `src/tab/view.test.ts:712` `expect(view.pendingQuestion).toEqual(pending);` ("exposes the tab pending question").

## Assumptions

1. After subplan 4 lands, the manager exposes the batch projection through `pendingBatchFor` beside the single-question projection: `src/questions.ts:59` `pendingFor(tab: string): PendingQuestionView | undefined`.
2. The tab view builder is the one place that assembles a wire view from the context values it receives: `src/tab/view.ts:82` `export function buildTabView(tab: Tab, {`.
3. One function builds both the full snapshot and the single-tab update, so a change here reaches both: `src/tab/view-operations.ts:27` `export function buildManagedTabView(`, called from `buildTabViews` at `:22` and `managerTabView` at `:75`.
4. After subplan 2 lands, the additive field sits on the base view beside the existing single field: `src/protocol/tab.ts:132` `pendingQuestion?: PendingQuestionView;`.
5. After subplan 2 lands, the builder context carries the same optional field beside the existing single field: `src/tab/view.ts:50` `pendingQuestion?: PendingQuestionView;`.
6. A question entry is in-memory only: `src/questions.ts:31` `export class Questions` holds `private active = new Map` at `:32` and `private queued = new Map` at `:33` and writes nothing to disk, so a page reload replays the server-held draft while a server restart does not.

## Existing functionality

1. The manager-side projection of the visible pending entry: `src/questions.ts:59` `pendingFor(tab: string): PendingQuestionView | undefined`.
2. The tab-view context port that already carries `pendingQuestion`: `src/tab/view.ts:50` `pendingQuestion?: PendingQuestionView;`.
3. The single assembly point used by full and targeted snapshots: `src/tab/view-operations.ts:31` `const view = buildTabView(tab, {`.
4. The direct builder test that pins the single-field copy: `src/tab/view.test.ts:712` `expect(view.pendingQuestion).toEqual(pending);`.
5. The manager-path test that pins the per-tab lookup: `src/tab/view.test.ts:962` `reads each tab's pending question from the question manager`.
6. The test stub whose manager override supplies the single projection, to be extended here with `pendingBatchFor`: `src/tab/view.test.ts:763` `pendingFor?: (label: string) => PendingQuestionView | undefined;`.

## Implementation steps

Land after `let-one-question-call-ask-several-questions-at-once-2-protocol-batch-view-types.md` (type and additive fields) and `let-one-question-call-ask-several-questions-at-once-4-questions-manager-batches.md` (`pendingBatchFor` and the server-held draft). Each step's build command is `$janissary/scripts/run.mjs check-diff`, and that same command is the check that proves the step green.

1. In `src/tab/view-operations.ts`, add `pendingBatch: managers.questions.pendingBatchFor(tab.label)` beside the existing `pendingQuestion: managers.questions.pendingFor(tab.label),` at `src/tab/view-operations.ts:39` in `buildManagedTabView`. Both the full snapshot (`buildTabViews` at `:22`) and the single-tab update (`managerTabView` at `:75`) go through this one builder. In the same commit extend the `remoteManagers` stub in `src/tab/view.test.ts:763` with a default `pendingBatchFor` returning `undefined`, otherwise every existing view test throws on a missing method. Build command and green check: `$janissary/scripts/run.mjs check-diff`; a tab with no batch projects `undefined`, so no existing assertion changes once subplan 4 has landed.
2. In `src/tab/view.ts`, destructure `pendingBatch` from `BuildTabViewContext` in `buildTabView` (`src/tab/view.ts:82`) and include it in the returned `TabViewBase` object (`src/protocol/tab.ts:95` `export type TabViewBase = {`) beside `pendingQuestion` at `src/tab/view.ts:177`, copying it exactly as the single field is copied. Build command and green check: `$janissary/scripts/run.mjs check-diff`; typecheck confirms the shared optional field is the only new shape and no client file needs editing.

## UI design

1. None found. This subplan changes the snapshot's data only; the panel that reads the saved step is built in `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.

## Tests

- `src/tab/view.test.ts` (colocated `src/**/*.test.ts`): extend the `remoteManagers` stub (`:763`) with a `pendingBatchFor` override and add a case where it returns a draft-bearing batch; assert the built view's `pendingBatch` carries that saved step and answers (Requirements 28 and 29), that a tab with no batch has no `pendingBatch` value, and that the preserved single-question cases at `:712` and `:962` still pass.
- `src/controller/create-managers.test.ts`: subplan 4's `createManagers question-pending wiring` case (`src/controller/create-managers.test.ts:46`) pins that a draft update records no notification and no unread badge; the broadcast payload itself is pinned by the view test above, so this subplan adds no duplicate test here (Requirement 31).

## Out of scope

1. Seeding the mounted form from the draft; that is a client concern in `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.
2. Removing the current step's unsaved input on a tab switch; that behavior is delivered by `let-one-question-call-ask-several-questions-at-once-8-batch-question-form.md` and `let-one-question-call-ask-several-questions-at-once-10-batch-panel-wiring.md`.
3. Persisting a batch across a server restart; questions remain in memory (`src/questions.ts:31` `export class Questions`).
4. Widening `pendingQuestion` or changing its type; it stays `PendingQuestionView | undefined` until `let-one-question-call-ask-several-questions-at-once-11-unify-pending-question-union.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check against the running app: build and start it with `npm run build` and `node bin/janus.mjs --no-open <scratch project dir>` as described in `ai/tasks/workspace/start-application.md`, connect, open a tab, and type `question ask "Anything?"`. The single-question panel still renders and answers normally; no batch panel appears and no extra field changes what the reader sees. A failure looks like a missing panel, a changed answer, or a duplicated `Question from <tab>` notification. No batch command exists until subplan 12 and no panel until subplan 10, so the new field is not user-visible at this commit; its population is checked in item 3.
3. Reading-based check plus a focused test run: read `src/tab/view-operations.ts` and `src/tab/view.ts` and confirm `pendingBatch` is populated from `pendingBatchFor` in the one shared builder and copied into the returned view beside `pendingQuestion`, with no client mutation of that state and no new state on the tab record. In `src/tab/view.test.ts`, a reader should find a draft-bearing batch in the built view with its saved step and answers intact and no `pendingBatch` on a tab without a batch. A failure looks like a second builder, a dropped draft, or a view test throwing because the stub lacks `pendingBatchFor`.
