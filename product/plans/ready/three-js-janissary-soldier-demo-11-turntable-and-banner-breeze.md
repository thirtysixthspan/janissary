# Add the 20-second turntable rotation and the looping banner breeze

**Complexity: 6/10** — ~250 added lines, 1 existing file, 11 requirements, 15 scenarios (p=5.87)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Complete the motion: the soldier turns continuously at one revolution every 20 seconds, front toward the viewer's right first, while the banner swells and ripples in a breeze that blows in the figure's own frame. One clamped timer drives both, every period divides 20 seconds so the motion loops exactly, and the banner stays clear of the body, staff, and floor inside a camera frame sized once for its full sweep.

## Requirements

1. The rendered soldier slowly rotates: one full turn every 20 seconds (18 degrees per second), running continuously. (Source requirement 4; user answer "One full turn every 20 seconds".)
2. The soldier's front turns toward the viewer's right first, and only the soldier figure group turns; the turntable floor, backdrop, lights, and camera stay fixed. (Source requirement 8; user answer "Front turns toward the viewer's right".)
3. The banner waves in a gentle breeze blown from the figure's left toward his right in the figure's own frame, so it turns with the turntable and always carries the banner away from his body. (Source requirement 43, direction.)
4. **Swell.** The heavy cloth droops: at rest its fly tangent is 60° below horizontal, and over a 10-second swell the breeze lifts it to 50° and lets it settle to 65°. (Source requirement 43, swell.)
5. **Ripples.** Ripples run from the staff out to the fly, the main ones repeating every 2.5 seconds with crests 4–6 cm proud of the cloth at the fly, and smaller ripples riding on them; ripple height grows smoothly from zero at the staff to its largest at the fly. (Source requirement 43, ripples.)
6. **Cloth behaviour.** The hoist edge stays tied to the staff and never moves relative to it, the fringe follows the edge it hangs from, and the cloth never visibly stretches: each row's width measured along the surface stays within 3% of its rest width. (Source requirement 43, cloth behaviour.)
7. The banner's motion repeats exactly every 20 seconds, in step with the turntable and the idle, and uses the same clamped timer; at elapsed time 0 it reproduces `bannerRestDrape`'s rest shape within 1e-9, the 60° fly droop with zero ripple. (Source requirement 44; requirement 33.)
8. At every moment the banner stays on the outward side of the staff, at least 3 cm clear of the figure and the floor, and inside the framing margin. (Source requirement 44.)
9. The camera frames the figure's bounding box enlarged by the banner's full sweep, computed once at startup, and reframes on resize so the entire soldier, including the staff finial and the banner at its widest, stays visible with margin at any aspect ratio, including narrow portrait views. (Source requirements 10 and 44.)
10. Each frame rewrites the position and normal arrays of the one preallocated `BANNER_GRID` grid (64 columns from hoist to fly by 48 rows from top to bottom, 3,072 vertices, at least 48 × 64 in total) with no allocation; shading stays smooth across the whole cloth with no faceting or lighting seams, and its shadow on the floor and body follows its motion. (Source requirement 44.)
11. The per-frame update only advances the figure group's vertical rotation angle, applies the idle pose to existing pivot transforms, rewrites the banner grid, and renders: no per-frame geometry, material, or texture creation. (Source requirement 20's "no per-frame allocations".)

## Design decisions

