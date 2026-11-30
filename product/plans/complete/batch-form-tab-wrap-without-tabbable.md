# Hand-write the batch form's Tab wrap and drop tabbable as a runtime dependency

**Complexity: 4/10** — ~27 added production lines, 1 edited production file, 8 requirements, 9 scenarios, 2 new units (p=5.02)

## Goal

The batch question form uses `tabbable` for one Tab wrap, and this pull request promoted that package from a development-only transitive entry to a direct runtime dependency, so it ships in the browser bundle. The single question forms already wrap Tab by hand. This plan writes the batch form's stop query by hand as a small pure module, keeps Tab and Shift+Tab behavior identical, and removes `tabbable` from the runtime dependencies so the browser bundle gains no new code.

## Requirements

1. Tab on the last stop of the form moves focus to the first stop, and Shift+Tab on the first stop, or with focus outside the form, moves focus to the last stop. The stops are the step's controls and the enabled footer controls.
2. The stop list holds only the form's `input` (other than hidden), `select`, `textarea`, and `button` elements that are enabled and have a non-negative tab index, in document order.
3. A disabled control is never a stop, including a control inside a disabled fieldset.
4. In a named radio group that has a checked radio, only the checked radio is a stop. In a named radio group with no checked radio, every radio in the group is a stop. A radio without a name is always a stop.
5. A checked radio in a group whose checked member is disabled keeps the other radios of that group out of the stop list, matching the dependency this replaces.
6. No display or visibility check is applied to the stops, matching the `displayCheck: 'none'` option the batch form passes today.
7. `tabbable` is absent from the `dependencies` object in `package.json`.
8. The `node_modules/tabbable` entry in `package-lock.json` is development-only, as it is on master, and no other package's dependency on it changes.

## Design decisions

- The stop query lives in a new pure module, `web/src/shared/questions/form-tab-stops.ts`, not in `BatchQuestionForm.tsx`. The component is 184 lines, and the radio-group rule is a separate concern that gets its own tests. The module has no React import, so the component stays a thin wrapper. (See Existing functionality, item 1.)
- The radio-group rule copies the rule of the dependency it replaces, `isTabbableRadio` and `getCheckedRadio` in the installed `tabbable` 6.5.0 build. Matching it keeps the stop list identical for every DOM the form can render, which is what makes the existing Tab tests a valid regression check. (See Assumption 3.)
- The Tab and Shift+Tab decision logic in `onFormKeyDown` stays where it is and keeps its code. Only the source of the `stops` array changes, so the wrap behavior is a single-line swap in the component.
- `tabbable` is removed with `npm uninstall tabbable --ignore-scripts`, the removal path the repo already follows. The lockfile keeps its `node_modules/tabbable` entry as development-only because `focus-trap` (development-only) depends on `tabbable ^6.5.0`. No package is added or upgraded.
- The supply-chain audit runs on the rewritten lockfile after the removal. No package is installed to run the gate.

## Preserved behavior

1. Tab and Shift+Tab wrap through the step's controls and the enabled footer controls. The negative assertion: Tab from the last stop must not leave the form, and Shift+Tab from the first stop must not leave the form. Pinned by the existing test "wraps Tab and Shift+Tab through the step and the enabled footer controls" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
2. Tab wraps from the last footer control to the step's first control once Back is enabled on a later step. The negative assertion: focus must not stop on the disabled Back button on step one. Pinned by the existing test "wraps through Back once it is enabled on a later step" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.
3. Shift+Tab from the step's first control or from outside the form moves to the last stop. The negative assertion: Shift+Tab must not move focus to the browser's default previous element outside the form. Pinned by the same test named in item 1.

## Assumptions

1. `web/src/shared/questions/BatchQuestionForm.tsx:134` calls `tabbable(form, { displayCheck: 'none' })`, and the form's focusable controls are the ones `web/src/shared/questions/BatchStepFields.tsx:122` (`aria-label="Answer"` text input) and the radio, checkbox, and button controls rendered by `ChoiceFieldset` and `PickFieldset`, plus the footer buttons at `web/src/shared/questions/BatchQuestionForm.tsx:177-179` (`className="modal-button"`). The form renders no link, iframe, media, `contenteditable`, or element with a positive `tabindex`.
2. `displayCheck: 'none'` at `web/src/shared/questions/BatchQuestionForm.tsx:134` disables every visibility check, so the replacement applies none either.
3. The rule for radios is taken from the installed package's `isTabbableRadio` (`node_modules/tabbable/dist/index.js`, `return !checked || checked === node`). The checked lookup in that build includes disabled radios, so the replacement computes checked groups before filtering disabled controls.
4. Only three places name `tabbable` in the repository: `package.json:120`, `package-lock.json:30` (root dependency list), and `web/src/shared/questions/BatchQuestionForm.tsx:3` (import). The lockfile's `package-lock.json:6137` entry is `focus-trap`'s dependency on `tabbable ^6.5.0`, which is development-only.
5. On master, `package-lock.json` has `node_modules/tabbable` with `"dev": true` and no root dependency entry. Restoring that state is the target for item 8 of Requirements.

## Existing functionality

