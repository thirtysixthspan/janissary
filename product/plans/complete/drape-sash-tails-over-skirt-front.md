# Drape the sash tails over the front of the kaftan skirt

**Complexity: 3/10** — ~30 production lines in one file, 6 requirements, 2 test scenarios, 1 new helper (p=4.412)

## Goal

The two crimson sash tails hang at one fixed depth - the knot's z of 0.15 m - whatever the skirt in front of them does. The skirt's front grows from about 0.115 m at the waist to about 0.27 m over its flare and back to about 0.24 m at the hem, so from roughly the hip down both tails sit inside the closed skirt and vanish, and the knee-length tails the demo promises read as broken cloth. Seat every tail point on the skirt's actual front surface, keep the first point at the lower knot so the tail emerges from it, and pin the result with a per-vertex containment test.

## Requirements

1. Every vertex of `sashTail-Left` and `sashTail-Right` lies at or in front of the skirt's front surface at the vertex's own x and y; a tail sunk inside the closed skirt fails.
2. The tail spine follows the skirt's front surface from the sash to below the hem with a small outward clearance (about 12 mm), so the cloth lies over the skirt instead of intersecting it.
3. The first tail point stays at the lower knot's depth so the tail emerges from the knot; every later point takes its depth from the measured surface, never from a constant clamp.
4. The tail keeps its x drift (about 0.028 m at the knot to 0.04 m at the tip) and its vertical run from the knot to about the knee (y 0.27).
5. The tail ribbon is wide across the body (about 36 mm at the knot, tapering 25% toward the tip) and thin against the cloth (about 1.8 mm), so it drapes flat and one cross-section spans almost no height.
6. The skirt, its folds, the sash wraps, and the two knots keep their current shape.

## Design decisions

- Follow the skirt surface by height instead of the proposed angle sample. `skirtPointAt(t, 3*Math.PI/2 ± offset)` evaluates the right angle at the wrong height: the front surface sits up to about 7 cm below the spine where the skirt flares, so the proposal still leaves the tails up to 74 mm inside the skirt (measured by patching the proposed expression into the script and raycasting every tail vertex). Reuse the ring surface the back seam already samples, on the front side and at the tail's own x, and invert y to the ring so each point sits at the skirt height it hangs over.
- Generalize `ringSurface`/`skirtSurface` with a side argument (front -1, back +1, default +1) instead of duplicating the superellipse, fold, and Frenet math a second time.
- Swap the tail's cross-section radii. Today the ribbon is 1.8 mm across and 36 mm front-to-back: it shows an edge from the front, and one ring spans about 3 cm in height exactly where the surface changes fastest. The wide dimension belongs across the body so the ribbon lies flat on the cloth.
- Densify the tail spine to 25 points. The skirt profile has a sharp flare and a 7-point spline cuts through it between samples (measured min gap -31 mm even with exact surface sampling); 25 samples keep every vertex in front (measured min gap +4.7 mm).
- Use 12 mm clearance: it covers the fold crests beside the sampled x and the spline's chord error, while staying close enough to read as cloth on the skirt.

## Preserved behavior

1. The skirt keeps its flare, pleats, profile-derived width and depth, and baked rows. Representative test: "bakes reference profile rows for all six parts" in `scripts/demo-janus.test.mjs`.
2. The back seam and vent keep lying outside the skirt's back surface. Representative test: "lays the back seam and vent outside the skirt surface".
3. The figure still builds and the viewer still starts, sizes, and hides the loading line. Representative test: "constructs the renderer, sizes it to the viewer, and hides the loading line".
4. The sash keeps its wrapped bands and two stacked knots at the front. Representative test: "hangs every part from its pivot" pins the sash ancestry under `pelvisGroup`.

## Assumptions

1. `demo/janus/soldier.js:2144` - the surface sampler shares the skirt's spine, segments, exponent, profile, and fold: `var skirtPointAt = loftSurface({`
2. `demo/janus/soldier.js:2160` - `ringSurface(index, x)` computes the back of the ring with a positive shapeZ, so the front is the same point with shapeZ and the fold angle negated.
3. `demo/janus/soldier.js:1699` - the tails are currently clamped: `Math.max(0.15, front.z + (front.z / radial) * 0.014),`
4. `demo/janus/soldier.js:1707` - the ribbon is thin across and wide front-to-back: `halfWidth: function () { return 0.0009; },` and `halfDepth: function (t) { return 0.018 * (1 - 0.25 * t); },`
5. `demo/janus/soldier.js:1667` - the lower knot's depth is 0.155: `var knotZ = 0.15 + knot * 0.005;`
6. `demo/janus/soldier.js:19-20` - the skirt runs from `sashBottom` to `skirtHem`, so a tail ending at y 0.27 hangs past the hem into the cap region.

