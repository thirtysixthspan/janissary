# Keep fold occlusion consistent across the split head

**Complexity: 3/10** — ~20 added lines in one production file, 3 requirements, 3 test scenarios (p=4.02).

## Goal

`buildHead` splits one head loft into the skin `head` mesh and the stubble `shavedScalp` mesh, but `bakeFigureOcclusion` normalizes each geometry's fold valleys against that geometry's own maximum fold depth. The duplicated boundary vertices therefore bake to two different colours, and the stubble band's shallow valleys, normalized against its own small maximum instead of the whole head's deep eye-socket valleys, darken toward the 35% cap instead of the few percent they had before the split. Compute the maximum once from the unsplit loft, carry it on both split parts, and let the bake use it when present so the two copies of a boundary vertex shade identically while every other mesh keeps its local maximum.

## Requirements

1. The two geometries `splitLoftBand` returns from one loft share a single maximum fold depth, computed from the unsplit loft's `foldDepth` attribute before subsetting.
2. The occlusion bake uses that shared maximum for a geometry that carries it, and still computes the maximum from the geometry's own fold depths for every geometry that does not.
3. A finished-figure test finds a boundary position present in both `head` and `shavedScalp` and asserts the baked colour channel is equal for both copies.

## Design decisions

- **Store the maximum on the geometry.** `subsetGeometry` returns fresh `BufferGeometry` objects, so the source geometry's metadata is not carried over; `splitLoftBand` sets the value on both returned geometries' `userData.foldMaxDepth` after subsetting (see Assumptions 2 and 4).
- **Compute it in `splitLoftBand`, not in the bake.** The bake only ever sees the split parts, so it cannot reconstruct the unsplit maximum; the split is the last place both parts' source is in hand.
- **Fall back to the local maximum.** The bake keeps its current per-geometry loop when `userData.foldMaxDepth` is absent, so no other mesh's shading changes.
- **Leave the copied attribute values alone.** `foldDepth` is still copied verbatim into both parts; only the normalization denominator is shared, so the surface, materials, and triangle partition are untouched.

## Preserved behavior

1. The shaved scalp still covers the same sides-and-back band over the unchanged head surface. Representative test: `splits the shaved scalp into a stubble mesh over the unchanged head surface`.
2. The split still partitions the loft's triangles with duplicated boundary vertices. Representative test: `splits a loft without dropping or moving a triangle`.
3. Every vertex-coloured mesh still gets the occlusion colour attribute. Representative test: `binds the occlusion attribute to every vertex-coloured mesh and leaves the banner out`.
4. Fold and contact occlusion still cap at 35%. Representative test: `caps fold and contact occlusion at 35%`.
5. The head still receives contact darkening under the börk brim. Representative test: `bakes every contact pair with the staff only as a neighbour`.

## Assumptions

1. `demo/janus/soldier.js:466` - `if (fold) geometry.setAttribute('foldDepth', new THREE.Float32BufferAttribute(foldDepths, 1));` is the only writer of the attribute, so a loft built without a fold callback has no fold depths at all.
2. `demo/janus/soldier.js:483` - `for (var name of Object.keys(geometry.attributes))` copies attributes only; `userData` is not an attribute, so `subsetGeometry` drops any metadata the source carries.
3. `demo/janus/soldier.js:3342` - `var maxDepth = 0;` followed by the per-vertex loop is the per-geometry normalization the shared value replaces.
4. `demo/janus/soldier.js:1631` - `var headParts = splitLoftBand(THREE, loftGeometry({` is the only call site that splits a folded loft, so only the head parts change.
5. `scripts/demo-janus.test.mjs:145` - `function createRenderHarness(options = {})` builds the real figure with the real Three.js bundle, so a finished-figure test can read both split meshes' baked colour attributes.
6. `scripts/demo-janus.test.mjs:1851` - the existing scalp test's `const positions = (mesh) => {` helper maps a mesh's vertices by their exact position string, which is the same keying the new boundary comparison needs.

## Existing functionality

1. `demo/janus/soldier.js:936` - `function foldOcclusion(depth, maxDepth)` already takes the normalization maximum as a parameter, so sharing one value needs no change to the curve.
2. `demo/janus/soldier.js:504` - `function splitLoftBand(THREE, geometry, options, inBand)` already holds the unsplit loft while building both parts, so it can compute the maximum before returning.
3. `demo/janus/soldier.js:3320` - `function bakeFigureOcclusion(THREE, root)` already keys its darkening map by geometry, so it can read one metadata value per geometry in the same loop.

## Implementation steps

1. In `demo/janus/soldier.js`, extend `splitLoftBand` after the two `subsetGeometry` calls: read the source loft's `foldDepth` attribute, compute its maximum once when the attribute exists, and assign it to both parts' `userData.foldMaxDepth`. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `bakeFigureOcclusion`, replace the unconditional per-geometry maximum loop with the stored `foldGeometry.userData.foldMaxDepth` when it is a number, keeping the loop as the fallback for every other geometry. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-janus.test.mjs`, add the finished-figure test beside the existing scalp test: map both meshes' vertices by position string, require shared keys, and assert the colour channels are equal for every shared position. Extend the `splitLoftBand` unit test to assert both parts carry the unsplit loft's maximum and that a loft without fold depths carries none. Build with `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/janus-demo.md`, note that fold shading is continuous across the stubble scalp boundary.
5. Remove the resolved entry from `product/backlog/pull-request.md`, restoring its comment-and-heading skeleton, promote this plan to `product/plans/complete/`, and run `$janissary/scripts/run.mjs check-diff` once more before publishing.

## UI design

1. **Appearance.** The temples and nape keep their stubble material and silhouette, but their shading now matches the surrounding skin at the hairline: the shallow stubble valleys darken by a few percent as they did before the head was split, with no dark patch and no shading step.
2. **Accessibility.** No new visible text, control, or focusable element; the canvas name and document title are unchanged.

## Tests

`scripts/demo-janus.test.mjs`:

- `normalizes fold occlusion against the unsplit head across the scalp boundary` (finished figure): by exact position, find vertices present in both `head` and `shavedScalp`, require at least one, and assert the three colour channels are equal for every shared position (requirement 3). Regression: before the fix the two geometries normalize against different maxima, so a shared valley vertex bakes darker on the scalp side.
- `splits a loft without dropping or moving a triangle` (harness, pure): keep the existing partition assertions and add that a folded loft's two parts carry the same `userData.foldMaxDepth` equal to the source's maximum, while a loft without fold depths carries none (requirements 1 and 2).
- The existing `splits the shaved scalp into a stubble mesh over the unchanged head surface`, `caps fold and contact occlusion at 35%`, and `binds the occlusion attribute to every vertex-coloured mesh and leaves the banner out` tests keep passing unchanged.

## Out of scope

- Re-tuning the fold curve, the occlusion limit, or any material's shading parameters.
- Changing `loftGeometry`'s fold-depth values or the split's triangle partition.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`npm --silent run check:diff -- --quiet` passes. The new boundary test fails if `splitLoftBand` stops sharing the maximum (remove the `userData` assignment and the scalp-side boundary colours diverge again), and the unit test fails if the metadata stops matching the source loft. Manual check: open `demo/janus/index.html` in a browser with WebGL and turn the figure; the stubble hairline shows no dark fold patch and no shading step against the skin.
