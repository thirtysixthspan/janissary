# Require embedded GLB images to declare a matching media type

**Complexity: 1/10** — 0 added production lines across 0 production files, 4 requirements and 3 test scenarios (p=3.22)

## Goal

Make the Yusuf demo model deliverable check reject an embedded image that omits its declared media type, so a GLB cannot bypass the documented media-type requirement by leaving `mimeType` undefined. The validator currently compares `image.mimeType` only when it is defined, which lets an embedded image with a valid buffer view and valid image bytes pass without declaring a type even though glTF 2.0 requires that field for embedded images and the functional spec says the declared media type must match the embedded data. Enforce the declaration, add regression coverage for missing, mismatched, and matching image media types, and make the spec explicit about the rejection.

## Requirements

1. An embedded image with a valid buffer view and valid embedded image data but no declared `mimeType` is rejected by the GLB validator in `scripts/demo-yusuf.test.mjs`. This comes from the reported finding "Require embedded images in the GLB validator to declare a media type that matches their data" and the functional spec sentence "Its declared media type must match its embedded data".
2. An embedded image whose declared `mimeType` disagrees with its detected embedded data continues to be rejected with the existing mismatch error, and a dedicated test pins that rejection because no existing test covers it.
3. An embedded image whose declared `mimeType` matches its detected embedded data is accepted.
4. The functional spec for Yusuf demo model validation records that an embedded image must declare a media type matching its embedded data and that a missing or mismatched declaration is rejected.

## Design decisions

- In `validateGlb` in `scripts/demo-yusuf.test.mjs`, keep the media-type check after `validateImageData` detects the data type. Replace the conditional `image.mimeType !== undefined && image.mimeType !== detectedMime` with an explicit missing declaration check that throws a clear error naming the missing `mimeType`, followed by the existing mismatch check with its current error message. Rejecting the missing field before the mismatch comparison keeps the two failures distinct and leaves all existing structural and malformed-data errors untouched.
- Build the minimal valid embedded image fixture as a small WebP payload accepted by the existing `validateWebp` rules: an exact RIFF length, a single VP8X chunk, and positive 1 by 1 dimensions. Wrap it through the existing `encodeGlb` and `writeScratchGlb` helpers with one buffer, one buffer view covering the payload, and one image entry, so the fixture exercises the real image validation path without depending on the committed model.
- Add focused tests in the `Yusuf demo GLB validator` describe block for the missing `mimeType` rejection, the mismatched `mimeType` rejection, and acceptance when `mimeType` matches the embedded WebP data. Assert the specific error text for each rejection so an earlier generic check cannot satisfy the test.
- Update the `Embedded image data` section of `product/specs/yusuf-demo-model-validation.md` with a behavior-only sentence stating that an embedded image must declare a media type matching its embedded data and that a missing or mismatched declaration is rejected, without code, file paths, or implementation details.
- Leave the committed model, decoder, other validator rules and their error messages, help pages, and documentation untouched because no command, flag, key binding, or model asset changes.

## Preserved behavior

1. The committed Yusuf model continues to pass every deliverable assertion, including the embedded-resource check and its 72 embedded images that all declare `image/webp`; the tests `ships one GLB within the model budget and a source tree within its budget` and `ships a valid glTF 2.0 binary with embedded resources` pin it, and rejecting the committed model after the new missing-type check must fail.
2. An embedded image with an external URI continues to be rejected with `/external uri/`; the existing test `rejects a minimal GLB with an external image uri` pins it, and changing the media-type check must not disturb the URI check that runs earlier in the image loop.
3. An embedded image with no buffer view continues to be rejected with `/no bufferView/`; the existing test `rejects a minimal GLB whose image has no buffer view` pins it, and adding the media-type requirement must keep the missing-buffer-view error unchanged.
4. Malformed embedded image data and image data extending past the binary payload continue to be rejected with `/image 0/` and `/past the BIN chunk/`; the existing tests `rejects a minimal GLB whose image data is malformed` and `rejects a minimal GLB whose embedded image data extends past the binary payload` pin it, and the new media-type check must not replace the errors produced by the existing data and bounds checks.
5. All existing accessor, buffer, buffer view, header, chunk, and skinning behavior remains unchanged; the existing tests in the `Yusuf demo GLB validator` describe block and the deliverable skinning tests pin it, and editing only the image media-type check must keep every existing assertion passing.

