# Reject malformed accessor byte offsets and byte strides in the Yusuf demo GLB validator

**Complexity: 2/10** — 0 added production lines across 0 production files, 5 requirements and 8 test scenarios (p=3.65)

## Goal

Make the offline Yusuf demo GLB deliverable validator in `scripts/demo-yusuf.test.mjs` reject malformed accessor byte offsets and declared buffer-view byte strides before computing an accessor's byte range, so a scratch GLB cannot pass validation with a negative, fractional, string, or otherwise unsafe offset or stride. Add focused minimal GLB fixtures, update the model validation spec, and keep the committed model and every existing validator assertion passing unchanged.

## Requirements

1. In `validateGlb`, resolve `const offsetBytes = accessor.byteOffset ?? 0` and throw an invalid accessor byte-offset error unless `Number.isSafeInteger(offsetBytes) && offsetBytes >= 0` before computing `last`. (Backlog Proposal)
2. Validate any declared `view.byteStride` as a positive safe integer before using it in the accessor range calculation, throwing an invalid byte-stride error for zero, negative, fractional, string, or other non-positive or non-safe-integer values. (Backlog Proposal)
3. Add minimal scratch GLB fixtures in the `Yusuf demo GLB validator` block for negative, fractional, and string `byteOffset` values plus fractional (and other invalid) `byteStride` values, asserting each throws the new validation error, and keep the existing valid committed-model and fixture assertions unchanged. (Backlog Proposal)
4. Add a minimal scratch fixture with a valid positive `byteOffset` and positive `byteStride` inside the buffer view and confirm it and the committed model still validate. (Backlog Proposal and Testing practices)
5. Update `product/specs/yusuf-demo-model-validation.md` to state that an accessor byte offset must be a non-negative whole number that can be represented exactly, a declared buffer-view byte stride must be a positive whole number that can be represented exactly, and the accessor byte range must fit inside its buffer view. (Task Step 5)

## Design decisions

- Keep validation inside the existing accessor loop in `validateGlb` so count and component-type checks keep their current order, and validate the resolved `offsetBytes` immediately after the buffer-view lookup and before computing `last`, throwing `accessor has invalid byteOffset` to match the existing `accessor has invalid count` message style. (Assumptions 1 and 3)
- Treat a present `view.byteStride` (`view.byteStride !== undefined`) as declared and require `Number.isSafeInteger(view.byteStride) && view.byteStride > 0` before computing the stride and `last`, throwing `bufferView has invalid byteStride` to match the existing `bufferView has invalid bounds` style; keep `view.byteStride ?? elementBytes` as the fallback when the property is absent. (Assumptions 1 and 2)
- Extend the existing `buildMinimalGlb` helper with an optional `byteStride` parameter that omits the property by default, so existing fixtures serialize exactly as before while new stride fixtures reuse the shared scratch-file and cleanup pattern. (Assumption 4)
- Keep the change confined to the validator test, its spec, the resolved fix plan, and the backlog removal; make no demo model, application source, help, user-documentation, or developer-documentation changes. (Task scope)

## Preserved behavior

1. The committed Yusuf model remains valid and keeps decoding through the existing deliverable checks. The existing tests `ships a valid glTF 2.0 binary with embedded resources` and `configures the loader for every required extension in the committed model` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is a stricter offset or stride check rejecting a valid committed accessor or changing its decoded values.
2. Existing valid minimal fixtures without explicit byte offsets or strides remain accepted. The existing tests `accepts a minimal GLB with SHORT and UNSIGNED_INT accessors within their buffer view` and `accepts a minimal GLB whose bufferless accessor has a valid component type` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is requiring an explicit offset or stride where the omitted values previously defaulted to zero or element size.
3. Existing malformed accessor, buffer-view, buffer, and image rejections keep their current errors and order. The existing tests `rejects a minimal GLB whose UNSIGNED_INT accessor extends past its buffer view`, `rejects a minimal GLB whose SHORT accessor extends past its buffer view`, `rejects a minimal GLB with an invalid accessor count`, and `rejects a minimal GLB whose buffer view extends past its buffer length` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is a new offset or stride error masking the expected bounds, count, or buffer error for fixtures whose metadata is otherwise valid.
4. The existing malformed-BIN and embedded-image checks keep their behavior. The existing tests `rejects a scratch copy whose BIN chunk length runs past the declared length` and `rejects a minimal GLB whose embedded image data extends past the binary payload` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is changing validation before the container or image checks run.

## Assumptions