- **One time base.** The loop stays `renderer.setAnimationLoop` with one `THREE.Timer` connected to the document (`timer.connect(document)`) once at startup. Each frame calls `timer.update(timestamp)`, clamps `timer.getDelta()` to at most 0.1 s, adds it to one `elapsed` number, and drives the rotation, `idlePose(elapsed, pose)`, and `bannerShape(elapsed, …)` from that same number, so the three can never drift apart and a frame returned from the background cannot jump. `Timer` is in the core namespace in r187, so the vendored global already provides it: it moved into core in r179, it needs `connect(document)` for Page Visibility since r174, and `Clock` is deprecated since r183 ([Timer](https://threejs.org/docs/pages/Timer.html); [Migration Guide #178--179](https://github.com/mrdoob/three.js/wiki/Migration-Guide#178--179), [#173--174](https://github.com/mrdoob/three.js/wiki/Migration-Guide#173--174), [#182--183](https://github.com/mrdoob/three.js/wiki/Migration-Guide#182--183), all read 2026-12-16). `bannerShape` reduces its time argument modulo 20 on entry, so trigonometric precision does not decay over a long session.
- **Rotation.** `figureGroup.rotation.y` is `(2π · elapsed / 20) % 2π`, increasing. Three.js is right-handed with +Y up; with the figure's front along +Z at rest, a positive Y rotation moves a front point toward +X, which a viewer facing the figure sees on the right, so positive is the required direction. The modulo keeps the angle small. Only the figure root turns; the camera, lights, floor, and backdrop are outside it, and its origin sits on the turntable axis.
- **Banner frame and grid.** Banner-local origin at the staff's planted foot: +Y up the staff at rest, the hoist on the Y axis at x = 0, +X from hoist toward fly (the wind direction, away from the body), +Z the outward cloth normal at rest. The grid is the one `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md` builds, recorded in `BANNER_GRID`: 64 columns from hoist to fly by 48 rows from the top edge to the bottom edge, 3,072 vertices. `bannerShape` reads the column and row counts from `BANNER_GRID` rather than taking `cols`/`rows` parameters, so it can never disagree with the geometry. Index and UVs are static; positions and normals are Float32Arrays created once with dynamic usage.
- **`bannerShape` contract.** `bannerShape(seconds, positions, normals)` is pure: no `THREE`, DOM, closure, or allocation. It reads `BANNER_GRID`'s column and row counts and its own constants, writes the rest drape into the two arrays and then deforms those values in place, overwrites every element of both, and returns `{ positions, normals }` referencing the same two arrays, the shape `bannerRestDrape` returns. Its only temporaries are scalar locals, so calling it twice with the same time gives the same arrays.
- **Rest drape.** The rest shape is `bannerRestDrape`'s from `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`: the hoist column pinned, each row an arc of its rest width whose tangent turns from horizontal at the hoist to 60° below horizontal at the fly, planar in z = 0 with +Z normals. This subplan does not redefine it; `bannerShape` reuses it as the base, so at `seconds` 0 with the swell offset and gust both zero its output equals the rest drape within 1e-9.
- **Swell.** `bannerDroop(seconds)` returns the fly droop in degrees from a five-key table over 10 seconds: 60° at 0 s, 50° at 2.5 s, 60° at 5 s, 65° at 7.5 s, 60° at 10 s, cosine-eased between keys (zero slope at each key) and repeated twice per 20-second turn. It is 60° at t = 0, 10-second periodic, and bounded by 50° and 65°. `bannerShape` turns each row rigidly about its hoist point by `bannerDroop(seconds) − 60°`, so the fly tangent equals the table value, the offset is zero at t = 0, and every row keeps its rest length.
- **Ripples.** The ripple displacement is along +Z, weighted by `u²` (zero and zero-slope at the hoist, one at the fly), where `u` is the column's fraction from hoist to fly, from a sum of three travelling sines whose crests move from hoist to fly because the phase is `2π(n·u − t/T)`:
  - Main: period 2.5 s, amplitude 4.5 cm at the fly, one wave across the cloth.
  - Secondary: period 1.25 s, amplitude 0.9 cm, two waves.
  - Tertiary: period 20/12 s, amplitude 0.4 cm, three waves.

  Every period divides 20 s (8, 16, and 12 cycles) and every wave count is an integer, so the pattern loops exactly; the sum is at most 5.8 cm, under the 6 cm bound. A shared 20-second gust envelope, `(1 − cos(2πt/20))/2`, multiplies the whole sum: it is zero at t = 0 and t = 20, so the banner is exactly at rest at the loop point, and it peaks mid-turn.
- **Fly draw-in.** After the ripple offsets are written, each row's x offsets from the hoist are scaled by the single factor s that makes that row's polyline length equal its rest length W, from the row's summed squared x, y, and z differences: `s² = (W² − Σ(Δy² + Δz²)) / Σ(Δx²)`, clamped to [0.81, 1] (s from 0.9 to 1). One pass, no iteration, no allocation; at rest s is 1. This is what keeps each row's surface width at its rest width instead of stretched by the ripples.
- **Clearance.** `BANNER_KEEP_OUT` is a static table of four capsules in banner-local space, each a named entry with two segment endpoints and a radius as plain numbers: `rightHand`, `rightForearm`, `rightShoulder`, and `headwear` (the börk, kaşıklık, and plume together). Each segment is the part's centreline at rest, and each radius is the part's largest cross-section radius plus its largest displacement over the whole idle cycle, measured once from the assembled rig and baked as a constant. `BANNER_CLEARANCE` is 3 cm. After the draw-in, a vertex closer than radius plus clearance to a capsule is projected radially to that distance plus 1 mm; when the projection would cross the staff plane the push is taken along +X instead. The outward side (x ≥ 0) and the floor (y ≥ 0.03, with the origin at the staff foot) hold afterwards. Because the numbers are constants, the function stays pure and testable without the figure.
- **Normals.** Central differences of the final positions along i and j, one-sided at the four edges, with `normal = normalize(dv × du)` where du runs along +i and dv along +j; at rest that is +Z. A degenerate cross product (length below 1e-12) keeps the rest normal. One normal per vertex, shared by every triangle, keeps the shading smooth with no seam.
- **Bounding sphere.** `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md` assigns the banner geometry's bounding sphere once: centred on the hoist midpoint with `BANNER_GRID`'s bounding radius, the widest row's width plus half the hoist height plus 10 cm. Every vertex stays inside it through the whole breeze, since a row is no longer than the widest width and the ripple adds at most 6 cm inside that 10 cm allowance; this subplan never reassigns or recomputes bounds, and frustum culling stays on.
- **Camera envelope.** At startup the figure's rest `Box3` and the banner's bounding sphere, transformed into figure space with 5 cm added for the 1° staff tilt, become a swept cylinder about the turntable axis: radius is the largest horizontal distance from the axis over the box corners and the sphere, height the combined y range. The camera distance is the larger of the distance that fits the height in 80% of the vertical field of view and the distance that fits the cylinder's diameter in 80% of the horizontal field of view, so the figure and banner keep at least 10% margin on the tighter axis at any aspect ratio. Resize only recomputes that distance; rotation never changes it.
- **CPU deformation, not a shader.** Rewriting 3,072 vertices a frame costs very little, and the same geometry feeds the shadow pass, so the banner's shadow follows its motion with no `customDepthMaterial` and no custom GLSL. A vertex-shader cloth would need a matching depth material for correct shadows and would put the normals out of reach of the pure test.
- **Fringe follows its edge.** The fringe is the outer band of the same grid (`three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`), so rewriting the grid moves it with the edge it hangs from: no second fringe buffer, simulation, or allocation exists.
- **No per-frame allocation.** The per-frame path creates nothing: one Timer, one `elapsed` number, one reused pose object, the banner's existing arrays, and scalar locals. It sets `needsUpdate` on the rewritten attributes and renders. No Vector3, Box3, array, closure, or string is created per frame, no bounds are recomputed, and no material or texture is made.

## Preserved behavior

1. The idle pose keeps its behavior: the idle-pose group in `scripts/demo-janus.test.mjs`, added by `three-js-janissary-soldier-demo-10-resting-idle.md`, must keep passing unchanged. The regression to guard is the rotation or banner code writing into the idle pose object, consuming the shared timer twice, or advancing the idle with an unclamped delta.
2. The banner stays code-only and file-based: the banner group in `scripts/demo-janus.test.mjs`, added by `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`, must keep passing, so the breeze adds no network-loading API and no image texture. The regression to guard is a per-frame canvas redraw or a loaded cloth texture.

## Assumptions

1. The banner grid and `bannerRestDrape` exist from `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`: one 64 × 48 grid of 3,072 vertices with position, normal, and UV attributes, a fixed bounding sphere, the fringe as its outer band, and `BANNER_GRID` recording its dimensions, parented to the staff.
2. `idlePose(seconds, out)` and its 20-second period exist from `three-js-janissary-soldier-demo-10-resting-idle.md` and return a reused pose object.
3. `ARM_RIG`, the pivot hierarchy, and the bounding-box camera with `ResizeObserver` exist from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`.
4. The hand, forearm, shoulder, and headwear geometry is assembled by `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`, `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md`, and `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md`, so the keep-out capsules can be measured from the assembled rig.
5. `REFERENCE_PROFILES` in `demo/janus/soldier.js` carries the `banner` rows (`h`, `halfWidth`, `halfDepth`), baked from `profiles.json` by `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`, from which `BANNER_GRID` takes the hoist heights and the widest row's width.
6. `temp/` is gitignored (`.gitignore:3`), so any capture stays uncommitted.
7. The attached browser and a normal desktop browser both support WebGL; the compare pipeline of `three-js-janissary-soldier-demo-13-reference-comparison-and-iteration.md` checks the automation browser explicitly.

## Existing functionality

1. The banner grid, rest drape, and fringe band from `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md` are extended with the time parameter.
2. The `idlePose` function and Timer loop from `three-js-janissary-soldier-demo-10-resting-idle.md` are reused as the shared time base.
3. The bounding-box camera and `ResizeObserver` from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` are extended with the banner sweep envelope.
4. The Vitest `server` project (`vitest.config.ts:14`, `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`) hosts the banner assertions in `scripts/demo-janus.test.mjs`.

## Implementation steps

1. In `demo/janus/soldier.js`, add the banner frame constants, `BANNER_KEEP_OUT`, `BANNER_CLEARANCE`, `bannerDroop`, and `bannerShape(seconds, positions, normals)` with the reused rest drape, swell offset, three ripples, gust envelope, exact per-row draw-in, clearance clamp, and finite-difference normals, reading `BANNER_GRID` for its dimensions and free of `THREE` and DOM access. Run `$janissary/scripts/run.mjs check-diff`.
2. Keep the bounding sphere and dynamic attributes `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md` assigned, and drive the rotation at 2π/20 radians per second in the positive direction from the shared clamped Timer accumulator alongside the idle pose and the banner rewrite. Extend the startup camera envelope with the banner's bounding sphere and keep the resize reframing. Run `$janissary/scripts/run.mjs check-diff`.
3. Extend `scripts/demo-janus.test.mjs` with the banner-breeze group and the Timer structural assertion. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Motion.** The soldier turns one revolution every 20 seconds, front toward the viewer's right first, without stopping. The banner hangs heavily and moves gently: ripples run from staff to fly, and twice per turn the breeze lifts the fly and lets it settle.
2. **Framing.** At every angle and window size the finial, the banner at its widest, and the boots stay inside the frame with at least 10% margin on the tighter axis; nothing is cropped and the floor stays under the feet.
3. **Loop.** Every 20-second cycle is identical, so a recording loops seamlessly with no jump at the restart.
4. **Interaction.** Still passive: no controls and no focusable elements.

## Tests

- `scripts/demo-janus.test.mjs` (extended), banner-breeze group (requirements 3–10): evaluates `soldier.js` in the bare `node:vm` context and reads the script's lexical bindings with one expression evaluated in the same context (a vm global does not expose `const` declarations), asserting `bannerShape`, `bannerDroop`, and `bannerRestDrape` are functions and that `BANNER_KEEP_OUT`, `BANNER_CLEARANCE`, and `BANNER_GRID` are present, with `BANNER_GRID`'s column count times its row count at least 48 × 64. Then it builds Float32Arrays for the `BANNER_GRID` grid once, records `bannerRestDrape`'s output on a second pair of arrays, and calls `bannerShape` every 0.05 s over 0–40 s, asserting:
  - At t = 0 positions and normals equal `bannerRestDrape`'s within 1e-9.
  - Positions and normals at t equal those at t + 20 within 1e-6.
  - At t = 0 every z is zero (the rest drape lies in the z = 0 plane) and `bannerDroop(0)` is 60.
  - `bannerDroop` is 10-second periodic, hits 50 at 2.5 s and 65 at 7.5 s, stays between them, and returns 60 at 0, 5, and 10 s.
  - Hoist-edge vertices are identical at every sample, and the displacement from the rest drape grows from zero at the hoist.
  - No vertex's ripple offset exceeds 6 cm and the largest offset at the fly over the cycle is at least 4 cm.
  - Each grid row's length along the surface stays within 3% of its length at t = 0.
  - Every vertex stays on the outward side of the staff (x ≥ 0), at least 3 cm above the floor, at least 3 cm outside every `BANNER_KEEP_OUT` capsule, and inside the banner geometry's bounding sphere (`BANNER_GRID`'s bounding radius around the hoist midpoint).
  - Every normal has unit length within 1e-6.
  - No vertex moves more than 2 cm between adjacent samples.
  - `bannerShape(t, positions, normals)` returns `{ positions, normals }` whose two properties are the arrays it was given, and both arrays are rewritten in place.
- `scripts/demo-janus.test.mjs` (extended), timer structure (requirements 1, 7, 11): asserts `soldier.js` uses `THREE.Timer` with `connect(` and contains no `THREE.Clock` or `new Clock`, and that the rotation is assigned to `rotation.y` from the accumulated elapsed time.

## Out of scope

- Simulated cloth (mass-spring, Verlet, position-based), gusts or turbulence that break the 20-second loop, and cloth collision.
- Vertex-shader cloth deformation and custom GLSL.
- Reduced-motion still frames, pause when hidden, and any visitor control.
- The `?view=` modes freezing the banner at rest (`three-js-janissary-soldier-demo-12-authoring-view-mode.md`).
- The idle's own breathing, look, and staff-rock motions (`three-js-janissary-soldier-demo-10-resting-idle.md`), which this subplan drives but does not change.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Watch at least two full turns: the soldier rotates continuously at about one revolution per 20 seconds (a quarter turn in 5 seconds), front toward the viewer's right first, with no stutter and no jump after switching tabs away and back.
- Banner breeze, watching at least two turns and up close from front, side, and back: it hangs heavily and moves gently; ripples run staff to fly; twice per turn the breeze lifts the fly and lets it settle; the hoist stays tied; the fringe swings with its edge; the cloth never stretches, snaps, or flickers; shading stays smooth; the gold embroidery glints; the banner never touches the hand, arm, shoulder, börk, plume, or floor; it never crosses to the body side of the staff; and its shadow on the floor and body moves with it.
- Confirm the motion on the second turn is identical, with the banner exactly at rest at the loop point and no jump.
- Resize from wide landscape to narrow portrait and back: no scrollbars, the figure and banner stay about 80% of the viewport on the tighter axis with clear margin above the finial, below the boots, and beside the banner at its widest, and nothing is cropped.
- Confirm no visible stutter or per-frame hitch while rotating in a normal desktop browser window.

A frozen or stiff banner, jittery or fast motion, cloth passing through the figure or staff, a visible stretch or tear, or a jump at the loop point is a failure.
