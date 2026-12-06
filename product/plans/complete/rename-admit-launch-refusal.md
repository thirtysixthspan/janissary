# Rename the shadowing refusal local in admitLaunch

**Complexity: 1/10** — ~3 added lines, 1 file, 2 requirements (p=2.95)

## Goal

`src/harness/delegation/admission.ts` imports the `refusal` factory from `./refusals.js`, but `admitLaunch` also declares a local `const refusal` holding its first admission problem. Inside that function the identifier resolves to the value, so the factory is unreachable there and a later edit that tries to call it meets a confusing type error. Renaming the local removes the shadowing without changing any behavior.

## Requirements

1. Inside `admitLaunch`, the local holding the first admission problem is named `firstRefusal`, and a refused launch still returns the same `LaunchAdmission` shape with the property named `refusal`.
2. The `refusal` factory imported from `./refusals.js` stays imported and keeps resolving to the factory in `invalidLaunch` and every check function; no other local in the module shadows it.

## Design decisions

- Rename only the local, not the import: the imported factory is used by `invalidLaunch` and is the module-wide name, so the local is the one that must move.
- Keep the returned property named `refusal`: `LaunchAdmission` and `LaunchOutcome` expose that property, and callers such as the admission tests destructure it; only the local identifier changes, so the shorthand return becomes `{ refusal: firstRefusal }`.
- Change no check order, message, or code: the value assigned to the local is exactly the same expression chain as before.

## Preserved behavior

1. `admitLaunch` checks harness, command, context, memory ID, timeout, request ID, model, and effort in that order and returns the first refusal; pinned by `accepts every catalog harness and refuses an unknown one` and `refuses a blank or missing command` in `src/harness/delegation/run.test.ts`.
2. A valid launch normalizes to the same object, omitting absent optional fields; pinned by `admits a command with no context and omits every absent optional field`.
3. A launch refusal still carries the fixed message and never echoes a supplied path or token; pinned by `never echoes a supplied path or token in a launch refusal`.

## Assumptions

1. `src/harness/delegation/admission.ts:3` imports `refusal`, and `src/harness/delegation/admission.ts:152` shadows it with `const refusal =`; a grep of the file shows no other local declaration of that name.
2. `src/harness/delegation/admission.ts:161` returns the shorthand `{ refusal }`, so it must be rewritten as `{ refusal: firstRefusal }` to preserve the property name.

## Existing functionality

1. `invalidLaunch` at `src/harness/delegation/admission.ts:51` calls `refusal('invalid_request', reason)`; it is left untouched and confirms the factory must stay reachable.
2. The `launch admission` suite at `src/harness/delegation/run.test.ts:304` exercises every refusal branch and is reused as the regression net.

## Implementation steps

1. In `src/harness/delegation/admission.ts`, inside `admitLaunch`, rename `const refusal =` to `const firstRefusal =`, update the `undefined` check to test `firstRefusal`, and replace the shorthand return with `{ refusal: firstRefusal }`. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) and require it green.
2. Confirm the file has no remaining local named `refusal` and that the import and every factory call are unchanged; rerun `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: this is a rename with no behavior change, so there is no new behavior to cover. The existing `launch admission` suite in `src/harness/delegation/run.test.ts` covers every refusal branch and the valid-launch normalization, and must pass unchanged. Verify with `npm --silent run check:diff -- --quiet`.

## Out of scope

- Changing admission check order, refusal codes, messages, or reasons.
- Renaming the imported factory, the exported `Refusal` type, or the `refusal` property on `LaunchAdmission` and `LaunchOutcome`.
- Any spec or help change: no user-visible behavior changes, and the refusal contract is already documented in `product/specs/harness.md` §Delegated run refusals.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run the admission suite directly, `npx vitest run --project server src/harness/delegation/run.test.ts`, and confirm it passes with no test edits. A final `grep -n "refusal" src/harness/delegation/admission.ts` must show the import, the factory calls, and `firstRefusal`-based lines, with no `const refusal` left; the failure this guards against is the identifier again resolving to a local value inside `admitLaunch`.
