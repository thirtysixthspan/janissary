# Document the batch question panel in the key and question help

**Complexity: 1/10** — 0 added production lines, 0 production files, 3 requirements (p=2.56, below the 3.461 threshold for 2)

## Goal

The key help page and the question help page describe only the single question panels. A user reading the Escape row in `help/keys.md` cannot learn that Escape cancels a whole batch, and a user reading the Shift+Tab row cannot learn that Shift+Tab moves through a batch step's controls. The opening summary in `help/question.md` also leaves the batch panel out. This plan adds the batch panel's verified behavior to those two help pages, in their existing style, so the help matches the shipped behavior and the functional spec. No behavior changes.

## Requirements

1. The Escape row in `help/keys.md` names batch panels alongside the free-text, approval, and choice panels, because the spec states that "Escape from inside the panel cancels a free-text, approval, or choice question, or the whole batch" (`product/specs/agent-questions.md:104`).
2. The Escape row states that Escape in a batch cancels the whole batch and not only the current step, because the same spec line says "or the whole batch" and `cancelBatch` answers the batch with `null` (`web/src/shared/questions/QuestionPanel.tsx:57`).
3. The Shift+Tab row in `help/keys.md` adds a batch-step clause: in a batch step Shift+Tab steps among that step's controls and the enabled Back, Next or Submit, and Cancel buttons, because the spec says "Tab and Shift+Tab wrap through the current step's controls and the enabled footer controls" (`product/specs/agent-questions.md:76`).
4. The opening summary sentence of `help/question.md` names a batch of several questions stepped through in one panel, alongside the free-text, approval, single-choice, and multi-select forms it already names.
5. Every other word of the Escape row and the Shift+Tab row, and every other row of `help/keys.md`, stays unchanged.
6. The added help text names only behavior the code and spec already provide. It does not describe Escape for pick panels, which the spec also leaves unnamed.

## Design decisions

- The help edits describe existing behavior only. The batch panel's Escape, Shift+Tab, Back, Next, Submit, and Cancel behavior was verified at HEAD against `QuestionPanel.tsx`, `BatchQuestionForm.tsx`, `form-tab-stops.ts`, and `product/specs/agent-questions.md`, and they agree.
- Next, Back, and Submit get no new key-table rows. The entry names only the Escape and Shift+Tab rows, and the Shift+Tab clause names the footer buttons so the controls are discoverable. Enter-to-advance is not added because it is not a key row the entry asks for.
- Pick panels also cancel on Escape in code, but neither the Escape row nor the spec names them. Adding pick is a separate gap and is out of scope here, so it is recorded rather than fixed.
- The functional spec already documents the batch behavior (`product/specs/agent-questions.md:52`, `:76`, `:104`), so the spec is unchanged.
- User and developer documentation under `documentation/` is not touched, per `update-documentation.md`.

## Preserved behavior

1. The keys help page still prints as `### Key Bindings` with its global table and its Shell tab controls section, and it gains no new heading and loses no section, pinned by `prints all key tables only from help keys` in `src/commands.test.ts`.

## Assumptions

1. The batch Escape path reaches the batch cancel: `web/src/shared/questions/QuestionPanel.tsx:67` defines `onContentKeyDown` to call `onCancel()` on `'Escape'`, and `:91` passes it to `BatchQuestionForm` as `onKeyDown`, where `web/src/shared/questions/BatchQuestionForm.tsx:125` calls `onKeyDown?.(event)` before any other handling.
2. `cancelBatch` sends `answer: null` for the whole batch: `web/src/shared/questions/QuestionPanel.tsx:57` `const cancelBatch` and `:89` `onCancel={cancelBatch}`.
3. Shift+Tab wraps through the step's enabled controls: `web/src/shared/questions/BatchQuestionForm.tsx:124` `onFormKeyDown` builds `formTabStops(form)` at `:129` and moves focus between the first and last stop.
4. Disabled footer buttons are excluded from the wrap set: `web/src/shared/questions/form-tab-stops.ts:5` `'button:not(:disabled)'`, and `BatchQuestionForm.tsx:172` disables Back on the first step and `:173` disables Next or Submit until the step is valid.
5. The Cancel footer button cancels the whole batch: `web/src/shared/questions/BatchQuestionForm.tsx:174` `onClick={onCancel}`, where `onCancel` is `cancelBatch` as passed at `QuestionPanel.tsx:89`.

## Existing functionality

1. The `help <page>` command serves each markdown file under `help/` verbatim as a page, and `src/commands.test.ts` reads the `help keys` output through `outputText('help keys')`.
2. The table-row convention for key bindings in `help/keys.md`, where each row is `| \`Key\` | Action |` with a single action cell, as seen at `help/keys.md:17` `| \`Shift+Tab\` |` and `:18` `| \`Escape\` |`.
3. The existing question help summary sentence at `help/question.md:3` `Open an answer panel for a free-text question, a one-click approval, ...`, which the batch clause extends in the same sentence.

## UI design

No UI changes. The user-visible surface is the help text itself, shown by `help keys` and `help question` in the terminal. The help rows keep their table shape and the question summary keeps its one-sentence form.

## Tests

This plan changes no application behavior and introduces no code, so it adds no tests. Documentation tests are not introduced. The existing `prints all key tables only from help keys` test in `src/commands.test.ts` must stay green, and `check-diff` runs it.

## Out of scope

- Pick panel Escape behavior, which is not named in the help or the spec.
- Any change to `product/specs/agent-questions.md`, which already describes the batch behavior.
- Any change to `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Changes to `help/commands.md`, since no command, flag, or syntax changes.
- Behavior changes of any kind.

## Implementation steps

1. Edit the Escape row of `help/keys.md` so it names batch panels alongside free-text, approval, and choice questions, and states that a batch cancels as a whole rather than only its current step, keeping the input-method clause unchanged.
2. Edit the Shift+Tab row of `help/keys.md` so it adds, after its existing choice-panel clause, a batch-step clause naming that step's controls and its enabled Back, Next or Submit, and Cancel buttons, keeping every other word unchanged.
3. Edit the opening summary sentence of `help/question.md` so it also names a batch of several questions stepped through in one panel.
4. Run `$janissary/scripts/run.mjs check-diff` and confirm the help test in `src/commands.test.ts` stays green.

Each step leaves the tree green, because the help files have no code path other than the help test, which step 4 runs.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It should report no lint, typecheck, or test regression, and the help test in `src/commands.test.ts` should pass.

Manual reading-based check: run `help keys` and confirm the Escape row names batch and says it cancels the whole batch, and that the Shift+Tab row names a batch step's controls, Back, Next or Submit, and Cancel. Then open `web/src/shared/questions/QuestionPanel.tsx` and confirm `onContentKeyDown` reaches `cancelBatch` through `BatchQuestionForm`, and open `web/src/shared/questions/BatchQuestionForm.tsx` and confirm Shift+Tab wraps across `formTabStops`. A failure would be a help row that names a control or key the code does not wire, or an Escape row that claims pick panels.

Run `help question` and confirm the opening sentence names the batch form. A failure is a summary that still lists only the four single-question forms.