## Assumptions

1. The current image media-type check at `scripts/demo-yusuf.test.mjs:264` is `if (image.mimeType !== undefined && image.mimeType !== detectedMime) {` followed by `throw new Error(\`image ${index} mimeType does not match its embedded data\`);` at `scripts/demo-yusuf.test.mjs:265`, so an embedded image with no `mimeType` skips both the check and the throw.
2. `validateGlb` at `scripts/demo-yusuf.test.mjs:249-267` validates the image URI, buffer view presence and binary buffer membership, BIN chunk presence, data bounds, and embedded data before computing `detectedMime` with `validateImageData(data, index)` at `scripts/demo-yusuf.test.mjs:263`.
3. `validateWebp` at `scripts/demo-yusuf.test.mjs:48-100` accepts a WebP payload whose RIFF length matches its data length, whose chunks are bounded and aligned, and whose single VP8X chunk has size at least 10 and positive width and height; `validateImageData` at `scripts/demo-yusuf.test.mjs:169-179` classifies such a payload as `image/webp`.
4. `encodeGlb` at `scripts/demo-yusuf.test.mjs:276-293` builds a valid GLB from JSON and a binary buffer, and `writeScratchGlb` at `scripts/demo-yusuf.test.mjs:305-311` writes it under `temp/demo-yusuf-*` with cleanup through `afterEach` at `scripts/demo-yusuf.test.mjs:30-35`.
5. The existing `Yusuf demo GLB validator` tests at `scripts/demo-yusuf.test.mjs:541-651` cover external image URI, missing image buffer view, malformed image data, and image data extending past the payload, and none covers a missing or mismatched `mimeType`; the committed `demo/yusuf/yusuf.glb` contains 72 embedded images and all declare `image/webp`, and the current test file passes all 19 tests.
6. `product/specs/yusuf-demo-model-validation.md:13` says "Its declared media type must match its embedded data" without stating that a missing declaration is itself rejected.
7. The Vitest server project includes `scripts/**/*.test.mjs` at `vitest.config.ts:14`, and `scripts/diff-checks.mjs:52-62` selects the server test check when a changed file starts with `scripts/`, so both `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs` run the changed test.

## Existing functionality

1. `validateGlb` at `scripts/demo-yusuf.test.mjs:181-269` already validates GLB header, chunks, buffers, buffer views, accessors, and images; extend only its existing image media-type check in place.
2. `validateWebp` at `scripts/demo-yusuf.test.mjs:48-100` and `validateImageData` at `scripts/demo-yusuf.test.mjs:169-179` already recognize and validate embedded WebP data; reuse them unchanged by feeding the new fixture a minimal valid WebP payload.
3. `encodeGlb` at `scripts/demo-yusuf.test.mjs:276-293` and `writeScratchGlb` at `scripts/demo-yusuf.test.mjs:305-311` already build and write minimal GLB scratch files under `temp/demo-yusuf-*`; reuse them unchanged for the new media-type fixtures.
4. `$janissary/scripts/run.mjs check:diff` (run in quiet mode as `npm --silent run check:diff -- --quiet`) and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification commands used by this test file and its prior validation fixes.

## Implementation steps