1. `scripts/demo-yusuf.test.mjs:292` resolves `const offsetBytes = accessor.byteOffset ?? 0;` and `scripts/demo-yusuf.test.mjs:295-297` computes `const stride = view.byteStride ?? elementBytes;`, `const last = accessor.count === 0 ? 0 : (accessor.count - 1) * stride + elementBytes;`, and `if (offsetBytes + last > view.byteLength) throw new Error('accessor extends past its bufferView');` without checking either offset or stride type and sign.
2. `scripts/demo-yusuf.test.mjs:284-291` already validates `accessor.count` as a non-negative safe integer and `accessor.componentType` against `GLTF_COMPONENT_BYTE_LENGTHS`, skips bufferless accessors, and rejects a missing buffer view before reading `accessor.byteOffset` or `view.byteStride`.
3. `scripts/demo-yusuf.test.mjs:270-280` already validates each buffer view's `byteOffset` and `byteLength` as non-negative safe integers and checks its buffer reference and bounds; `view.byteStride` is not validated there or in the accessor loop.
4. `scripts/demo-yusuf.test.mjs:365-381` defines `buildMinimalGlb` with fixed `bufferViews: [{ buffer: bufferIndex, byteOffset: 0, byteLength: viewLength }]`, `encodeGlb` writes 4-byte-aligned JSON and BIN chunks, `writeScratchGlb` writes under `temp/demo-yusuf-*`, and `afterEach` at `scripts/demo-yusuf.test.mjs:82-85` removes the fixture directory.
5. `scripts/demo-yusuf.test.mjs:2166-2217` holds the `Yusuf demo GLB validator` block with the existing valid SHORT and UNSIGNED_INT acceptance test and the invalid accessor count loop; new offset and stride tests belong beside them without changing existing assertions.
6. `product/specs/yusuf-demo-model-validation.md:9` currently states only that an accessor count must be a non-negative whole number that can be represented exactly and that the accessor byte range must fit inside its buffer view, with no statement about byte offsets or declared byte strides.
7. `product/backlog/pull-request.md:5-15` is the recorded first entry selected for this repair, and the remaining entries at `product/backlog/pull-request.md:16` onward must stay byte-for-byte unchanged; `product/backlog/issues.md` is not read or edited.
8. `scripts/diff-checks.mjs:43-58` selects lint for lintable changed files and server tests for changed `scripts/` paths, and `vitest.config.ts:14` includes `scripts/**/*.test.mjs` in the server project, so both `npm --silent run check:diff -- --quiet` and a direct `npm run test:server -- scripts/demo-yusuf.test.mjs` verify the change.

## Existing functionality

1. `scripts/demo-yusuf.test.mjs:231-320` `validateGlb` already owns GLB header, chunk, buffer, buffer-view, accessor, and embedded-image validation; extend its accessor loop in place for offset and stride checks.
2. `scripts/demo-yusuf.test.mjs:365-381` `buildMinimalGlb` and `writeScratchGlb` already build minimal GLBs and clean scratch files through the shared `afterEach` hook; reuse them for the new fixtures.
3. `scripts/demo-yusuf.test.mjs:2210-2217` already demonstrates the looped minimal-GLB rejection pattern for negative and fractional accessor counts; follow it for the new invalid offset and stride cases.
4. `product/specs/yusuf-demo-model-validation.md` already owns the behavioral model-validation contract; extend its accessor paragraph rather than creating another spec.
5. `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification commands for this branch's Yusuf demo fixes.

## Implementation steps

1. In `scripts/demo-yusuf.test.mjs` `validateGlb`, validate `offsetBytes` with `Number.isSafeInteger(offsetBytes) && offsetBytes >= 0` immediately after resolving it and throw `accessor has invalid byteOffset` otherwise, before computing `last`; validate a present `view.byteStride` with `Number.isSafeInteger(view.byteStride) && view.byteStride > 0` before computing `stride` and `last` and throw `bufferView has invalid byteStride` otherwise. Keep the existing count, component-type, range, buffer, buffer-view, image, and embedded-image checks unchanged. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm lint and selected checks pass.
2. Extend `buildMinimalGlb` in `scripts/demo-yusuf.test.mjs` with an optional `byteStride` option that adds `byteStride` to the buffer view only when provided, then add focused tests in the `Yusuf demo GLB validator` block: reject negative, fractional, and string `byteOffset` fixtures with `/accessor has invalid byteOffset/`; reject fractional, zero, negative, and string `byteStride` fixtures with `/bufferView has invalid byteStride/`; accept a fixture with a valid positive `byteOffset` and `byteStride` inside its view. Keep every existing test and assertion unchanged. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs`, confirming all existing and new tests pass.
3. Update the Accessor component sizes paragraph in `product/specs/yusuf-demo-model-validation.md` to record that an accessor byte offset must be a non-negative whole number that can be represented exactly, a declared buffer-view byte stride must be a positive whole number that can be represented exactly, and the accessor byte range must fit inside its buffer view. Run `$janissary/scripts/run.mjs check-diff` and read the updated spec.
4. Run `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs` for final verification, then promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove only the resolved first entry from `product/backlog/pull-request.md` through its `Proposal` paragraph and separating blank lines while preserving the remaining entries byte-for-byte, inspect the diff, commit with `$janissary/scripts/run.mjs pr-commit`, push to `demo/yusuf-bayraktar-threejs` per Step 8 with the bounded pull-rebase-and-push retry, and confirm PR #2655 remains open with its head matching `HEAD`.

