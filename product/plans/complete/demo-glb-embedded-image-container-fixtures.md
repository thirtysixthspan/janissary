# Add colocated GLB fixtures for embedded PNG, JPEG, and WebP image containers

**Complexity: 5/10** — 0 added production lines across 0 production files, 37 requirements and 42 test scenarios (p=5.53)

## Goal

The Yusuf demo model deliverable validator in `scripts/demo-yusuf.test.mjs` rejects malformed embedded PNG, JPEG, and WebP image containers, but the committed `demo/yusuf/yusuf.glb` embeds only WebP images using VP8 and VP8X chunks. No test runs the PNG parser, the JPEG parser, or the WebP VP8L branch, and the existing negative image cases do not pin the RIFF length, chunk bounds, VP8 keyframe start-code, PNG IHDR and IEND, JPEG frame, segment and EOI, media-type mismatch, or non-binary image buffer rules. Add synthetic valid and deliberately damaged fixtures beside the existing image validator tests so every claimed container rule is enforced and each rejection names the specific error the functional spec requires.

## Requirements

1. A GLB with a minimal valid embedded PNG containing a valid signature, a first IHDR chunk with positive dimensions, bounded chunks, and IEND is accepted by `validateGlb`, exercising `validatePng`. This comes from the review finding "no test executes validatePng, validateJpeg, or the WebP VP8L branch" and the spec claim "PNG files must carry a valid signature, a first IHDR chunk with positive dimensions, bounded chunks, and IEND."
2. A GLB whose embedded PNG has a damaged signature is rejected with `image 0 has unrecognized embedded data`, pinning the signature requirement.
3. A GLB whose first PNG chunk is not IHDR is rejected with `image 0 PNG does not start with IHDR`.
4. A GLB whose PNG IHDR chunk is shorter than 13 bytes is rejected with `image 0 PNG does not start with IHDR`.
5. A GLB whose PNG IHDR has zero width or zero height is rejected with `image 0 PNG has invalid dimensions`.
6. A GLB whose PNG chunk header extends past the image data is rejected with `image 0 PNG chunk header extends past its data`.
7. A GLB whose declared PNG chunk length extends past the image data is rejected with `image 0 PNG chunk extends past its data`.
8. A GLB whose PNG has no IEND chunk is rejected with `image 0 PNG is incomplete`.
9. A GLB with bytes after its PNG IEND chunk is rejected with `image 0 PNG has trailing data after IEND`.
10. A GLB with a minimal valid embedded JPEG containing SOI, a positive-dimension frame header, SOS, and EOI is accepted by `validateGlb`, exercising `validateJpeg`.
11. A GLB whose JPEG marker byte is not `0xff` is rejected with `image 0 JPEG marker is damaged`.
12. A GLB whose JPEG marker run reaches EOF is rejected with `image 0 JPEG ends inside a marker`.
13. A GLB whose JPEG segment lacks its length bytes is rejected with `image 0 JPEG segment is truncated`.
14. A GLB whose declared JPEG segment length extends past the image data is rejected with `image 0 JPEG segment extends past its data`.
15. A GLB whose JPEG frame header is shorter than 7 bytes is rejected with `image 0 JPEG frame header is too short`.
16. A GLB whose JPEG frame has zero width or zero height is rejected with `image 0 JPEG has invalid dimensions`.
17. A GLB whose JPEG scan appears before any frame header is rejected with `image 0 JPEG scan has no frame header`.
18. A GLB whose JPEG ends after a frame segment without an EOI or scan is rejected with `image 0 JPEG is incomplete`.
19. A GLB whose JPEG scan is missing its trailing EOI bytes is rejected with `image 0 JPEG end marker is damaged`.
20. A GLB whose JPEG EOI marker appears without a frame or with trailing bytes is rejected with `image 0 JPEG end marker is invalid`.
21. A GLB with a minimal valid embedded WebP using a VP8 chunk with explicit positive dimensions is accepted by `validateGlb`.
22. A GLB with a minimal valid embedded WebP using a VP8L chunk with explicit positive dimensions is accepted by `validateGlb`, exercising the untested VP8L branch.
23. A GLB with a minimal valid embedded WebP using a VP8X chunk with explicit positive dimensions is accepted by `validateGlb`.
24. A GLB whose WebP RIFF length does not equal its total data length minus 8 is rejected with `image 0 WebP RIFF length does not match its data`.
25. A GLB whose WebP chunk header extends past the image data is rejected with `image 0 WebP chunk header extends past its data`.
26. A GLB whose declared WebP chunk length extends past the image data is rejected with `image 0 WebP chunk extends past its data`.
27. A GLB whose WebP VP8X header is shorter than 10 bytes is rejected with `image 0 WebP VP8X header is too short`.
28. A GLB whose WebP VP8 frame is shorter than 10 bytes is rejected with `image 0 WebP VP8 frame is too short`.
29. A GLB whose WebP VP8 first byte marks a non-key frame is rejected with `image 0 WebP VP8 frame is not a key frame`.
30. A GLB whose WebP VP8 start code is not `9d 01 2a` is rejected with `image 0 WebP VP8 start code is damaged`.
31. A GLB whose WebP VP8 dimensions are zero is rejected with `image 0 WebP VP8 has invalid dimensions`.
32. A GLB whose WebP VP8L chunk is shorter than 5 bytes is rejected with `image 0 WebP VP8L signature is damaged`.
33. A GLB whose WebP VP8L signature byte is not `0x2f` is rejected with `image 0 WebP VP8L signature is damaged`.
34. A GLB whose WebP has no VP8, VP8L, or VP8X image header is rejected with `image 0 WebP has no image payload`.
35. A GLB whose valid embedded PNG data disagrees with its declared `mimeType` is rejected with `image 0 mimeType does not match its embedded data`.
36. A GLB whose valid embedded JPEG data disagrees with its declared `mimeType` is rejected with `image 0 mimeType does not match its embedded data`.
37. A GLB whose image buffer view references a declared buffer other than the binary buffer is rejected with `image data is not in the binary buffer`.

