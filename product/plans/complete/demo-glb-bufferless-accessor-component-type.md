# Reject unknown accessor component types on bufferless GLB accessors

**Complexity: 1/10** — 0 added production lines across 0 production files, 3 requirements and 2 test scenarios (p=2.96)

## Goal

Make the Yusuf demo model deliverable check reject an unknown glTF 2.0 accessor component type on every accessor, including one with no buffer view, so a malformed model cannot bypass the documented rejection rule. The validator currently checks `accessor.count` before its early exit for bufferless accessors but validates `componentType` only after that exit. Move the component type validation above the early exit, add regression coverage, and make the functional spec explicit that the rule covers bufferless accessors.

## Requirements

1. An accessor whose component type is not one of the six glTF 2.0 component types is rejected with `accessor has unknown componentType` even when the accessor has no buffer view. This comes from the reported finding "Reject unknown accessor component types on bufferless accessors so the GLB validator matches its functional spec" and the functional spec sentence "An accessor whose component type is not one of those six types is rejected rather than treated as a one-byte element."
2. An accessor with no buffer view whose component type is valid and whose count is a non-negative safe integer continues to pass validation without a buffer-view range check.
3. The functional spec for Yusuf demo model validation records that the component type restriction applies to every accessor, including one with no buffer view.

## Design decisions

- In `validateGlb` in `scripts/demo-yusuf.test.mjs`, move the `GLTF_COMPONENT_BYTE_LENGTHS.get(accessor.componentType)` lookup and its `throw new Error('accessor has unknown componentType')` above `if (accessor.bufferView === undefined) continue;`. Keep the `accessor.count` check first and keep the element byte range computation after the buffer view lookup so existing accessor validation and error messages stay unchanged.
- Reuse the existing `buildMinimalGlb` and `writeScratchGlb` helpers in the `Yusuf demo GLB validator` describe block for new scratch GLB tests: one for a bufferless accessor with `componentType: 9999` that must throw `/unknown componentType/`, and one for a bufferless accessor with a valid component type that must not throw.
- Add one behavior-only sentence to `product/specs/yusuf-demo-model-validation.md` stating that the component type rejection applies to every accessor, including one with no buffer view, without adding code, file paths, or implementation details.
- Leave the committed model, decoder, other validator rules, help pages, and documentation untouched because no command, flag, key binding, or model asset changes.

## Preserved behavior

1. A minimal GLB with SHORT and UNSIGNED_INT accessors inside their buffer view continues to be accepted, and accessors with SHORT or UNSIGNED_INT component types that extend past their buffer view continue to be rejected with `/accessor extends past its bufferView/`; the existing tests `accepts a minimal GLB with SHORT and UNSIGNED_INT accessors within their buffer view`, `rejects a minimal GLB whose UNSIGNED_INT accessor extends past its buffer view`, and `rejects a minimal GLB whose SHORT accessor extends past its buffer view` pin this, and moving the component lookup must not disturb the element-range calculation or its timing.
2. An unknown component type on an accessor that has a buffer view continues to be rejected with `/unknown componentType/`; the existing test `rejects a minimal GLB with an unknown accessor component type` pins it, and the moved validation must keep the same error message and still reject that accessor.
3. An accessor with a negative or fractional count continues to be rejected with `/invalid count/`; the existing test `rejects a minimal GLB with an invalid accessor count` pins it, and the count check must remain first so its error is not displaced by the moved component type check.
4. A buffer view that references a missing buffer or extends past its declared buffer length continues to be rejected with `/missing buffer/` and `/past its buffer/`; the existing tests `rejects a minimal GLB whose buffer view references a missing buffer` and `rejects a minimal GLB whose buffer view extends past its buffer length` pin it, and the moved accessor check must not alter buffer or buffer view validation.
5. The shipped Yusuf model continues to pass every deliverable assertion unchanged; the existing tests `ships one GLB within the model budget and a source tree within its budget`, `ships a valid glTF 2.0 binary with embedded resources`, `rejects a scratch copy whose BIN chunk length runs past the declared length`, `weights the trouser legs to the owning bone across the hip, knee, and ankle`, and `centers each sleeve blend band on the elbow joint` pin it, and the fix must not change `demo/yusuf/yusuf.glb` or the decoder path.

## Assumptions

1. The current validator has `if (accessor.bufferView === undefined) continue;` at `scripts/demo-yusuf.test.mjs:103` before `const componentBytes = GLTF_COMPONENT_BYTE_LENGTHS.get(accessor.componentType);` at `scripts/demo-yusuf.test.mjs:108` and `if (componentBytes === undefined) throw new Error('accessor has unknown componentType');` at `scripts/demo-yusuf.test.mjs:109`, so bufferless accessors skip component type validation.
2. The count check at `scripts/demo-yusuf.test.mjs:100-102` is the first check in the accessor loop: `if (!Number.isSafeInteger(accessor.count) || accessor.count < 0) { throw new Error('accessor has invalid count'); }`.
3. `GLTF_COMPONENT_BYTE_LENGTHS` at `scripts/demo-yusuf.test.mjs:15-22` maps all six glTF 2.0 component types (`5120`, `5121`, `5122`, `5123`, `5125`, `5126`), and the element range at `scripts/demo-yusuf.test.mjs:110-113` uses `componentBytes` only after the buffer view lookup.
4. `scripts/demo-yusuf.test.mjs:148-164` already provides `buildMinimalGlb(accessors, ...)` and `writeScratchGlb(name, buffer)`, and the `afterEach` at `scripts/demo-yusuf.test.mjs:31-34` removes the `temp/demo-yusuf-*` fixture directory after each test.
5. `product/specs/yusuf-demo-model-validation.md:5` states "An accessor whose component type is not one of those six types is rejected rather than treated as a one-byte element." without excluding accessors that have no buffer view.
6. `scripts/diff-checks.mjs:52` and `scripts/diff-checks.mjs:58` select the server test check when changed files start with `scripts/`, and `vitest.config.ts:14` includes `scripts/**/*.test.mjs` in the server project, so `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs` run the changed test.
7. The existing unknown component test at `scripts/demo-yusuf.test.mjs:403-408` includes `bufferView: 0`, so only accessors with a buffer view are currently covered; no existing test pins unknown component rejection for a bufferless accessor.