1. `web/src/shared/questions/BatchQuestionForm.tsx:129-147` (`onFormKeyDown`) holds the Tab decision logic. The plan keeps its branches and changes only the `stops` source.
2. `web/src/shared/questions/ChoiceQuestionForm.tsx:41-47` (`onCancelKeyDown`) shows the hand-written Tab pattern in the single forms, using `querySelectorAll` over `input[type="radio"]` and `:checked`. The new module follows the same DOM-query style.
3. `web/src/shared/questions/BatchQuestionForm.tsx:153` (`data-claims-shift-tab`) marks the form so the app-wide Shift+Tab listener stands down. This attribute stays as it is.
4. `web/src/shared/questions/BatchQuestionForm.test.tsx:371` and `:400` hold the existing Tab-wrap tests that pin Requirement 1 and Preserved behavior items 1 and 2.
5. `package.json:120` (`"tabbable": "6.5.0"`) and `package-lock.json:30` hold the dependency to remove.

## Implementation steps

1. Create `web/src/shared/questions/form-tab-stops.ts` with one exported function, `formTabStops(form: HTMLElement): HTMLElement[]`. It queries the enabled controls selector once, filters on a non-negative tab index, and drops a radio when its named group has a different checked radio. The checked-group set is built from all radios in the form before any filtering. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. In `web/src/shared/questions/BatchQuestionForm.tsx`, delete the `tabbable` import, import `formTabStops` from `./form-tab-stops` among the other sibling imports, and replace `tabbable(form, { displayCheck: 'none' })` at line 134 with `formTabStops(form)`. The branches from line 135 onward stay unchanged. The file stays under 200 lines. Run `$janissary/scripts/run.mjs check-diff` after this step.
3. Add `web/src/shared/questions/form-tab-stops.test.ts` with the cases listed under Tests. Run `$janissary/scripts/run.mjs check-diff` after this step.
4. Run `npm uninstall tabbable --ignore-scripts` to remove the package from `dependencies` and the root list in `package-lock.json`. Confirm the lockfile's `node_modules/tabbable` entry carries `"dev": true`, as on master. Run `$janissary/scripts/run.mjs check-malicious-package --audit ./package-lock.json` and confirm it exits 0. Run `$janissary/scripts/run.mjs check-diff` after this step.
5. No spec file changes. `product/specs/agent-questions.md` already states that a batch's Tab and Shift+Tab wrap through the current step's controls and the enabled footer controls, which is the behavior kept. No help page describes this wrap, so `help/` is unchanged.

Each step leaves the tree green. Step 2 removes the last importer before step 4 removes the package, so the typecheck never sees a missing module.

## User interface

1. The batch form's focus order is unchanged. Tab and Shift+Tab wrap through the same stops on every step kind (`ask`, `approve`, `choose`, `pick`).
2. No markup, styling, label, or key binding changes.
3. The disabled Back button on step one and the disabled Next or Submit button stay out of the stop list, as they are today.

## Tests

New file `web/src/shared/questions/form-tab-stops.test.ts`, following the style of `web/src/shared/questions/pick-selection.test.ts` (Vitest `describe` and `it`, plain DOM built in the test).

1. Returns enabled buttons and inputs in document order, skipping a disabled button, a hidden input, and a button with a negative tab index. Covers Requirement 2.
2. Skips controls inside a disabled fieldset. Covers Requirement 3.
3. Keeps only the checked radio of a named group that has a checked radio. Covers Requirement 4.
4. Keeps every radio of a named group that has no checked radio. Covers Requirement 4.
5. Keeps every unnamed radio. Covers Requirement 4.
6. Drops the other radios of a group whose checked member is disabled. Covers Requirement 5.

The existing Tab-wrap tests in `web/src/shared/questions/BatchQuestionForm.test.tsx` cover Requirement 1 and Preserved behavior items 1 to 3 and must pass without edits. No test is added for Requirements 6 to 8. Requirement 6 is a code-reading check, and Requirements 7 and 8 are checked in Verification.

## Out of scope

- The single question forms (`ChoiceQuestionForm.tsx`, `PickQuestionForm.tsx`) keep their hand-written Tab code unchanged.
- Positive `tabindex` ordering is not reproduced, because the batch form never renders one (Assumption 1).
- No other package is added, upgraded, or removed. The lockfile's other entries are unchanged.
- No spec or help text changes. No user documentation changes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass after the last step.
2. Read `web/src/shared/questions/BatchQuestionForm.tsx` and confirm the file has no `tabbable` import, and that the line `const stops = formTabStops(form);` sits in `onFormKeyDown` with the branches after it unchanged. A failure is any remaining `tabbable` reference in that file or a changed branch.
3. Run `grep -rn tabbable` over the repository with `node_modules` excluded. The only matches must be `package-lock.json` entries for `node_modules/tabbable` and `focus-trap`'s dependency line. A match in `package.json` or any `.ts` or `.tsx` file is a failure.
4. Read `package.json` and confirm no `tabbable` key appears under `dependencies`. Read `package-lock.json` and confirm `node_modules/tabbable` carries `"dev": true`, matching master. A missing `"dev": true` means the package is again a runtime dependency.
5. Run `$janissary/scripts/run.mjs check-malicious-package --audit ./package-lock.json` and confirm it reports the audit passed with exit 0.
