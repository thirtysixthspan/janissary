# Put the kaftan's back seam and vent on the skirt surface

**Complexity: 3/10** — ~75 added lines in one production file, 4 requirements, 3 test scenarios, and 4 new helper functions (p=4.50).

## Goal

The kaftan's back centre seam and vent are decorative trim on the back of the skirt, but they are placed at fixed depths that have nothing to do with the skirt they sit on. The vent is buried inside the closed skirt and the seam runs inside it at the hem while floating several centimetres behind it at mid height, so the back detail requirement 21 of the soldier plan promises is invisible. Derive both pieces from the skirt's own surface instead, so they stay visible and attached for the whole rotation.

## Requirements

1. Every vertex of the back centre seam and of the vent lies at or behind the skirt's back surface at the same height, so no part of either piece is hidden inside the cloth.
2. Both pieces stay close to the cloth: no vertex is more than 2 cm behind the surface at its height.
3. The vent keeps its 0.035 m width and 0.13 m height, and the seam keeps its span from just above the hem to the sash.
4. The sash rings and the skirt's own shape are unchanged.

## Design decisions

- The trim is placed from the same surface function as the skirt: the skirt's spine, baked profile rows, fold ridge, and Frenet frames, evaluated at each trim vertex's own sideways offset. The loft's back column alone is not enough, because the pleat crest beside it can sit several millimetres further back.
- Each trim row is a skirt ring (plus the exact end rows), so the strip's straight segments coincide with the skirt's own faceted segments instead of cutting across them.
- The seam is a shallow tent profile (7 mm half-width, 8 mm crest) and the vent a flat strip 3 mm behind the surface, both in the existing lining material; the seam keeps its end caps.

## Preserved behavior

1. The figure still builds and the viewer still starts, sizes, and hides the loading line. Representative test: `constructs the renderer, sizes it to the viewer, and hides the loading line` in `scripts/demo-janus.test.mjs`.
2. The skirt keeps its flare, pleats, profile-derived width and depth, and baked rows. Representative test: `bakes reference profile rows for all six parts`.
3. The page still loads no network or image resource. Representative test: `loads no network or image resource`.

## Assumptions

1. The skirt's surface at ring `index` is `demo/janus/soldier.js`'s loft formula: `shaped(angle)` is a superellipse of exponent 2.1, offsets run along the Frenet `normal` and `binormal`, and the fold is `1 + 0.035 * (0.4 + 0.6 * t) * Math.sin(12 * angle + 6 * t)`.
2. The skirt is the only thing the trim can hide in; the sash above it is a separate torus band and the trim's span stays below it.

## Existing functionality

1. `loftGeometry` in `demo/janus/soldier.js` already sweeps superellipse rings along a spine with fold ridges, so the skirt and its trim share one description of the surface instead of a second hand-tuned one.
2. `createRenderHarness` in `scripts/demo-janus.test.mjs` already runs the real soldier script against the real Three.js bundle, so the test can inspect the assembled figure without new browser infrastructure.

## Implementation steps

1. In `buildFigure` in `demo/janus/soldier.js`, hoist the skirt's spine, segment count, exponent, height map, and fold ridge into named locals, and pass the explicit segment count to the skirt loft so rings and trim share one sampling.
2. Add `ringSurface(index, x)` and `skirtSurface(t, x)`, which evaluate the skirt's surface at a height parameter and sideways offset from those locals and the spine's Frenet frames, interpolating between rings for arbitrary `t`.
3. Replace the fixed-depth seam loft and vent box with `backTrim(from, to, profile, capped)` and `trimMesh(zone, trim)`: each row places every profile point at its own surface point, dropped straight back by the profile's amount. Build the seam from 0.01 to 0.97 with `[[-0.007, 0.002], [0, 0.008], [0.007, 0.002]]` and the vent from 0.65 to 0.99 with `[[-0.0175, 0.003], [0.0175, 0.003]]`, naming them `kaftanBackSeam`, `kaftanVent`, and `kaftanSkirt`.
4. Extend `createRenderHarness` in `scripts/demo-janus.test.mjs` to record the rendered scene and expose it with the local `THREE`.
5. Add the kaftan back detail test that raycasts from behind every seam and vent vertex against the skirt and asserts the first skirt hit is never in front of the vertex, and that the vent keeps its 0.035 by 0.13 size.
6. Run `$janissary/scripts/run.mjs check-diff` after each step.

## UI design

1. The skirt's back shows a continuous raised centre seam from the sash to just above the hem and a darker vent slit at the hem, both following the flare and the pleats instead of disappearing into them.

## Tests

`scripts/demo-janus.test.mjs`, in `demo/janus kaftan back detail`:

- `lays the back seam and vent outside the skirt surface`: for each seam and vent vertex, a ray from 1 m behind it toward +z must either miss the skirt or hit it at a z no less than the vertex's; at least one ray must hit, so the assertion cannot pass vacuously. The same test pins the vent's width and height.

## Out of scope

- The other recorded pull-request entries: the shared test context, the source-marker assertions, and the scene-construction failure path.
- Any change to the skirt's own profile, pleats, or sash.

## Verification

`$janissary/scripts/run.mjs check-diff` passes, and `npx vitest run --project server scripts/demo-janus.test.mjs` runs the new test with the rest of the file. Manual check: open `demo/janus/index.html` in a browser with WebGL and turn the figure to its back; the seam runs visibly down the skirt and the vent shows at the hem instead of vanishing into the cloth. A render without the fix shows neither detail, which is the failure this test guards against.
