# Share one step-input type between the batch component and the pure batch module

**Complexity: 2/10** — ~3 added lines in 2 production files, 8 requirements, 0 new test scenarios (p=3.90)

## Goal

`web/src/shared/questions/BatchStepFields.tsx` and `web/src/shared/questions/batch-steps.ts` each declare the same per-step input union (`string | ChooseInput | PickSelectionState`) under different names. A field later added to one copy would drift from the answer-assembly path and surface as a narrowing mismatch or an unhandled input shape at the component boundary. This change makes the pure module the single owner of the union and has the presentational component consume it, so one contract reaches both the rendering path and the answer helpers. No runtime behavior changes.

## Requirements

1. "Export the existing StepInput union ... from web/src/shared/questions/batch-steps.ts." `StepInput` is exported from `batch-steps.ts` with the shape `string | ChooseInput | PickSelectionState`.
2. "Export the existing StepInput union (and the ChooseInput member it needs)". `ChooseInput` is exported from `batch-steps.ts` with `selection: string; customText: string`.
3. "import it as a type in web/src/shared/questions/BatchStepFields.tsx". The component brings `StepInput` in from `batch-steps.ts` as a type-only import.
4. "use it for the input prop and onInputChange callback". The `input` property and the `onInputChange` callback parameter in `Properties` use the imported `StepInput`.
5. "in place of the locally declared ChooseInput and BatchStepInput". The component declares no local `ChooseInput` or `BatchStepInput` union.
6. "if callers need the old name, re-export an alias from batch-steps.ts". `BatchStepInput` is exported from `batch-steps.ts` as an alias of `StepInput`, not as a second declaration of the union.
7. "if callers need the old name, re-export an alias from batch-steps.ts rather than redefining the union in the component." `BatchStepInput` stays importable from `./BatchStepFields`, so the existing test import resolves without a test edit.
8. "Verify by reading both modules and confirming no second definition of the union remains." Reading the two modules finds exactly one declaration of the per-step input union.

## Design decisions

- The pure module owns the domain type; the component is a consumer. This follows the one-way `shared → feature → app` flow and the component/pure-module layering in `ai/guidelines/react-code-organization.md` §8.
- Keep the exported name `StepInput` as the single contract. The existing pure helpers in `batch-steps.ts` already take `StepInput`, so no function signature changes.
- Preserve `BatchStepInput` as an alias exported from `batch-steps.ts` and re-exported by the component, rather than editing `BatchStepFields.test.tsx`, because the finding requires that suite to pass untouched.
- Remove the component's now-unused `PickSelectionState` type import along with the local union: keeping it would be an unused import under `@typescript-eslint/no-unused-vars`.
- Leave every JSX node, fieldset callback, and handler body unchanged. This is a type-contract change only, so no user-visible behavior is affected and no functional spec needs an update.

## Preserved behavior

1. A batch `choose` step keeps rendering its radios, descriptions, typed-answer row and the reserved custom alternative, and typing still reports a `selection` plus `customText` input through `onInputChange`. Negative assertion: the markup, the `CUSTOM_ANSWER_LABEL` wiring, and the callback payload must not change. Test that pins it: `web/src/shared/questions/BatchStepFields.test.tsx` "selects the custom radio and submits typed text when the custom field changes".
2. Pure answer assembly keeps turning a typed choose input into its trimmed text and keeps keying the assembled record by step id. Negative assertion: `stepAnswer`, `assembleBatchAnswer`, and `isStepSubmitEnabled` logic and outputs must not change. Test that pins it: `web/src/shared/questions/batch-steps.test.ts` "keys the record by caller id with a pick list intact, a typed alternative as a string, and a blank ask kept".
3. The single pick question form keeps its controls, focus behavior, and submission. Negative assertion: nothing in `PickQuestionForm.tsx` or its imports may change. Test that pins it: `web/src/shared/questions/PickQuestionForm.test.tsx` "renders one checkbox per declared label plus the custom alternative".

## Assumptions

