# Remove the variant-list remnants left after LaunchCapabilities.variantsFor was deleted

**Complexity: 2/10** — ~3 added comment lines in 1 production file, 3 requirements, 3 preserved scenarios (p=3.67)

## Goal

Pull request #2464 deleted `LaunchCapabilities.variantsFor`, so delegated launch admission now checks only that a named model is known, and admits an OpenCode effort whenever a model is named. Two remnants still describe the old shape. The doc comment on the run service's `capabilities` option says a launch naming "an effort that needs the variant list" is refused without capabilities, and the run tests' model catalog still carries per-model variant arrays that nothing reads. A reader, or a later change to admission, can take either as a sign that OpenCode effort admission still depends on a variant list. This fix brings the comment and the test data in line with the code and changes no behavior.

## Requirements

1. The doc comment on the `capabilities` option of `RunServiceOptions` says a launch that names a model is refused without capabilities, matching the `admitLaunch` comment, and mentions neither an effort nor a variant list. From the backlog entry: "rewrite the doc comment on the `capabilities` option so it says a launch that names a model is refused without them, matching the `admitLaunch` comment in `src/harness/delegation/admission.ts`, with no mention of an effort or a variant list."
2. The run tests' model catalog is a set of known `harness:model` keys with no variant arrays, and the test `isKnownModel` reads that set. From the backlog entry: "turn the `CATALOG` record that `launchCapabilities()` reads into a set of known `harness:model` keys with no variant arrays, and update its `isKnownModel` to read that set."
3. No behavior changes. From the backlog entry: "No behavior changes; the existing 'launch admission' and 'delegated model and effort selection' cases must keep passing unchanged."

## Design decisions

- Edit only the comment and the test catalog the backlog entry names. The `variantsFor` member of the OpenCode session surface in `src/harness/delegation/opencode-session.ts` is a different, live interface used by session selection, so it stays (Assumption 4).
- Keep the catalog's three keys exactly as they are, so every test that calls `launchCapabilities()` still knows the same models (Assumption 3).
- Leave the remaining "variant" wording in `admission.ts`, `opencode-session.ts`, and `product/specs/harness.md` alone. Each describes the effort being applied as the model's variant without a list check, which is accurate.

## Preserved behavior

1. A known model with an effort is admitted for Claude, Codex, and OpenCode. The regression to prevent is the reshaped catalog no longer recognizing one of the three models. Pinned by `src/harness/delegation/run.test.ts` "admits a known model with a supported effort for each harness".
2. An unknown model is refused before a record or workspace request exists. The regression to prevent is the set lookup admitting a key it does not hold. Pinned by `src/harness/delegation/run.test.ts` "refuses an unknown model before a record or workspace request exists".
3. An OpenCode effort the model does not list is admitted. The regression to prevent is a variant check returning. Pinned by `src/harness/delegation/run.test.ts` "admits an OpenCode effort the model does not list, leaving the variant to OpenCode".

## Assumptions

1. The stale comment sits on the `capabilities` option. `src/harness/delegation/run-service.ts:37` "The harness capabilities the launch is admitted against. A launch that names a model or an" and `:38` "effort that needs the variant list is refused without them".
2. The `admitLaunch` comment is the wording to match. `src/harness/delegation/admission.ts:149` "A launch that names a model is refused when" and `:150` "capabilities are absent, so model validation is never silently skipped."
3. The test catalog is a record with variant arrays that only `Object.hasOwn` reads. `src/harness/delegation/run.test.ts:1713` "const CATALOG: Record<string, readonly string[]> = {" and `:1721` "isKnownModel: (harness, model) => Object.hasOwn(CATALOG, `${harness}:${model}`),".
4. `LaunchCapabilities` has only `isKnownModel`. `src/harness/delegation/admission.ts:43` "export type LaunchCapabilities = Readonly<{" and `:44` "isKnownModel: (harness: string, model: string) => boolean;". The session surface's `variantsFor` at `src/harness/delegation/opencode-session.ts:15` is separate.

## Existing functionality

1. `launchCapabilities()` in `src/harness/delegation/run.test.ts:1719` is the one place the catalog is read; every test that needs capabilities calls it, so reshaping the catalog there covers them all.

## Implementation steps

Build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `src/harness/delegation/run-service.ts`, rewrite the `capabilities` option's comment to say the launch is admitted against these capabilities and a launch that names a model is refused without them, so the launch surface must supply them rather than defaulting to no validation.
2. In `src/harness/delegation/run.test.ts`, replace the `CATALOG` record with a `ReadonlySet<string>` of the same three `harness:model` keys, and make `launchCapabilities()`'s `isKnownModel` test membership in that set.

## Tests

No application behavior changes, so no new tests. The existing `src/harness/delegation/run.test.ts` "launch admission" and "delegated model and effort selection" cases, including those named under Preserved behavior, must keep passing unchanged and cover Requirement 3. Requirements 1 and 2 are verified by reading the changed comment and catalog.

## Out of scope

- The other branch-backlog entries.
- The OpenCode session surface's `variantsFor` and its tests.
- Spec, help, and documentation changes; the spec already describes admission without a variant list.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then read the `capabilities` comment in `src/harness/delegation/run-service.ts` and confirm it mentions neither an effort nor a variant list, and read `CATALOG` in `src/harness/delegation/run.test.ts` and confirm it holds keys only. A comment that still mentions the variant list, or a catalog value that is still an array, shows the edit is incomplete.