## Existing functionality

1. `loftSurface` (`demo/janus/soldier.js:499`) already samples the skirt at a parametric height and section angle for the hem trim and parting cords; the front-side ring sampler extends the same math.
2. `ringSurface`/`skirtSurface` (`demo/janus/soldier.js:2160`, `2177`) already evaluate the skirt's exact superellipse, fold ridge, and Frenet frame at a sideways offset for the back seam and vent; a side argument reuses them instead of a second surface description.
3. `createRenderHarness` (`scripts/demo-janus.test.mjs:116`) runs the real soldier script against the real Three.js bundle and exposes the scene; the new test reuses it and the raycaster pattern from "lays the back seam and vent outside the skirt surface".

## Implementation steps

1. In `demo/janus/soldier.js`, give `ringSurface` a `side` argument defaulting to 1, multiplying `shapeZ` and the fold angle's sine by it, and thread it through `skirtSurface` so `backTrim` keeps sampling the back. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add `skirtFrontAt(y, x)` beside `skirtSurface`: walk the rings from the waist on the front side at x, and interpolate z between the two rings whose surface y bracket y; return the last ring's z below the hem. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `buildSash`, capture the lower knot's z, then rebuild the tail points over 25 steps keeping the x drift and y run: the first point at the lower knot's z, every later point at `skirtFrontAt(y, x) + 0.012`. Build with `$janissary/scripts/run.mjs check-diff`.
4. Swap the tail loft's `halfWidth` and `halfDepth` so the 0.018 taper runs across the body and 0.0009 against it. Build with `$janissary/scripts/run.mjs check-diff`.
5. Pass `skirtFrontAt` into `buildSash` from `buildFigure` and drop the now-unused `skirtPointAt`, `skirtTop`, and `skirtBottom` options. Build with `$janissary/scripts/run.mjs check-diff`.
6. In `scripts/demo-janus.test.mjs`, add a `demo/janus sash drape` block whose per-vertex containment test raycasts `kaftanSkirt` from z + 1 toward -z for every vertex of both tails, asserts at least one ray hits, and asserts no vertex z is behind the first hit. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Front view: two crimson ribbons lie over the green skirt from under the stacked knots, widening slightly toward the tip; they stay visible for their whole length and end just below the hem at about the knee.
2. The ribbon shows its flat face (about 36 mm) from the front instead of a 1.8 mm edge, and follows the skirt's flare instead of floating at the waist and disappearing below it.

## Tests

- `scripts/demo-janus.test.mjs`, new "keeps every sash tail vertex in front of the skirt surface" in `demo/janus sash drape`: for every position vertex of `sashTail-Left` and `sashTail-Right`, raycast `kaftanSkirt` from z + 1 toward -z and assert the vertex z is at or in front of the first hit, with at least one hit so the assertion cannot pass vacuously. It covers requirements 1-5: it fails against the old fixed depth (measured -132 mm) and against surface sampling with the old 7-point spine (measured -31 mm).
- Existing "lays the back seam and vent outside the skirt surface" pins preserved behavior 2.
- Existing "bakes reference profile rows for all six parts" pins preserved behavior 1.
- Existing "constructs the renderer, sizes it to the viewer, and hides the loading line" pins preserved behavior 3.
- Existing "hangs every part from its pivot" pins preserved behavior 4.

## Out of scope

- Redesigning the knots, the sash wraps, or the tail material.
- Changing the skirt's profile or folds, or the back seam and vent.
- The other recorded pull-request entries: the boot finish details and the plume rear-vane assertion.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff` passes. Manual check: serve `demo/janus/` over local HTTP, open it in the attached browser, and turn the figure to the front; both crimson tails must run visibly down the front of the green skirt from the knots to below the hem, lying against its flare instead of vanishing into it. A tail that disappears at any height fails - the old render shows both tails disappearing below the waist.