## Existing functionality

1. `validateGlb` at `scripts/demo-yusuf.test.mjs:47-122` already validates the GLB header, chunks, buffers, buffer views, accessors, and images; extend its existing accessor loop in place.
2. `GLTF_COMPONENT_BYTE_LENGTHS` at `scripts/demo-yusuf.test.mjs:15-22` is already the validation-only component byte size table keyed by glTF component type; reuse it for the moved check.
3. `buildMinimalGlb` at `scripts/demo-yusuf.test.mjs:148-156` already builds a minimal GLB from an arbitrary `accessors` array and omits any accessor field not supplied; reuse it unchanged for the bufferless accessor fixtures.
4. `writeScratchGlb` at `scripts/demo-yusuf.test.mjs:158-164` and the `afterEach` fixture cleanup at `scripts/demo-yusuf.test.mjs:31-34` already write and remove scratch GLB files under `temp/demo-yusuf-*`; reuse them unchanged.
5. `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification commands used by this test file and its prior validation fix.

## Implementation steps

1. In `scripts/demo-yusuf.test.mjs`, in `validateGlb`, move the `GLTF_COMPONENT_BYTE_LENGTHS.get(accessor.componentType)` lookup and the `throw new Error('accessor has unknown componentType')` check above `if (accessor.bufferView === undefined) continue;`, keeping the `accessor.count` check first and keeping `elementBytes`, `stride`, and `last` computed after the buffer view lookup. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and confirm lint and the server tests pass.
2. In the `Yusuf demo GLB validator` describe block of `scripts/demo-yusuf.test.mjs`, add a test using `buildMinimalGlb` and `writeScratchGlb` for an accessor `{ componentType: 9999, count: 1, type: 'SCALAR' }` with no `bufferView` that expects `validateGlb` to throw `/unknown componentType/`, and add a test for an accessor `{ componentType: 5126, count: 1, type: 'SCALAR' }` with no `bufferView` that expects `validateGlb` not to throw. Run `npm --silent run check:diff -- --quiet` and confirm every existing and new test passes.
3. In `product/specs/yusuf-demo-model-validation.md`, add a sentence to the `Accessor component sizes` section stating that the component type rejection applies to every accessor, including one with no buffer view. Run `npm --silent run check:diff -- --quiet`.
4. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md`, restore the comment-and-heading skeleton because no other entry remains, verify the diff, and commit and push to the PR branch. Run `npm --silent run check:diff -- --quiet` before committing.

## Tests

- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add a test that writes a minimal scratch GLB whose `accessors` array is `[{ componentType: 9999, count: 1, type: 'SCALAR' }]` with no `bufferView` and asserts `validateGlb` throws `/unknown componentType/`. Before the fix, the early `continue` skips the component lookup and this assertion fails; after the fix it throws as required.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add a test that writes a minimal scratch GLB whose `accessors` array is `[{ componentType: 5126, count: 1, type: 'SCALAR' }]` with no `bufferView` and asserts `validateGlb` does not throw, pinning that valid bufferless accessors still take the early exit without a range check.
- Keep all existing tests in `scripts/demo-yusuf.test.mjs` unchanged and passing: the valid SHORT/UNSIGNED_INT acceptance test, both out-of-bounds range tests, the unknown component type test with a buffer view, the invalid count test, the missing buffer test, the buffer length test, and all committed-model deliverable tests.
- Manual check: run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm every existing test and both new tests pass, with the committed model tests still green.

## Out of scope

- Changing `demo/yusuf/yusuf.glb`, the Blender build scripts, model geometry, materials, rigging, or animation.
- Changing `readAccessor` or `decodeGlb` or the four-type `GLTF_COMPONENT_BYTES` decode table.
- Changing GLB header, chunk, buffer, buffer view, count, or image validation rules and their error messages.
- Changing the demo page, vendored Three.js assets, `package.json`, `package-lock.json`, `src/`, or `web/`.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/` pages, since no command, flag, or key binding changes.
- Changing the PR description.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and confirm lint and the selected server tests pass for the changed files.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm every existing deliverable and validator test passes alongside the two new bufferless accessor tests.
- Confirm the regression is real: with the old ordering, `if (accessor.bufferView === undefined) continue;` returns before `GLTF_COMPONENT_BYTE_LENGTHS.get(accessor.componentType)` so the bufferless `componentType: 9999` fixture is accepted and the new rejection test fails; with the moved check it throws `/unknown componentType/`.
- Read `product/specs/yusuf-demo-model-validation.md` and confirm the `Accessor component sizes` section states that unknown component types are rejected on every accessor, including one with no buffer view, using behavior prose with no code, file paths, or implementation details.
