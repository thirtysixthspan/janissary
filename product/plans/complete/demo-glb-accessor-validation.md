# Correct the Yusuf demo GLB accessor validation and component byte sizes

**Complexity: 2/10** — 0 added production lines across 0 production files, 7 requirements and 8 test scenarios (p=3.85)

## Goal

Make the demo model test's GLB validator measure accessor element sizes with the complete glTF 2.0 component type table instead of guessing from two hard-coded types, reject unknown component types and invalid accessor counts, and check each buffer view against the buffer it references as well as the BIN payload. Add focused scratch-file tests that reproduce the undercounted UNSIGNED_INT and SHORT ranges and pin the new buffer and count checks without changing the committed model or existing model assertions.

## Requirements

1. The GLB validator in `scripts/demo-yusuf.test.mjs` measures accessor element sizes using every glTF 2.0 component type: signed byte `5120` and unsigned byte `5121` are 1 byte, signed short `5122` and unsigned short `5123` are 2 bytes, and unsigned int `5125` and float `5126` are 4 bytes.
2. An accessor whose `componentType` is not one of those six values is rejected with an error instead of defaulting to a 1-byte element.
3. An accessor whose `count` is not a non-negative safe integer is rejected before its byte range is computed, so an invalid count cannot collapse the bounds check.
4. Every buffer view's `buffer` index must be a safe integer that references a declared entry in `json.buffers`, and its `byteOffset + byteLength` must fit both that buffer's declared `byteLength` and the BIN payload. A buffer's declared `byteLength` must itself be a non-negative safe integer.
5. Focused tests build minimal valid GLBs in scratch files under `temp/` and assert that an UNSIGNED_INT accessor and separately a SHORT accessor whose computed range exceeds its buffer view are rejected, while a valid minimal GLB carrying both types within bounds is accepted. Tests also cover an unknown component type, invalid accessor counts, a buffer view referencing a missing buffer, and a buffer view exceeding its buffer's declared length.
6. The existing committed-model size, header, embedded-resource, malformed-BIN, and skin-weight tests keep passing unchanged.
7. A functional spec records the accessor component sizes and buffer view bounds enforced by the demo model check.

## Design decisions

- Add a complete validation-only component byte-size table keyed by glTF component type and use it in `validateGlb`. Keep the existing `GLTF_COMPONENT_BYTES` table used by `readAccessor` unchanged so the decoder's four supported decode types stay explicit and signed byte/short values are validated without being silently decoded through the wrong `readUInt32LE` default.
- Validate each buffer's declared `byteLength` as a non-negative safe integer in the existing buffers loop, then check each buffer view's `buffer` index and `byteOffset + byteLength` against that declared buffer length alongside the existing BIN payload check. This keeps both bounds explicit and rejects a view that fits the BIN chunk but overruns the buffer that declares it.
- Validate `accessor.count` with `Number.isSafeInteger(count) && count >= 0` before skipping accessors without a `bufferView`, so every accessor count is checked while the existing range formula and zero-count handling remain intact.
- Build minimal GLB fixtures with a small local helper in `scripts/demo-yusuf.test.mjs` that writes a proper 12-byte header, 4-byte-aligned JSON and BIN chunks, and an embedded payload. Reuse the existing `temp/demo-yusuf-*` fixture directory pattern and `afterEach` cleanup so scratch files stay untracked and removed.
- Keep all existing assertions and tests in `scripts/demo-yusuf.test.mjs` untouched; add new tests beside them and reuse the local `validateGlb` function directly.

## Preserved behavior

1. The model stays the only top-level `.glb` and both the 12 MB model budget and 10 MB source tree budget hold; the test `ships one GLB within the model budget and a source tree within its budget` pins it, and accepting an extra top-level `.glb` or over-budget tree must fail.
2. The shipped model remains a valid glTF 2.0 binary with embedded resources, at least one skin and material, and embedded image views; the test `ships a valid glTF 2.0 binary with embedded resources` pins it, and rejecting the committed model or accepting an external image URI must fail.
3. A scratch copy whose BIN chunk length runs past the declared file length is still rejected; the test `rejects a scratch copy whose BIN chunk length runs past the declared length` pins it, and the new validation must run only after the chunk bounds checks so that error remains unchanged.
4. The shipped model's trouser, boot, and sleeve weights continue to decode and pass their assertions; the tests `weights the trouser legs to the owning bone across the hip, knee, and ankle` and `centers each sleeve blend band on the elbow joint` pin it, and the stricter accessor and buffer view checks must accept the committed model without changing its decoded values.

## Assumptions

1. The current validator computes element bytes with the ternary in `scripts/demo-yusuf.test.mjs:88` (`accessor.componentType === 5126 ? 4 : accessor.componentType === 5123 ? 2 : 1`), defaults every other component type to 1 byte, and does not check `accessor.count` validity before computing the range.
2. The current buffer loop (`scripts/demo-yusuf.test.mjs:68-72`) checks only external URIs and whether each declared buffer extends past the BIN payload; the current buffer view loop (`scripts/demo-yusuf.test.mjs:73-80`) checks `byteOffset` and `byteLength` against the BIN payload only, never reading `view.buffer` or the referenced buffer's declared `byteLength`.
3. `scripts/demo-yusuf.test.mjs:14` already defines `GLTF_COMPONENT_BYTES` with four decode types (`5121`, `5123`, `5125`, `5126`), and `readAccessor` at `scripts/demo-yusuf.test.mjs:115-150` maps unknown types to `unsupported accessor layout`.
4. `temp/` is gitignored and the existing model test uses `mkdirSync('temp', { recursive: true })`, `mkdtempSync(path.resolve('temp/demo-yusuf-'))`, and `afterEach` cleanup (`scripts/demo-yusuf.test.mjs:23-26`, `:250-261`), so scratch GLB fixtures follow the same pattern.
5. The Vitest server project includes `scripts/**/*.test.mjs` (`vitest.config.ts:14`), and `check-diff` selects server tests when a changed path starts with `scripts/` (`scripts/diff-checks.mjs:52`, `:58`), so both `check:diff` and a direct `npm run test:server -- scripts/demo-yusuf.test.mjs` run the changed test.
6. No existing spec under `product/specs/` covers the demo model validator; `product/specs/yusuf-limb-skinning.md` covers limb skinning only, so this fix creates a new spec for the validated model structure.

