# Tighten the banner-sweep frame box and size the studio shadow camera from the figure

**Complexity: 4/10** — ~35 added lines in one file, 5 requirements, 4 test scenarios and 3 new top-level units (p=4.54).

## Goal

The camera fit currently folds the banner's full-sweep bounding sphere (radius about 0.78 m about the hoist midpoint) into the shared frame box on all three axes. That box is also handed to the studio, so the key light's shadow camera is sized from the same inflated corners. The soldier therefore renders well below the documented 80% fill and every cast shadow loses texel density. This plan replaces the sphere with the banner's real sweep: the rest footprint already in the measured box plus the ripple and clearance margin horizontally, the cloth's real vertical extent, and a separate figure-measured box for the studio.

## Requirements

1. The frame box the camera fits contains every transformed banner-cloth vertex at every turntable angle and every point of the 20-second breeze, keeping the existing 5 cm staff-tilt margin.
2. The frame box's vertical extent is the figure's measured vertical extent plus that margin: the banner sphere's `hoistHeight / 2 + widestRowWidth + 0.1` reach contributes nothing vertically.
3. The frame box stays square about the vertical axis for rotation invariance, with its horizontal radius taken from the measured rest footprint plus the banner's ripple reach (6 cm) and the clearance margin (`BANNER_CLEARANCE`, 3 cm).
4. The projected fill of the soldier's measured bounds stays at or above 60% of the viewport height in landscape and in portrait; the sphere-fitted camera currently gives about 58%.
5. The studio key light's target and the key shadow camera's extents are sized from the figure-measured box, not the widened frame box: the shadow camera's orthographic radius is `1.1 ×` the figure-box radius and strictly smaller than `1.1 ×` the frame-box radius.
6. The key shadow camera still covers the breezed cloth: its radius is at least the cloth's farthest swept distance from the studio centre.

## Design decisions

- Keep one measured pass: `computeFrameBoxes` returns `{ frame, figure }` from a single `Box3.setFromObject`, so the camera and the studio read consistent measurements. (Assumption 1)
- Keep the horizontal square widening. It is what makes the fit rotation-invariant; only its radius source changes, from the sphere-expanded corners to the rest corners plus the sweep margin. (Assumption 2)
- Drop the sphere's vertical contribution instead of replacing it with another estimate. The swept cloth spans only the cloth's real extent, which the figure's own box already contains, so the frame's vertical extent is the figure's. (Assumptions 3, 4)
- Leave the banner geometry's fixed bounding sphere untouched. It still prevents frustum culling of the deforming mesh; only the framing stops reading it. (Assumption 5)
- Pass the figure box to `buildStudio` and rename its parameter so the shadow sizing cannot silently pick up the sweep margin again. (Assumption 6)

## Preserved behavior

1. The banner keeps its fixed bounding sphere at the hoist midpoint with the full-sweep radius, so frustum culling never drops it while it deforms. Pinned by `hangs one grid from the staff with the design mapped across it` in `scripts/demo-janus.test.mjs`.
2. The breezed cloth stays inside that bounding sphere, outward of the staff, off the floor, and clear of the body. Pinned by `keeps the cloth outward, off the floor, clear of the body, and inside its sphere`.
3. The camera keeps the fixed 38-degree field of view, the 20-degree azimuth, the 80% fit of the frame box, and the 0.1–50 near/far range. Pinned by `builds the figure and studio through the render harness` and `constructs the renderer, sizes it to the viewer, and hides the loading line`.
4. The turntable still turns only the figure, and the frame is computed once at startup; a resize only refits the fixed box. Pinned by `turns the figure and rewrites the banner in the render loop`.

## Assumptions

1. `demo/janus/soldier.js:4177` `function computeFrameBox(THREE, figureRoot)` is a pure helper over `THREE` and the figure root; moving it to top level exposes it to `soldierGlobals()` without touching viewer state.
2. `demo/janus/soldier.js:4188` `var radius = 0;` through `:4195` is the horizontal square widening to keep.
3. `scripts/demo-janus.test.mjs:1597` `keeps the cloth outward, off the floor, clear of the body, and inside its sphere` pins `low = Math.max(low, 0.03 - y)`, so the clearance pass clamps every cloth vertex to `BANNER_FLOOR` (`demo/janus/soldier.js:316`) and the hoist column is pinned at `BANNER_GRID.hoistTop`.
4. `scripts/demo-janus.test.mjs:1567` `keeps ripples under 6 cm with 4 cm crests at the fly` pins `expect(largest).toBeLessThanOrEqual(0.06)` for the ripple reach, and `demo/janus/soldier.js:315` `var BANNER_CLEARANCE = 0.03;` is the clearance margin.
5. `demo/janus/soldier.js:3205` `geometry.boundingSphere = new THREE.Sphere(` is the fixed sphere the banner keeps.
6. `demo/janus/soldier.js:4314` `var radius = 0;` through `:4325` sizes the shadow camera at `radius * 1.1` from the box passed to `buildStudio`.

