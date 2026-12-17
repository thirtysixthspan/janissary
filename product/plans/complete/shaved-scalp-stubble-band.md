# Split the shaved scalp into a stubble mesh so every material zone is assigned

**Complexity: 4/10** — ~120 added lines in one production file plus a test file, 4 requirements, 4 test scenarios, and 4 new units (p=4.68).

## Goal

`MATERIAL_ZONES.stubble` is generated at startup like every other zone (three 512-pixel canvas maps through `createZoneMaps`) and the zone-table test lists it, but no mesh in `demo/janus/soldier.js` uses the stubble material: the shaved temples and nape that `product/specs/janus-demo.md` describes are plain skin, so the zone's startup work and its test coverage are dead. The finishing subplan already planned to split the shaved-scalp band out of the head loft so it takes the stubble zone, and that split was never built. Deliver it: cut the band out of the head loft along its boundary, duplicate the shared boundary vertices in place so no position changes, name the band mesh, and assign the stubble material. Then make the test prove that no zone can stay dead by checking the built figure instead of a hand-written zone list.

## Requirements

1. The built figure carries a mesh named `shavedScalp` whose material is the `stubble` zone material (vertex colours enabled like the other zone materials). (Feature text: "the shaved temples and nape that product/specs/janus-demo.md describes carry no stubble".)
2. The band is cut out of the head loft along its boundary with the shared boundary vertices duplicated in place: every `shavedScalp` vertex position also exists unchanged in the `head` mesh, positions, normals, and UVs are copied from the original loft, and the two meshes have disjoint triangles covering the original surface exactly once, so the silhouette does not change. (Plan text: "split the shaved-scalp band (temples and nape) into its own mesh along its boundary (vertices duplicated in place, no position change)".)
3. The band covers the sides and back of the skull above the ears and leaves the face, cheeks, and jaw bare, using the head loft's figure-space section angle (0 is +x, pi/2 the face, -pi/2 the nape) the same way the head's facial planes do.
4. A test on the built figure asserts that every `MATERIAL_ZONES` key is either the name of a material used by a figure mesh or a zone declared as sharing another zone's maps, and the existing deliberate sharing (the lining uses the wool-green maps) is declared once in `SHARED_ZONE_MAPS` that both `createMaterialSet` and the test read, so no zone can stay dead. (Proposal: "every MATERIAL_ZONES key is either assigned to a mesh or listed as deliberately shared (lining shares wool-green)".)

## Design decisions

- **Split the built loft, not the loft builder.** `splitLoftBand` partitions the side quads of an already-built indexed loft by a predicate on the quad centre's `(t, worldAngle)` and rebuilds each part with a compacted vertex list, so both parts copy the original positions, smooth normals, UVs, and fold depths verbatim. The generic `loftGeometry` keeps its current contract and every other loft is untouched.
- **Classify whole quads.** The predicate runs once per quad, not per triangle or vertex, so the band boundary is a clean quad edge: no triangle is torn between the parts and every quad is emitted exactly once.
- **Angle in figure space, height in loft parameter.** The band predicate reuses the `worldAngle` derivation `loftGeometry` already uses for the head's facial planes (`atan2` of the frame direction's x/z), so the boundary follows the face/side/nape split rather than the Frenet frame's arbitrary roll. The hairline height varies with the angle: lowest at the nape and higher at the temples.
- **Caps stay with the head.** Both end caps are appended after the side rings in the loft layout, so they are always part of the rest geometry; the band is a side-only strip.
- **Name the band into the head contact zone.** `partMeshPattern('head')` currently matches `/^(head|skull)$/`. The band is the scalp the börk brim shades, so the pattern also matches `shavedScalp`; otherwise the split would silently drop the head-to-brim contact darkening from exactly the surface under the brim.
- **Declare the shared maps once.** `SHARED_ZONE_MAPS = { lining: 'wool-green' }` replaces the two hardcoded lining lines in `createMaterialSet`, and the assignment test reads the same table, so the exception list cannot drift from the code it excuses.

## Preserved behavior

1. The head still receives contact darkening under the börk brim. Representative test: `bakes every contact pair with the staff only as a neighbour`.
2. Every figure mesh still casts and receives shadows, the new band included. Representative test: `casts and receives shadows on every figure mesh, banner included`.
3. Every vertex-coloured mesh still gets the occlusion colour attribute, the stubble band included. Representative test: `binds the occlusion attribute to every vertex-coloured mesh and leaves the banner out`.
4. The zone table keeps its descriptor contract (power-of-two map size, tile size, anchor hex, roughness). Representative test: `describes every zone with a power-of-two map, a tile size, an anchor, and a roughness`.
5. The figure still builds through the render harness with all its named pivots. Representative test: `builds the figure and studio through the render harness`.

## Assumptions