1. `web/src/shared/questions/batch-steps.ts:22` `type StepInput = string | ChooseInput | PickSelectionState;` is the union the pure helpers already consume.
2. `web/src/shared/questions/BatchStepFields.tsx:19` `export type BatchStepInput = string | ChooseInput | PickSelectionState;` is structurally identical to the pure module's union.
3. `web/src/shared/questions/batch-steps.ts:17` `type ChooseInput` is currently module-private and has the same two fields as the component's copy at `BatchStepFields.tsx:17`.
4. `web/src/shared/questions/BatchStepFields.test.tsx:6` `import { BatchStepFields, type BatchStepInput } from './BatchStepFields';` requires the old name to remain available from the component module.
5. `web/src/shared/questions/BatchStepFields.tsx:14` `type PickSelectionState,` is used only by the local union at `:19`, so it becomes unused once that union is removed.
6. `web/src/shared/questions/BatchStepFields.tsx:30` `export function BatchStepFields({ step, index, total, input, hintId, onInputChange }: Properties)` is a presentational props-in/JSX-out component with no state or data access.

## Existing functionality

1. The per-step input union in the pure module, ready to be exported: `web/src/shared/questions/batch-steps.ts:22` `type StepInput`.
2. The shared pick member of that union: `web/src/shared/questions/pick-selection.ts:4` `export type PickSelectionState`.
3. The existing structural narrowing in the component that will keep working with the imported union: `web/src/shared/questions/BatchStepFields.tsx:56` `typeof input !== 'string' && 'selection' in input`.
4. The matching narrowing in the pure module: `web/src/shared/questions/batch-steps.ts:28` `function isChooseInput(input: StepInput): input is ChooseInput`.
5. The colocated batch-step test harness that must stay green untouched: `web/src/shared/questions/BatchStepFields.test.tsx:23` `function renderFields`.

## Implementation steps

1. In `web/src/shared/questions/batch-steps.ts`, mark `ChooseInput` and `StepInput` as exported types, and add an exported `BatchStepInput` alias of `StepInput` for the legacy name. Leave all helper signatures and bodies as they are, since they already reference `StepInput`, and keep relative imports extensionless per `web/src/` convention. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/questions/BatchStepFields.tsx`, add a type-only import of `StepInput` from `./batch-steps` and a type-only re-export of `BatchStepInput` from the same module; delete the local `ChooseInput` and `BatchStepInput` declarations and the now-unused `PickSelectionState` type import; change `Properties.input` and `Properties.onInputChange` to the imported `StepInput`. Leave every JSX node and callback body byte-for-byte unchanged. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. Confirm the three named test suites still pass without any test edit, and confirm no second union declaration remains. No spec, help page, or PR description change is part of this step because no user-visible behavior, command, flag, or key binding changes. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user interface surface changes: the batch step panel keeps the same controls, labels, hints, focus order, and callback behavior.
2. No new state, control, key binding, or accessibility attribute is introduced.

## Tests

- No new tests: this is a type-only consolidation with no runtime behavior change. The existing `web/src/shared/questions/BatchStepFields.test.tsx`, `web/src/shared/questions/batch-steps.test.ts`, and `web/src/shared/questions/PickQuestionForm.test.tsx` suites pass untouched and pin the preserved behavior; the typecheck in `check-diff` enforces that the shared type flows through both modules.

## Out of scope

1. No change to `ChoiceFieldset.tsx`, `PickFieldset.tsx`, `PickQuestionForm.tsx`, `ChoiceQuestionForm.tsx`, or `pick-selection.ts`.
2. No new module, component, hook, function, or protocol type; no validation or answer-assembly change.
3. No edit to any test file, functional spec, help page, documentation tree, or PR description.
4. No parent batch form work on this branch.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. Reading-based check (the batch step component has no production consumer on this branch, so there is no running-app surface to exercise yet): read `web/src/shared/questions/batch-steps.ts` and confirm exactly one `string | ... | PickSelectionState` union declaration (`StepInput`) plus the `BatchStepInput` alias, and that `ChooseInput` is exported; read `web/src/shared/questions/BatchStepFields.tsx` and confirm it has no local union, types `input` and `onInputChange` with the imported `StepInput`, and re-exports `BatchStepInput` for the existing test import. Confirm no test file changed. A failure looks like a second union declaration, a removed alias that breaks the test import, or an edited test.