## Tests

- `scripts/demo-yusuf.test.mjs`, `Yusuf demo GLB validator` block:
  - Negative accessor byte offset: a minimal GLB with `byteOffset: -4` and a one-element float accessor is rejected with `/accessor has invalid byteOffset/` (requirements 1 and 3). Without the fix, `-4 + 4 <= 4` passes the existing range check.
  - Fractional accessor byte offset: a minimal GLB with `byteOffset: 0.5` and a one-element float accessor in an 8-byte view is rejected with `/accessor has invalid byteOffset/` (requirements 1 and 3). Without the fix, `0.5 + 4 <= 8` passes the existing range check.
  - String accessor byte offset: a minimal GLB with `byteOffset: '0'` and a one-element float accessor is rejected with `/accessor has invalid byteOffset/` (requirements 1 and 3). Without the fix, `'0' + 4` coerces to `'04'` and `'04' > 4` is false, so the accessor passes.
  - Fractional buffer-view byte stride: a minimal GLB with `byteStride: 0.5`, a two-element float accessor in an 8-byte view is rejected with `/bufferView has invalid byteStride/` (requirements 2 and 3). Without the fix, `(2 - 1) * 0.5 + 4 <= 8` passes the existing range check.
  - Zero, negative, and string buffer-view byte strides: minimal GLBs with `byteStride: 0`, `-4`, and `'4'` are rejected with `/bufferView has invalid byteStride/` (requirements 2 and 3). Without the fix, these compute ranges that fit the view and pass.
  - Valid positive offset and stride: a minimal GLB with `byteOffset: 4`, `byteStride: 8`, and a two-element float accessor in a 16-byte view passes `validateGlb` without throwing, confirming valid positive safe integers remain accepted (requirement 4).
  - Existing validator and committed-model tests remain byte-for-byte unchanged and passing, including `accepts a minimal GLB with SHORT and UNSIGNED_INT accessors within their buffer view`, `rejects a minimal GLB with an invalid accessor count`, and `ships a valid glTF 2.0 binary with embedded resources` (requirement 3 and preserved behavior 1 to 4).
- Read `product/specs/yusuf-demo-model-validation.md` and confirm the Accessor component sizes paragraph states the offset, stride, and range rules in behavior-only prose without code, file paths, or implementation details (requirement 5).

## Out of scope

- Changing `demo/yusuf/yusuf.glb`, Blender source scripts, vendored Three.js files, demo page code, `package.json`, `package-lock.json`, `src/`, or `web/`.
- Adding unrelated glTF schema rules beyond the offset and stride integer checks, such as stride alignment, multiple-of-four rules, matrix component alignment, or validating byte strides on buffer views unused by any accessor.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Resolving any other backlog entry, editing the pull request title or description, or changing the committed model or existing validator tests.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) after each implementation step and confirm lint and selected checks pass.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm every existing test and every new minimal-GLB test passes, including the unchanged committed-model, malformed-BIN, embedded-image, and weight assertions.
- Confirm the regression fixtures target the new checks: before the fix, the negative and fractional byte-offset fixtures, the string byte-offset fixture, and the invalid byte-stride fixtures all pass the old range check; after the fix each is rejected with its expected error while the valid positive offset/stride fixture and committed model still pass.
- Inspect `git diff` and `git status` to confirm only `scripts/demo-yusuf.test.mjs`, `product/specs/yusuf-demo-model-validation.md`, the plan under `product/plans/complete/`, and the edited `product/backlog/pull-request.md` changed.
- Read `product/specs/yusuf-demo-model-validation.md` and confirm the offset, stride, and range rules are stated accurately and no other spec prose changed.