1. `demo/janus/soldier.js:357` - `for (let ring = 0; ring <= spineSegments; ring += 1)` emits side vertices ring-major as `ring * radialSegments + step`, with `cap(0, -1)` and `cap(1, 1)` appending their vertices and indices after every side ring (line 460), so the side quads are the first `spineSegments * radialSegments * 6` indices.
2. `demo/janus/soldier.js:371` - `let worldAngle = Math.atan2(normal.z * Math.cos(angle) + binormal.z * Math.sin(angle), normal.x * Math.cos(angle) + binormal.x * Math.sin(angle));` is the figure-space angle the head's `facePlanes` fold keys off, so the band predicate derives it the same way from `spine.computeFrenetFrames(spineSegments, false)`.
3. `demo/janus/soldier.js:1497` - `function buildHead(THREE, materials, headPivot, createFringedCard)` builds the head as one `loftMesh(THREE, materials, 'skin', {...})` named `head` with `radialSegments: 48` and `spineSegments: 48`, the only loft that needs splitting.
4. `demo/janus/soldier.js:1226` - the loop `if (zone === 'lining') continue;` followed by `zoneMaps.lining = zoneMaps['wool-green'];` is the only place a zone shares another zone's maps.
5. `scripts/demo-janus.test.mjs:141` - `function createRenderHarness(options = {})` runs the real soldier script against the real Three.js bundle and returns `scene`, `THREE`, and `context`, so the built-figure check and a `splitLoftBand` unit test need no new browser infrastructure.

## Existing functionality

1. `demo/janus/soldier.js:332` - `function loftGeometry(options)` already produces the indexed position/normal/UV/foldDepth geometry both parts are cut from, so the split reuses its output instead of re-lofting the head.
2. `demo/janus/soldier.js:964` - `function meshesForPart(root, part)` matches meshes by name through `partMeshPattern`, so the band joins the head contact zone by extending one regex.
3. `scripts/demo-janus.test.mjs:1501` - the zone-table test already walks material zones, so replacing its hardcoded list with the table's own keys keeps the descriptor checks and drops the list that let `stubble` pass unassigned.

## Implementation steps

1. In `demo/janus/soldier.js`, add the pure `subsetGeometry(THREE, geometry, indices)` and `splitLoftBand(THREE, geometry, options, inBand)` helpers beside `loftGeometry`, and add `SHARED_ZONE_MAPS = { lining: 'wool-green' }` beside `MATERIAL_ZONES`; replace the hardcoded lining skip in `createMaterialSet` with the table. Run `npm --silent run check:diff -- --quiet`.
2. In `buildHead`, hoist the head spine, build the head loft geometry, split it with the shaved-scalp predicate, and add the `shavedScalp` mesh with `materials.stubble` beside the `head` mesh with `materials.skin`; extend `partMeshPattern('head')` to match the band. Run `npm --silent run check:diff -- --quiet`.
3. In `scripts/demo-janus.test.mjs`, replace the hardcoded zone list in the descriptor test with `Object.keys(MATERIAL_ZONES)`, add the finished-figure test that every zone is assigned or shared, add the band test that its positions are unchanged head positions inside the head's box and that it carries the stubble material, and add a `splitLoftBand` unit test that the two parts partition the original indices and cover every original position. Run `npm --silent run check:diff -- --quiet`.
4. In `product/specs/janus-demo.md`, note that the shaved temples and nape show fine stubble rather than bare skin.
5. Remove the resolved entry from `product/backlog/pull-request.md`, promote this plan to `product/plans/complete/`, and run `npm --silent run check:diff -- --quiet` once more before publishing.

## UI design

1. **Appearance.** The temples and nape keep the same silhouette and shading but take the fine stubble pattern instead of smooth skin; the material is anchored to the same skin colour, so the change reads as a shaved scalp, not a dark cap.
2. **Accessibility.** No new visible text, control, or focusable element; the canvas name and document title are unchanged.

## Tests

`scripts/demo-janus.test.mjs`:

- `assigns every material zone to a mesh or shares it deliberately` (finished figure): collect the material names on `figureRoot`, then for every `MATERIAL_ZONES` key require `SHARED_ZONE_MAPS[zone] || zone` to be among them (requirement 4). Regression: `stubble` has no mesh before the fix, so the test fails on the current branch.
- `splits the shaved scalp into a stubble mesh over the unchanged head surface` (finished figure): `shavedScalp` exists, is not the head geometry, uses the `stubble` material with vertex colours, has a non-empty position attribute, every one of its positions exists exactly in `head`, its bounding box is contained in the head's, and it stays out of the face (its front-most point is behind the head's). (Requirements 1-3.)
- `splits a loft without dropping or moving a triangle` (harness, pure): `splitLoftBand` on a small straight loft partitions the index count exactly, both parts are non-empty, every position in either part exists in the original, the union of their positions equals the original's, and at least one position appears in both parts (the duplicated boundary). (Requirement 2.)
- The existing zone-table test keeps its descriptor checks for every key of the table (requirement 4).

## Out of scope

- The other recorded pull-request entries: the duplicate cuff mesh names and the inline height-to-normal copy.
- Re-tuning the stubble descriptor's map size, seed, or palette; the fix only assigns it.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`npm --silent run check:diff -- --quiet` passes. The assignment test fails if a zone loses its mesh (remove the band and `stubble` is dead again), and the band test fails if the split changes a position or leaves the face covered. Manual check: open `demo/janus/index.html` in a browser with WebGL and turn the figure; the temples and nape show fine stubble with no seam line against the surrounding skin and the face stays smooth.