## Existing functionality

1. `validateGlb` in `scripts/demo-yusuf.test.mjs:39-100` already validates the GLB header, chunk alignment and bounds, JSON asset version, embedded buffers, buffer view bounds, accessor ranges, and images; extend its buffers, buffer views, and accessors loops in place.
2. `scripts/demo-yusuf.test.mjs:102-105` already has `binChunkOffset` and the test file already holds the `GLB_MAGIC`, `CHUNK_JSON`, `CHUNK_BIN`, and fixture constants needed to build minimal GLBs.
3. `scripts/demo-yusuf.test.mjs:227-319` already holds the deliverable tests and the existing malformed-BIN fixture pattern that the new tests extend with their own scratch files.
4. `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification commands used by the current test file and its plan.

## Implementation steps

1. Update `scripts/demo-yusuf.test.mjs` so `validateGlb` uses an explicit six-entry component byte-size table (`5120` and `5121` -> 1, `5122` and `5123` -> 2, `5125` and `5126` -> 4) and throws on an unknown component type; validate `accessor.count` as a non-negative safe integer; validate declared buffer lengths, each buffer view's buffer reference, and the view's bounds against both the declared buffer length and the BIN payload. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and confirm lint and the server tests pass.
2. Add a minimal GLB builder helper and its scratch-file fixture handling to `scripts/demo-yusuf.test.mjs`, then add tests for accepted SHORT and UNSIGNED_INT accessors within bounds, rejected out-of-bounds UNSIGNED_INT and SHORT accessors, unknown component types, invalid counts, missing buffer references, and views exceeding the declared buffer length. Run `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs`, confirming all existing and new tests pass.
3. Create the functional spec under `product/specs/` describing the complete glTF component sizes, unknown-type and count rejection, and buffer view bounds in behavior-only prose without code, file paths, or implementation details. Run `npm --silent run check:diff -- --quiet`.
4. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, and remove the resolved first entry from `product/backlog/pull-request.md` while leaving the remaining entry byte-for-byte unchanged. Verify the diff and commit and push to the PR branch.

## Tests

- `scripts/demo-yusuf.test.mjs`: add a minimal GLB builder wrapper that writes proper JSON and BIN chunks into a scratch file under `temp/demo-yusuf-*`, and add focused tests:
  - A minimal valid GLB with a SHORT accessor and an UNSIGNED_INT accessor whose computed ranges fit their buffer view passes `validateGlb` without throwing.
  - A minimal GLB with an UNSIGNED_INT accessor of 2 elements in a 4-byte buffer view has a computed range of 8 bytes and is rejected with `/accessor extends past its bufferView/`; the old ternary would compute 2 bytes and accept it.
  - A minimal GLB with a SHORT accessor of 3 elements in a 4-byte buffer view has a computed range of 6 bytes and is rejected with `/accessor extends past its bufferView/`; the old ternary would compute 3 bytes and accept it.
  - A minimal GLB with an unknown component type such as `9999` is rejected with `/unknown componentType/`.
  - Minimal GLBs with negative and fractional accessor counts are rejected with `/invalid count/`.
  - A minimal GLB whose buffer view references an undeclared buffer index is rejected with `/missing buffer/`.
  - A minimal GLB whose buffer view fits the BIN payload but exceeds the declared buffer `byteLength` is rejected with `/past its buffer/`.
- Preserved tests in `scripts/demo-yusuf.test.mjs` stay byte-for-byte unchanged and continue to pass: the model/source budget test, the glTF embedded-resource test, the malformed-BIN rejection test, the trouser/boot weight test, and the sleeve elbow test.
- Manual check: run `npm run test:server -- scripts/demo-yusuf.test.mjs` and read the failure messages of the new rejection tests alongside the passing committed-model test.

## Out of scope

- Changing `demo/yusuf/yusuf.glb`, the Blender scripts, model geometry, materials, rigging, or animation.
- Extending `readAccessor` or `decodeGlb` to decode signed byte or signed short values; only validation measures all six glTF component types.
- Changes to the demo page, vendored Three.js assets, `package.json`, `package-lock.json`, `src/`, or `web/`.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`, or `help/` pages, since no command, flag, or key binding changes.
- Resolving the other entry in `product/backlog/pull-request.md` or changing the PR description.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and confirm lint passes for `scripts/demo-yusuf.test.mjs` and the selected server tests pass.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm every existing test and every new minimal-GLB test passes, including the unchanged model/source budget, glTF embedded-resource, malformed-BIN, trouser/boot weight, and sleeve assertions.
- Confirm the new tests reproduce the reported failure: before the fix, the UNSIGNED_INT and SHORT fixtures compute 1-byte elements and pass the buffer view check, and unknown component types and missing buffer references are not rejected; after the fix each is rejected with the expected error.
- Read the new spec under `product/specs/` and confirm it states all six glTF component sizes, rejects unknown types and invalid counts, and requires buffer views to reference a declared buffer within both the declared buffer length and the binary payload, with no code, file paths, or implementation details.