## Existing functionality

1. `demo/janus/soldier.js:4177` `computeFrameBox` already does one measured pass, the horizontal square widening, and the 5 cm staff-tilt margin; the new helper extends it rather than adding a second traversal.
2. `demo/janus/soldier.js:4442` `var frameBox = computeFrameBox(THREE, figure.root);` is the single startup call site, so the frame and figure boxes can be threaded from there.
3. `scripts/demo-janus.test.mjs:145` `createRenderHarness` captures the real scene, camera and lights (only the renderer and camera constructor are faked), so a test can read the key light's shadow camera and project the figure box through the fitted camera.
4. `scripts/demo-janus.test.mjs:852` `soldierGlobals()` evaluates `soldier.js` in a bare context, so a top-level `computeFrameBoxes` is callable with the harness's `THREE` and figure root.

## Implementation steps

1. In `demo/janus/soldier.js`, move the framing helper out of the viewer IIFE to top level as `computeFrameBoxes(THREE, figureRoot)`, beside two new constants: `FRAME_MARGIN = 0.05` (the existing staff-tilt margin) and `BANNER_SWEEP_MARGIN = 0.06 + BANNER_CLEARANCE`. It measures the figure once, expands by `FRAME_MARGIN` into `figureBox`, clones that into `frameBox`, squares `frameBox` horizontally around the body axis using the measured corners plus `BANNER_SWEEP_MARGIN`, and returns `{ frame: frameBox, figure: figureBox }`. No sphere is read and `frameBox`'s `y` stays the figure's.
2. In `startViewer`, replace the single `frameBox` local with `var frameBoxes = computeFrameBoxes(THREE, figure.root);`, pass `frameBoxes.figure` to `buildStudio` and `frameBoxes.frame` to `frameCamera` in `resize`.
3. Rename `buildStudio`'s `frameBox` parameter to `figureBox` and update its `centreY` and corner loops so the key light target and shadow camera read the figure box.
4. Extend `scripts/demo-janus.test.mjs` with a `demo/janus framing and studio` group covering the Tests below; run `npm --silent run check:diff -- --quiet`.
5. Update `product/specs/janus-demo.md`'s camera paragraph (and the studio sentence if needed) to describe the tightened frame and the figure-sized shadow extents as visible behavior.

## Tests

In `scripts/demo-janus.test.mjs`, a new `describe('demo/janus framing and studio')`:

1. **Sweep containment** (Requirements 1–3): build the harness, read `computeFrameBoxes(THREE, figureRoot).frame`, then for several turntable turns (0, 45°, 90°, 180°, 270°) sample `bannerShape` every 0.25 s over the 20-second loop, transform each vertex by `bannerCloth.matrixWorld`, and assert `frameBox.distanceToPoint(point)` is 0 for every sample. Also assert the frame's `y` equals the figure box's `y`.
2. **Studio sizing** (Requirements 5–6): find the casting `DirectionalLight`, derive the figure-box radius from `Box3.setFromObject(figureRoot)` expanded by `FRAME_MARGIN`, and assert the shadow camera's four extents and the target height match it; assert they are strictly below the same values computed from the frame box; and assert the shadow radius covers the swept cloth's farthest distance.
3. **Fill, landscape** (Requirement 4): project the eight corners of the measured figure box through the fitted camera and assert the vertical NDC extent is between 0.6 and 0.8 and the horizontal one at most 0.8.
4. **Fill, portrait** (Requirement 4): shrink the harness viewer to 400 × 800, fire the observer, and repeat the assertions.

## Out of scope

- Replacing the box-corner fit with an exact vertex fit; the camera formula and its 80% fill constant stay.
- Changing the shadow map's 2048-pixel resolution or bias values.
- Changing the banner's geometry, its fixed bounding sphere, or the breeze itself.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --silent run check:diff -- --quiet`. Manual check: serve `demo/janus/` over local HTTP, open it in the attached browser, and confirm the soldier now fills visibly more of the viewport with uncropped banner at every turn and that the key-light shadow stays sharp; the pre-fix page shows the soldier noticeably smaller with a softer shadow.