## Design decisions

- Keep the fixtures colocated in `scripts/demo-yusuf.test.mjs` beside the existing embedded-image tests. Build each minimal GLB through the existing `encodeGlb`, `buildImageGlb` or a small local JSON object, and `writeScratchGlb` helper so every case runs the public `validateGlb` path against a scratch fixture cleaned up by `afterEach`. Do not add external fixture files or modify the committed model.
- Add small local payload and container builders for PNG chunks, JPEG markers and segments, and WebP RIFF files with parity padding. Make valid fixtures minimal and generate damaged cases by mutating a byte, truncating, or appending bytes so each test reaches exactly one intended branch.
- Set each fixture's `mimeType` to the detected format whenever the test targets structural container damage, so the container error is reached before the media-type comparison. Keep the dedicated media-type mismatch tests separate.
- Add new `it` cases to the existing `Yusuf demo GLB validator` describe block without altering existing tests or the validator functions. The test-only change needs no production edits and no help page updates.
- Confirm the `Embedded image data` section of `product/specs/yusuf-demo-model-validation.md` already states every container, media-type, and binary-buffer requirement. Do not edit the spec for a test-only change unless the implementation reveals a mismatch with its prose.

## Preserved behavior

1. The committed `demo/yusuf/yusuf.glb` model continues to satisfy every deliverable assertion, including its 72 embedded `image/webp` resources. The existing tests `ships one GLB within the model budget and a source tree within its budget` and `ships a valid glTF 2.0 binary with embedded resources` pin it, and the new fixtures must not loosen or alter committed-model validation.
2. Scratch copies with malformed GLB containers or damaged committed image data continue to be rejected with their existing messages. The existing tests `rejects a scratch copy whose BIN chunk length runs past the declared length` and `rejects a scratch copy with damaged embedded image data` pin it, and adding synthetic fixtures must not change those errors.
3. Existing accessor validation remains unchanged, including component size checks, unknown component types, bufferless accessors, invalid counts, and bounds. The existing tests `accepts a minimal GLB with SHORT and UNSIGNED_INT accessors within their buffer view`, `rejects a minimal GLB with an unknown accessor component type`, `rejects a minimal GLB whose bufferless accessor has an unknown component type`, `rejects a minimal GLB with an invalid accessor count`, and `rejects a minimal GLB whose UNSIGNED_INT accessor extends past its buffer view` pin it, and the new fixture helpers must leave those tests untouched.
4. Existing buffer and buffer view validation remains unchanged, including missing buffers and views extending past a buffer or the BIN chunk. The existing tests `rejects a minimal GLB whose buffer view references a missing buffer` and `rejects a minimal GLB whose buffer view extends past its buffer length` pin it, and adding new image fixtures must not change those guards.
5. Existing image validation remains unchanged for external URIs, missing buffer views, malformed image data, image data extending past the BIN chunk, and missing, mismatched, and matching media types. The existing tests `rejects a minimal GLB with an external image uri`, `rejects a minimal GLB whose image has no buffer view`, `rejects a minimal GLB whose image data is malformed`, `rejects a minimal GLB whose embedded image data extends past the binary payload`, `rejects a minimal GLB whose embedded image omits its mimeType`, `rejects a minimal GLB whose embedded image mimeType disagrees with its data`, and `accepts a minimal GLB whose embedded image declares its matching mimeType` pin it, and the new cases must not replace or reword those assertions.
6. The model skinning and sleeve-weight assertions continue to pass unchanged. The existing tests `weights the trouser legs to the owning bone across the hip, knee, and ankle` and `centers each sleeve blend band on the elbow joint` pin it, and this test-only change must not affect them.

