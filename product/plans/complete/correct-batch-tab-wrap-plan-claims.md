# Correct the completed plan's claim that the batch Tab wrap uses tabbable

**Complexity: 1/10** — no production lines or files, 5 requirements, 0 scenarios (p=2.84)

## Goal

The completed plan `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md` says the batch form's step-level Tab wrap uses `tabbable@6.5.0` as a new direct dependency. Commit 2efb8a19 removed that dependency, and the shipped form hand-writes the wrap over the stop list in `web/src/shared/questions/form-tab-stops.ts`. This plan corrects the sentences in that completed plan that still say otherwise, so a reader who trusts the plan does not re-add `tabbable` or treat it as the design. It changes no code.

## Requirements

1. The Design decisions bullet in the completed plan that says the batch form's step-level Tab wrap "uses `tabbable@6.5.0` as a new direct dependency" says instead that the wrap is hand-written and adds no dependency.
2. That same Design decisions bullet names `web/src/shared/questions/form-tab-stops.ts` as the module holding the batch form's Tab stop list.
3. The Implementation steps bullet that says "Gate the dependency with `$janissary/scripts/run.mjs check-malicious-package tabbable@6.5.0`, then add `tabbable` at `6.5.0` to `package.json` dependencies" says instead that no dependency is added for the batch Tab wrap.
4. The Implementation steps bullet for `web/src/shared/questions/` that says the batch form "wraps Tab with `tabbable`" says instead that it wraps Tab by hand over the stop list in `web/src/shared/questions/form-tab-stops.ts`.
5. No other sentence in any completed plan changes. The historical anchor records in `product/plans/complete/correct-pull-request-description-anchors.md` stay as written.

## Design decisions

- Only sentences that claim the batch Tab wrap uses `tabbable` are corrected, and each corrected sentence names the hand-written wrap and its stop-list module instead (see Assumption 1 and Assumption 3).
- The anchor plan's `tabbable` parentheticals describe `web/src/shared/questions/BatchQuestionForm.tsx:134` as it stood when the anchors were rewritten, before commit 2efb8a19. They are historical records of that fix and are not claims about the shipped wrap, so they stay unchanged (see Assumption 2).
- The corrected bullets keep their user answers and research links, because those record why the decision was reached, and only the wrap's mechanism changes.

## Preserved behavior

1. The batch form's Tab stops remain the enabled controls in document order, with the unchecked radios of a group that has a checked member left out. The form must not stop on an unchecked radio of such a group. Pinned by `keeps only the checked radio of a named group that has one` in `web/src/shared/questions/form-tab-stops.test.ts`.

## Assumptions

1. `package.json` has no `tabbable` entry at HEAD, and the batch form's Tab wrap is `formTabStops(form)` at `web/src/shared/questions/BatchQuestionForm.tsx:129` (`const stops = formTabStops(form);`), imported at `web/src/shared/questions/BatchQuestionForm.tsx:14` (`import { formTabStops } from './form-tab-stops';`).
2. The anchor plan's `tabbable` references sit at `product/plans/complete/correct-pull-request-description-anchors.md:48` ("the `tabbable` call in the Tab handler") and `:77` (the reading check that expects "the `tabbable` call"), and describe the code before commit 2efb8a19.
3. The pull request description already names the hand-written wrap, with `onFormKeyDown` and `web/src/shared/questions/form-tab-stops.ts`, and `product/specs/` names no `tabbable`, so neither needs a change.
4. The `tabbable` matches in the completed plan `product/plans/complete/correct-pr-description-batch-tab-wrap.md` quote the description as it stood before its correction, so they are left unchanged.

## Existing functionality

1. `formTabStops` at `web/src/shared/questions/form-tab-stops.ts:8` (`export function formTabStops(form: HTMLElement): HTMLElement[]`) is the hand-written stop list the corrected sentences name.
2. `web/src/shared/questions/BatchQuestionForm.tsx:14` (`import { formTabStops } from './form-tab-stops';`) imports the module in place of `tabbable`, so the corrected sentences match the code.

## Implementation steps

Build command for every step below: `$janissary/scripts/run.mjs check-diff`.

1. In `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`, replace the Design decisions sentence "The batch form's step-level Tab wrap uses `tabbable@6.5.0` as a new direct dependency, with `displayCheck: 'none'` under jsdom; the existing single-question forms keep their hand-written wrap handlers" with a sentence stating that the step-level Tab wrap is hand-written in `onFormKeyDown` in `web/src/shared/questions/BatchQuestionForm.tsx`, takes its stop list from `web/src/shared/questions/form-tab-stops.ts`, and adds no dependency, followed by the unchanged clause that the single-question forms keep their hand-written wrap handlers. The user answer and research links after that clause stay as written.
2. In the same file, replace the Implementation steps bullet "Gate the dependency with `$janissary/scripts/run.mjs check-malicious-package tabbable@6.5.0`, then add `tabbable` at `6.5.0` to `package.json` dependencies." with a bullet stating that `package.json` gains no entry for the batch Tab wrap and that the wrap is hand-written over `web/src/shared/questions/form-tab-stops.ts`.
3. In the same file, in the `web/src/shared/questions/` bullet, replace "handles Enter, and wraps Tab with `tabbable`." with "handles Enter, and wraps Tab by hand over the stop list in `web/src/shared/questions/form-tab-stops.ts`." The rest of that bullet stays unchanged.
4. Move this plan from `./product/plans/ready/` to `./product/plans/complete/` after the edits pass the build command.

## User interface

None. The change edits plan prose only and touches no user-visible surface.

## Tests

No tests. The change edits completed-plan prose and adds no application code or behavior, so there is no test to add. The existing `web/src/shared/questions/form-tab-stops.test.ts` keeps covering the Tab stop list that Preserved behavior names.

## Out of scope

- Any change to product code, `package.json`, `package-lock.json`, the functional specs under `product/specs/`, `help/`, or the pull request description, which already states the correct wrap.
- The anchor plan's historical `tabbable` parentheticals and its line-number anchors (see Design decisions).
- The `tabbable` lines of `product/plans/complete/batch-form-tab-wrap-without-tabbable.md` and `product/plans/complete/correct-pr-description-batch-tab-wrap.md`, which already describe the removal or quote the old description.
- The other entries in `product/backlog/pull-request.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Expect no lint, typecheck, or test failures. A plan-only change may report that no checks apply, and that is recorded rather than treated as a failure.
2. Read `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. The Design decisions bullet and the `web/src/shared/questions/` implementation bullet must say the batch Tab wrap is hand-written over `web/src/shared/questions/form-tab-stops.ts`, with no `tabbable` dependency, and the Implementation steps must contain no bullet that adds `tabbable` to `package.json`. The only remaining `tabbable` text in that file is the research URLs in the Design decisions bullet. A failure is any sentence that still names `tabbable` as the wrap's mechanism or dependency, or any other sentence whose text changed.
3. Open `web/src/shared/questions/BatchQuestionForm.tsx` at line 129 and `web/src/shared/questions/form-tab-stops.ts` at line 8, and confirm they hold `formTabStops(form)` and its export as the corrected sentences say. Run `git grep -n tabbable -- package.json web/src` and confirm it matches nothing.