1. In `scripts/demo-yusuf.test.mjs`, in the `images` loop of `validateGlb`, replace the conditional media-type comparison with an explicit missing-declaration rejection for `image.mimeType === undefined` that names the missing `mimeType`, followed by the existing `image.mimeType !== detectedMime` comparison and its current error message. Keep the check after `validateImageData` and leave every earlier image check, all other validator loops, the decoder, and the committed model untouched. Run `$janissary/scripts/run.mjs check-diff` and confirm lint and the server tests pass.
2. In `scripts/demo-yusuf.test.mjs`, add minimal embedded WebP fixture support and tests in the `Yusuf demo GLB validator` describe block: build a minimal valid WebP payload and encode a GLB with one buffer, one buffer view covering the payload, and one image entry. Add tests asserting a missing `mimeType` throws with the missing-declaration error, a mismatched `mimeType` such as `image/png` over WebP data throws with the existing mismatch error, and a matching `image/webp` declaration passes without throwing. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm every existing and new test passes.
3. Update the `Embedded image data` section of `product/specs/yusuf-demo-model-validation.md` to state that an embedded image must declare a media type that matches its embedded data and that an embedded image with no declared media type or one that disagrees with its data is rejected. Run `$janissary/scripts/run.mjs check-diff` and confirm the spec states the missing and mismatched rejection in behavior-only prose.
4. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md` while leaving the remaining entries byte-for-byte unchanged, run `$janissary/scripts/run.mjs check-diff`, verify the diff, and commit and push the completed fix to the PR branch.

## Tests

- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add a test that writes a minimal GLB containing a valid embedded WebP image with a buffer view but no `mimeType` and asserts `validateGlb` throws the missing-declaration error. Before the fix, the `image.mimeType !== undefined && ...` guard skips the comparison and the fixture passes validation, so this assertion fails; after the fix it throws as required.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add a test that writes a minimal GLB with the same valid embedded WebP payload and `mimeType: 'image/png'` and asserts `validateGlb` throws the existing `mimeType does not match its embedded data` error, pinning the mismatch rejection that currently has no test.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add a test that writes a minimal GLB with the same valid embedded WebP payload and `mimeType: 'image/webp'` and asserts `validateGlb` does not throw, pinning that a matching declaration on a minimal embedded image is accepted.
- Keep all existing tests in `scripts/demo-yusuf.test.mjs` unchanged and passing, including the committed-model deliverable tests, the external URI and missing buffer-view tests, the malformed image data and past-payload bounds tests, and the accessor and buffer validation tests.
- Manual check: run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm every existing test and all three new media-type tests pass, with the committed model tests still green.

## Out of scope

- Changing `demo/yusuf/yusuf.glb`, the Blender build scripts, model geometry, materials, rigging, or animation.
- Changing the embedded image container validators, `validateImageData`, `readAccessor`, or `decodeGlb`, or changing existing image URI, buffer-view, malformed-data, or bounds error messages.
- Changing GLB header, chunk, buffer, buffer view, accessor, or skinning behavior.
- Changing the demo page, vendored Three.js assets, `package.json`, `package-lock.json`, `src/`, or `web/`.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/` pages, since no command, flag, or key binding changes.
- Resolving any other entry in `product/backlog/pull-request.md` or changing the PR description.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (quietly with `npm --silent run check:diff -- --quiet`) and confirm lint and the selected server tests pass for the changed files.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm every existing deliverable and validator test passes alongside the three new media-type tests, including the unchanged committed-model, external-URI, missing-buffer-view, malformed-data, and bounds assertions.
- Confirm the regression is real by reading the new missing-`mimeType` fixture against the old condition: with `image.mimeType` undefined, `image.mimeType !== undefined && image.mimeType !== detectedMime` is false, so the old validator accepts the fixture and the new rejection test would fail; with the fix it throws the missing-declaration error, while the matching fixture proves valid embedded WebP data still passes.
- Read `product/specs/yusuf-demo-model-validation.md` and confirm the `Embedded image data` section states that every embedded image declares a matching media type and that a missing or mismatched declaration is rejected, using behavior prose with no code, file paths, or implementation details.
