# Seat the boot finish details on the boot shaft and sole surfaces

**Complexity: 4/10** — ~45 added lines in one production file, 6 requirements, 6 test scenarios (p=4.82)

## Goal

The boot finish over the foundation shafts, feet, and soles is built from the reference profile but placed at fixed offsets: the sole plate and hobnails sit entirely inside the 22 mm sole box, the ankle crease tubes sit inside the shaft, and the upper side studs float clear of the tapered leather. Seat each detail on the surface it decorates, deriving shaft offsets from the same clamped profile rows the shaft loft uses, so the hobnails, sole plate, ankle creases, and side studs actually show and the Janus demo spec's promise of side studs, ankle creases, and hobnailed soles is true.

## Requirements

1. The boot shaft loft and every shaft-mounted detail (side studs, ankle creases) take their half-width and half-depth from one shared helper that applies the same clamped `REFERENCE_PROFILES` rows and superellipse exponent as the shaft.
2. Each side stud bridges the leather at its height: its inner end is inside the shaft surface and its outer end is outside it, with the stud's wider end facing away from the leg.
3. Each ankle crease point lies on the shaft surface at its height, so the tube reads as a raised crease instead of disappearing inside the leather.
4. The sole plate is seated on top of the foundation sole box, and every hobnail hangs from the plate's underside with its head below the foundation box's bottom.
5. The foundation sole box and the shaft carry names so tests can address them.
6. Every existing boot finish part keeps its name and parent: toe caps, heels, sole plate, hobnails, studs, creases, heel counters, and back seams on both boots.

## Design decisions

- One `bootShaftSurface(height)` helper owns the clamped profile expression currently duplicated for half-width and half-depth inside the shaft loft, so details cannot drift from the loft.
- `bootShaftPoint(height, directionX, directionZ)` returns the superellipse cross-section point along a direction, reusing `bootShaftSurface`, for creases and studs.
- The shaft loft keeps its spine, folds, and segments; only its width/depth source and exponent move to the shared names.
- Studs keep their z offset and three heights but take x from the surface, centred so the nail's inner end sits a few millimetres in the leather and its head stands proud.
- Creases keep their arc angles, height wobble, tube radius, and segments; only the x/z radius comes from the surface point.
- The sole plate moves from y 0.012 to sit on the box top (its bevel spans y 0.022-0.032), and the hobnails become longer cylinders hung from the plate's underside so their heads show about 3 mm under the box.

## Preserved behavior

1. The boot hierarchy stays: `boots`, `boots-left`, and `boots-right` under `pelvisGroup`, with every named finish part present. Representative test: "hangs every part from its pivot" (`scripts/demo-janus.test.mjs`).
2. The shaft still lofts over the baked boots profile rows and keeps its fold ridges and closed caps. Representative test: "bakes reference profile rows for all six parts".
3. The figure still frames itself from its assembled bounds, so the lowest boot point moving from the sole box to the nail heads shifts the floor with it rather than cropping the figure. Representative test: "builds the figure and studio through the render harness".
4. The staff still plants beside the right boot. Representative test: "plants the staff beside the right boot with its finial as the highest point".

## Assumptions

1. `demo/janus/soldier.js:2299` - the shaft loft computes `Math.min(0.08, Math.max(0.052, profileAt('boots', height).halfWidth * 0.62))` and `Math.min(0.07, Math.max(0.045, profileAt('boots', height).halfDepth * 0.72))` with `exponent: 2.2`.
2. `demo/janus/soldier.js:2338` - the foundation sole is `new THREE.BoxGeometry(0.095, 0.022, 0.21)` at `y = 0.011`, spanning y 0 to 0.022.
3. `demo/janus/soldier.js:1871` - the sole plate extrudes 0.008 along -y from its position because of `rotation.x = Math.PI / 2`.
4. `demo/janus/soldier.js:1879` - hobnails are 0.006-tall cylinders centred at y 0.003, spanning y 0 to 0.006.
5. `demo/janus/soldier.js:1888` - studs are 0.01-long cylinders along x at fixed offset 0.067, so their inner ends sit at 0.062 while the shaft half-width is about 0.065, 0.058, and 0.061 at the three heights.

## Existing functionality

1. `profileAt(part, height)` (`demo/janus/soldier.js:192`) linearly interpolates the baked rows; the shared surface helper reuses it.
2. The superellipse shaping in `loftGeometry` (`demo/janus/soldier.js:243`) maps an angle to `sign * |cos|^(2/exponent)`; `bootShaftPoint` mirrors that metric along a direction.
3. `tubeMesh` (`demo/janus/soldier.js`, used for creases) already builds the crease tubes; only their points change.
4. `createRenderHarness` (`scripts/demo-janus.test.mjs:116`) exposes a real `THREE`, the built `scene`, and matrix updates, so world-space `Box3` and `Raycaster` checks follow the existing kaftan back-detail test's pattern.

## Implementation steps

1. Add `BOOT_SHAFT_EXPONENT`, `bootShaftSurface`, and `bootShaftPoint` beside `profileAt`; point the shaft loft's `halfWidth`, `halfDepth`, and `exponent` at them and name the mesh `bootShaft-left`/`bootShaft-right`.
2. Name the foundation sole box `bootSoleFoundation-left`/`bootSoleFoundation-right` where it is created.
3. In `buildBoots`, place each stud from `bootShaftPoint(height, 1, 0)` with its head facing outward, and place each crease point from `bootShaftPoint(height, sin(angle), cos(angle))`.
4. Raise the sole plate to sit on the box top and re-hang every hobnail from its underside so the heads protrude below the box.
5. Add the regression tests described below; each step ends with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The side studs sit on both shafts at all three heights instead of floating above the taper.
2. The ankle creases read as raised ridges across the front of each shaft.
3. The sole plate shows as a welt around the foot and the hobnail heads show under the sole; the camera framing already measures the assembled bounds, so the figure stays framed.

## Tests

In `scripts/demo-janus.test.mjs`, extend the boot area with world-space checks against the built scene:

1. "seats the sole plate and hobnails on the sole": for both boots, the sole plate's minimum y is at or above the foundation box's maximum y, and every `bootHobnail-*` mesh's minimum y is below the foundation box's minimum y (requirement 4).
2. "seats the side studs and ankle creases on the shaft": for both boots, raycast inward along x at each stud's height and assert the stud box's inner end is short of the hit while its outer end is beyond it (requirement 2); for every crease tube vertex, raycast outward from the shaft axis and assert the vertex is not more than the tube radius plus a small margin inside the surface (requirement 3).
3. Requirement 5 is covered by the names those tests look up; requirement 6 stays covered by the existing named-part and hierarchy tests.

## Out of scope

- Re-tuning the toe cap, heel, heel counter, or back seam, which already sit on the foot.
- Changing the shaft's spine, fold ridges, or the reference profile rows.
- User and developer documentation, which `update-documentation.md` owns.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Manual: open `demo/janus/index.html` in a WebGL browser and turn the figure to the boots. Every side stud touches its shaft, the ankle creases show as ridges, the sole plate shows as a welt, and the hobnail heads show under both soles. Before the fix the plate, nails, and creases are hidden and the middle stud floats.