## Assumptions

1. `scripts/demo-yusuf.test.mjs:48`, `:102`, and `:133` define `function validateWebp(data, index)`, `function validatePng(data, index)`, and `function validateJpeg(data, index)`, and `scripts/demo-yusuf.test.mjs:169-179` selects them with `isPng`, `isJpeg`, and `isWebp` checks in `validateImageData`.
2. `scripts/demo-yusuf.test.mjs:250-267` validates each image's URI, buffer view, binary buffer membership, payload bounds, and detected data type before comparing `image.mimeType` at `:264-267`; the error `image data is not in the binary buffer` is thrown at `scripts/demo-yusuf.test.mjs:255`.
3. `scripts/demo-yusuf.test.mjs:277-294` defines `encodeGlb`, `:296-304` defines `minimalWebp`, `:306-313` defines `buildImageGlb`, and `:325-331` defines `writeScratchGlb`, which writes fixtures under `temp/demo-yusuf-*` and relies on `afterEach` cleanup at `scripts/demo-yusuf.test.mjs:30-35`.
4. The existing `Yusuf demo GLB validator` describe block starts at `scripts/demo-yusuf.test.mjs:561` and already contains minimal image cases for external URIs, missing buffer views, malformed data, payload bounds, and missing, mismatched, and matching `mimeType`; the current suite passes 22 tests.
5. At the current branch head, `demo/yusuf/yusuf.glb` contains 72 embedded images, all declaring `image/webp`, with 48 VP8 and 24 VP8X chunks and no PNG, JPEG, or VP8L image.
6. `product/specs/yusuf-demo-model-validation.md:13` states "WebP files must state their exact RIFF length, contain bounded chunks, and carry a valid VP8, VP8L, or VP8X image header with positive dimensions; PNG files must carry a valid signature, a first IHDR chunk with positive dimensions, bounded chunks, and IEND; JPEG files must carry valid markers, a frame with positive dimensions, bounded segments, and EOI. A model whose embedded image data is malformed or damaged is rejected."
7. `scripts/diff-checks.mjs:52-58` selects `test:server` whenever a changed file starts with `scripts/`, and `vitest.config.ts:14` includes `scripts/**/*.test.mjs` in the server project, so `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs` both run the changed test file.

## Existing functionality

1. `validateGlb` at `scripts/demo-yusuf.test.mjs:181-270` already validates the GLB header, chunks, buffers, buffer views, accessors, and images; the new fixtures reuse it as the single validation entry point.
2. `encodeGlb` at `scripts/demo-yusuf.test.mjs:277-294`, `buildImageGlb` at `scripts/demo-yusuf.test.mjs:306-313`, and `writeScratchGlb` at `scripts/demo-yusuf.test.mjs:325-331` already build and write scratch GLBs with cleanup; extend their use rather than add another fixture-writing path.
3. `minimalWebp` at `scripts/demo-yusuf.test.mjs:296-304` already supplies a minimal VP8X WebP for media-type tests; leave it unchanged and add focused container builders beside it.
4. `$janissary/scripts/run.mjs check-diff` (quietly `npm --silent run check:diff -- --quiet`) and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification commands used by prior validation fixes in this file.

## Implementation steps

