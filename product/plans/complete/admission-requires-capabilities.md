# Require harness capabilities before admitting a model or effort

**Complexity: 3/10** — ~10 added production lines across 2 files, 5 requirements, 4 scenarios (p=4.43).

## Goal

A delegated launch that names a model or an effort must never be admitted without the harness capabilities that can check it. `admitLaunch` currently treats a missing `LaunchCapabilities` as "nothing to check" and returns success, and `RunServiceOptions.capabilities` is optional too, so a launch surface that forgets to supply them silently admits an unknown model or an unsupported OpenCode variant. The fix makes both layers refuse instead of skipping: admission returns `invalid_request` whenever a supplied value needs a capability that is absent, and the run service no longer permits constructing a launch boundary without capabilities. The spec already promises the combination is checked before the run exists (see `product/specs/harness.md` § Delegated child launch).

## Requirements

1. A launch that supplies a model and no capabilities is refused with `invalid_request`; it publishes no run record and requests no workspace.
2. A launch that supplies an OpenCode effort (with a model) and no capabilities is refused with `invalid_request`; it publishes no run record and requests no workspace.
3. The existing blank-value checks still come first: a blank model or effort is refused with its current message whether or not capabilities are supplied.
4. Claude and Codex effort needs no capabilities because it is translated into a launch flag rather than a model variant, so it remains admitted without them.
5. An OpenCode effort with no model is still refused for the model reason, before any capability check.
6. A `RunService` cannot be constructed without capabilities, so a launch surface has no way to default to unchecked admission.
7. `product/specs/harness.md` § Delegated child launch states that a launch naming a model or an OpenCode effort is refused when the surface cannot check it.

## Design decisions

- **Refuse where the skip is.** The guard goes inside `checkModel` and `checkEffort`, immediately before the catalog and variant lookups, rather than as one blanket rule over the request. This keeps each field's existing ordering: blank check, then the semantic check that field owns.
- **Effort keeps its harness-form branch.** `EFFORT_FLAG_HARNESSES` short-circuits Claude and Codex before the capability guard because their effort never consults the variant list. Refusing them would reject a valid launch for a capability the check does not use.
- **The run service requires capabilities.** `RunServiceOptions.capabilities` becomes required and the stored field becomes non-optional. This is the boundary-level expression of the same rule: a future launch surface cannot omit the catalog and variant probe and still compile. Admission keeps its optional parameter for launches that name neither a model nor an effort.
- **Runtime stays safe even if a stale caller bypasses the type.** Because `RunService` passes its capabilities to admission, a JavaScript or stale-compiled caller that constructs it without them is refused at launch rather than admitted unchecked.

## Preserved behavior

1. Capability-backed admission is unchanged: a known model with a supported effort is admitted for Claude, Codex, and OpenCode; an unknown model is refused; an OpenCode effort without a model is refused; an unsupported OpenCode variant is refused. Keep `admits a known model with a supported effort for each harness` in `src/harness/delegation/run.test.ts` passing.
2. Launches that name neither a model nor an effort keep working without capabilities at the pure admission layer. Keep `admits a command with no context and omits every absent optional field` in `src/harness/delegation/run.test.ts` passing.
3. The existing retry, cancellation, deadline, and result-wait behavior in `RunService` must not change; only how it is constructed changes. Keep the `run service launch and retries` and `run deadlines and result waits` suites passing.

## Assumptions

1. No production code constructs `RunService` yet; only tests do, so making `capabilities` required changes test call sites only. `src/harness/delegation/run-service.ts:31` currently declares `capabilities?: LaunchCapabilities;`.
2. Claude and Codex effort is translated for the command line and never needs the variant list. `src/harness/delegation/admission.ts:117` declares `const EFFORT_FLAG_HARNESSES = new Set(['claude', 'codex']);`.
3. The functional spec owns the promise that the model/effort combination is checked before a run exists, in `product/specs/harness.md` § Delegated child launch.

## Existing functionality

1. `invalidLaunch` in `src/harness/delegation/admission.ts:59` is the single `invalid_request` refusal factory; reuse it for the new guards instead of a new refusal shape.
2. `launchCapabilities()` in `src/harness/delegation/run.test.ts:1065` already builds a catalog-and-variants fake; reuse it for every `RunService` construction that does not exercise model selection.
3. `LaunchCapabilities` in `src/harness/delegation/admission.ts:47` already names the two probes (`isKnownModel`, `variantsFor`); the guard only tests the object's presence.

## Implementation steps

1. In `src/harness/delegation/admission.ts`, after the blank-value check in `checkModel`, return `invalidLaunch` when `capabilities === undefined` and name the model that cannot be checked; then run `capabilities.isKnownModel`. In `checkEffort`, after the model-required check, return `invalidLaunch` when `capabilities === undefined` and name the effort that cannot be checked; then run `variantsFor`. Update the `admitLaunch` doc comment so it no longer promises that capabilities only add checks. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run-service.ts`, make `capabilities` required in `RunServiceOptions`, update its comment to say a launch naming a model or effort is refused without it, and store `private readonly capabilities: LaunchCapabilities`. Drop the `= {}` constructor default so every caller supplies the options it needs. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/run.test.ts`, give the `launchService` helper a default `capabilities: launchCapabilities()`, supply capabilities to the other `RunService` constructions, and add the cases under `Tests`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. In `src/harness/manager.test.ts`, supply a minimal capabilities stub to the delegated `RunService` construction in `delegatedLaunch`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/harness.md` § Delegated child launch with requirement 7. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/run.test.ts`:

- A supplied model with no capabilities is refused with `invalid_request` and returns no launch (requirement 1).
- An OpenCode effort with a model and no capabilities is refused with `invalid_request` and returns no launch (requirement 2).
- A Claude or Codex effort with no capabilities is still admitted (requirement 4).
- A `RunService` constructed without capabilities refuses a model launch at runtime, publishes no record, and requests no workspace; the construction is pinned with `@ts-expect-error` because the boundary type now requires capabilities (requirements 1 and 6).
- Existing capability-backed cases stay unchanged (preserved behavior 1).

## Out of scope

- Reworking the OpenCode session adapter or how the variant is applied after provisioning.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; user and developer documentation is owned by `update-documentation.md`.
- Help pages: no command, flag, or key binding changes, so nothing under `help/` is affected.
- Changing the ordinary (non-delegated) harness launch path in `src/harness/manager.ts`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read `product/specs/harness.md` § Delegated child launch and confirm it states the unchecked combination is refused, and run the tests in `src/harness/delegation/run.test.ts` to see the two new refusals and the unchanged capability-backed admissions pass.
