# Share the height-to-normal encoding between the zone maps and the banner weave

**Complexity: 3/10** — one production file changes by a handful of lines: `createZoneMaps` calls the existing `heightToNormal` instead of its inline copy, and the helper's output array widens so the 8-bit packing stays exact; one new byte-identity test and one structural test cover it.

## Goal

The zone-map generator in `demo/janus/soldier.js` recomputes the tangent-space normal for every sample with the same slope, length, and encode formula that `heightToNormal` already implements, and the banner weave path already calls that helper. The file therefore carries two copies of one algorithm, and a later change to one copy would silently drift the zone maps away from the weave with no test to catch it. This change makes `createZoneMaps` derive its normals from `heightToNormal`, deletes the inline copy, and pins the packed normal map to the pre-change bytes so the substitution is proven byte-identical.

## Requirements

1. `createZoneMaps` calls `heightToNormal(field, resolution)` once before its pixel loop and packs every normal pixel from the returned components; it no longer contains its own slope, length, or encode lines.
2. The packed normal map for a zone is byte-identical to the map the inline encoding produced before this change.
3. `heightToNormal` keeps its contract: a flat field gives (0.5, 0.5, 1), a ramp tilts the normal against the slope, and every decoded vector is unit length.
4. The banner weave normal map is unchanged.

## Design decisions

- `heightToNormal` returns a `Float64Array` instead of a `Float32Array`. The zone packer truncates each encoded channel to 8 bits, and storing the encoded value as float32 first rounds it, moving a few channel values one step: measured over every zone with the naive substitution, wool-green changes 2 channels, skin 4, and most zones 0. The weave path rounds the same values and is unaffected by the widening (0 of its 786,432 channel values change), so exact double storage makes both consumers byte-identical and is the smallest way to share the helper without changing output.
- The zone packing keeps its bit layout and truncation: `normalPixel` is `(255 << 24) | (Math.trunc(normals[index * 3 + 2] * 255) << 16) | (Math.trunc(normals[index * 3 + 1] * 255) << 8) | Math.trunc(normals[index * 3] * 255)`, written to both pixels of the existing 2x2 block.
- The byte-identity test carries the legacy inline formula as its oracle rather than re-deriving expected bytes from `heightToNormal`, so it fails if either the helper's math or the zone packing drifts.
- No spec change: the demo renders byte-identical textures, so no user-visible behavior changes.

## Preserved behavior

1. The banner weave normal texture keeps its bytes: `createBannerMaps` still calls `heightToNormal` on the same weave field, and the Float32-to-Float64 widening changes none of its rounded 8-bit values. Pinned by `dresses the banner in one double-sided alpha-covered silk material` in `scripts/demo-janus.test.mjs`, which requires `weaveTexture`, and by `derives unit-length tangent normals from a height field`.
2. `heightToNormal` keeps its geometry contract, pinned by `derives unit-length tangent normals from a height field` in `scripts/demo-janus.test.mjs`: flat to (0.5, 0.5, 1), ramp tilt direction, and unit-length decoded vectors. The regression this guards is a precision change that alters the encoded values, not just their storage.

## Assumptions

- `demo/janus/soldier.js:907` `function heightToNormal(field, size)` is the only other copy of the slope, length, and encode formula.
- `demo/janus/soldier.js:1103` `function createZoneMaps(THREE, descriptor, maxAnisotropy)` lives inside the viewer IIFE, so its output is observed through the material's `CanvasTexture` rather than called directly.
- `scripts/demo-janus.test.mjs:99` `function createCanvasElement` returns the fake canvas object that `THREE.CanvasTexture` stores as `image`, so recording `putImageData` on that object reaches the test through the material.

## Existing functionality

1. `demo/janus/soldier.js:907` `heightToNormal` already computes the slope, length, and encoded normal for one sample, and the weave path at `demo/janus/soldier.js:3006` already consumes it.
2. `scripts/demo-janus.test.mjs:141` `createRenderHarness` builds the whole demo in `node:vm` with fake canvases, and its fake 2d context already records `fillStyle` writes into `harness.fillStyles`, so recording image data follows the same harness pattern.
3. `scripts/demo-janus.test.mjs:1492` `describe('demo/janus material finishing')` hosts the bare-`node:vm` tests for the zone table and the pure map functions; `scripts/demo-janus.test.mjs:1643` `describe('demo/janus finished figure')` hosts the harness-backed material tests.

## Implementation steps

1. In `demo/janus/soldier.js`, change `heightToNormal`'s output allocation from `new Float32Array(size * size * 3)` to `new Float64Array(size * size * 3)`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `createZoneMaps`, add `var normals = heightToNormal(field, resolution);` after the seeded field, delete `scale`, `left`, `right`, `slopeX`, `slopeY`, `length`, and the `nx`/`ny`/`nz` lines, and build `normalPixel` from `normals[index * 3 + 2]`, `[index * 3 + 1]`, and `[index * 3]` with the existing truncation and bit shifts. The 2x2 block writes are unchanged. Run `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-janus.test.mjs`, let the fake canvas returned by `createCanvasElement` record each `putImageData` image, add the structural sharing test to the material finishing group, and add the byte-identity test to the finished figure group. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `builds the zone normal maps from the shared height-to-normal helper`, in `scripts/demo-janus.test.mjs` under `describe('demo/janus material finishing')`: slices the source from `function createZoneMaps` to `function createZoneMaterial` and expects it to contain `heightToNormal(field, resolution)` and not `slopeX`. This pins requirement 1.
- `packs the zone normal maps byte-identically from the shared encoding`, in `scripts/demo-janus.test.mjs` under `describe('demo/janus finished figure')`: takes the kaftan skirt's normal-map canvas, recomputes that zone's seeded field from `MATERIAL_ZONES`, builds the expected `Uint32` pixels with the legacy inline formula and the 2x2 packing, and expects the recorded pixels to equal it exactly. With the naive Float32 substitution this fails (wool-green differs in 2 channels); with exact storage it passes. This pins requirements 2 and 3.
- `derives unit-length tangent normals from a height field` stays green unchanged, pinning requirement 3's geometry contract.
- `dresses the banner in one double-sided alpha-covered silk material` stays green, pinning that the weave texture is still produced from `heightToNormal`.

## Out of scope

- No visual or material change: the maps are byte-identical.
- No spec change and no user or developer documentation change, because no user-visible behavior changes.
- The banner weave's use of `heightToNormal` is not refactored; only the zone-map copy is removed.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for `demo/janus/soldier.js` and the extended `scripts/demo-janus.test.mjs` passes.
- The byte-identity test is the concrete check: a difference in any packed channel of the skirt's normal map fails with the full expected and received arrays, and the structural test fails if the inline copy returns.