1. In `scripts/demo-yusuf.test.mjs`, add minimal colocated payload and container helper functions beside `minimalWebp`, `buildImageGlb`, and `writeScratchGlb` for PNG chunks with signature, IHDR, and IEND, JPEG SOI, frame, SOS, and EOI sequences, and WebP RIFF files with VP8, VP8L, and VP8X chunks, using little-endian RIFF sizes, 2-byte WebP chunk padding, and big-endian PNG lengths. Keep the existing helpers and validators unchanged. Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes.
2. In the `Yusuf demo GLB validator` describe block, add PNG fixture tests covering valid acceptance, damaged signature, non-IHDR and short first IHDR, zero width and height, chunk header and chunk length bounds, missing IEND, and trailing bytes after IEND using `buildImageGlb` or `encodeGlb` with `writeScratchGlb`. Assert the exact error fragments from Requirements 1 through 9. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm the new PNG cases and every existing test pass.
3. In the `Yusuf demo GLB validator` describe block, add JPEG fixture tests covering valid acceptance, damaged marker bytes, marker runs ending at EOF, truncated and oversized segments, short frame headers, zero frame width and height, scan before frame, missing or damaged EOI, and invalid EOI placement, asserting the exact messages from Requirements 10 through 20. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm the new JPEG cases and every existing test pass.
4. In the `Yusuf demo GLB validator` describe block, add WebP fixture tests covering valid VP8, VP8L, and VP8X acceptance with explicit dimensions, RIFF length mismatch, chunk header and chunk length bounds, short VP8X header, short VP8 frame, non-key VP8 frame, damaged VP8 start code, zero VP8 width and height, short VP8L payload, damaged VP8L signature, no image payload, PNG and JPEG media-type mismatches, and an image buffer view on a non-binary buffer, asserting the exact messages from Requirements 21 through 37. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm every new and existing test passes.
5. Re-read `product/specs/yusuf-demo-model-validation.md` and confirm the `Embedded image data` section already states every rule pinned by Requirements 1 through 37, leaving it unchanged when no mismatch appears. Run `$janissary/scripts/run.mjs check-diff` and confirm the working tree contains only the test change, plan file, and backlog removal.
6. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md` while preserving every other entry byte-for-byte, run `$janissary/scripts/run.mjs check-diff`, verify the diff, and commit and push the completed fix to the PR branch.

## Tests

- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add a minimal valid PNG fixture through `buildImageGlb` and `writeScratchGlb`; assert `validateGlb` accepts it with `mimeType: 'image/png'`. This exercises `validatePng` and Requirement 1.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add damaged PNG fixtures for a changed signature byte, a first chunk type other than IHDR, a short IHDR, zero width, zero height, a truncated chunk header, a chunk length past the data, a PNG without IEND, and bytes after IEND; assert each throws the exact message in Requirements 2 through 9.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add a minimal valid JPEG fixture with positive frame dimensions and trailing SOS and EOI; assert `validateGlb` accepts it with `mimeType: 'image/jpeg'`. This exercises `validateJpeg` and Requirement 10.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add damaged JPEG fixtures for a non-`0xff` marker byte, a trailing `0xff` marker run, a missing length, a segment length past the data, a too-short frame header, zero width, zero height, a scan before any frame, a frame ending at EOF, a scan missing EOI, an EOI without a frame, and trailing data after a frame EOI; assert each throws the exact message in Requirements 11 through 20.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add minimal valid WebP VP8, VP8L, and VP8X fixtures with explicit positive dimensions and assert `validateGlb` accepts each with `mimeType: 'image/webp'`. This exercises the VP8L branch and Requirements 21 through 23.
- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo GLB validator`: add damaged WebP fixtures for RIFF length mismatch, partial chunk header, chunk length past data, short VP8X header, short VP8 frame, non-key VP8 frame, damaged VP8 start code, zero VP8 width, zero VP8 height, short VP8L payload, damaged VP8L signature, empty and unknown-chunk payloads with no image header, PNG and JPEG media-type mismatches, and an image buffer view referencing a second declared buffer; assert each throws the exact message in Requirements 24 through 37.
- Keep the committed-model deliverable tests, the existing accessor and buffer-view tests, and the existing media-type tests unchanged; run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm all existing plus new tests pass.
- Manual check: in a Vitest run of `scripts/demo-yusuf.test.mjs`, confirm the valid PNG, JPEG, VP8, VP8L, and VP8X fixtures are accepted while each malformed fixture fails with its own error text rather than a generic `/image 0/` check.

## Out of scope

- Changing `scripts/demo-yusuf.test.mjs` validator logic, error messages, or the committed `demo/yusuf/yusuf.glb` model.
- Changing accessor, buffer, buffer view, GLB container, skinning, or sleeve-weight behavior.
- Editing `demo/yusuf/source/`, `src/`, `web/`, `package.json`, or `package-lock.json`.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, `help/`, or `product/specs/` when the spec already states the tested rules.
- Resolving any other entry in `product/backlog/pull-request.md` or changing the PR description.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` in quiet mode with `npm --silent run check:diff -- --quiet` and confirm lint and the selected server tests pass for the changed files.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm every existing deliverable and validator test passes beside all new PNG, JPEG, and WebP container cases.
- Confirm the fixtures exercise the intended branches by running the focused test file and checking that each new rejection assertion fails if its error text is changed to a broader prefix; every new case asserts a specific message fragment from the plan rather than `/image 0/`.
- Read `product/specs/yusuf-demo-model-validation.md` and confirm its `Embedded image data` section already names every container, media-type, and binary-buffer rule the new fixtures pin; no spec edit is needed if every sentence matches.
