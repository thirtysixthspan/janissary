# Move the sash back trim onto the sash wrap surface

**Complexity: 2/10** — 2 production lines added in 1 file, 6 requirements, 2 scenarios (p=3.89)

## Goal

The sash back trim centerline sits inside the middle sash wrap tube, so the brass cord it draws is wholly enclosed by the leather wrap and the back of the sash reads as plain leather. Move the back trim points onto the outer surface of the middle wrap so the brass cord sits slightly embedded in the leather and proud of it across the back.

## Requirements

1. The `sash-wrap-back-trim` cord centerline lies on the outer surface of the middle sash wrap `sash-wrap-1` across the back at y 1.017, instead of inside the wrap tube where the current ellipse centerline at radii 0.21 and 0.158 sits about 0.007 inside the wrap centerline. (Backlog entry: "Move the sash back trim onto the outer surface of the middle sash wrap instead of inside its tube.")
2. The trim points are generated as a back arc by angle around the middle wrap at staging radii about 0.228 in x and 0.175 in z, derived from the wrap's 0.208 and 0.155 centerline radii plus its 0.022 tube radius minus a small embed, so the 0.0045 cord sits slightly embedded and proud of the leather without floating clear of the sash. (Backlog proposal: "generate the back arc by angle with trim centerline radii about 0.228 and 0.175".)
3. The back trim keeps the existing `cordMesh` call unchanged: radius 0.0045, brass material, part name `sash-wrap-back-trim`, a non-closed curve, and 48 segments. (Backlog proposal: "keeping the cordMesh call and the sash-wrap-back-trim name unchanged".)
4. The back arc keeps nine points spanning the back and stays centered at y 1.017, so the trim runs across the back of the middle wrap rather than wrapping the whole ring or dropping to another band. (Backlog proposal: back arc at "the same y 1.017".)
5. A runtime assertion in `scripts/demo-janus.test.mjs` reads the `sash-wrap-back-trim` curve points from the fake TubeGeometry arguments and checks the backmost point z is at or beyond about -0.172, so the trim renders proud of the leather. (Backlog proposal: "Add an assertion in scripts/demo-janus.test.mjs that reads the sash-wrap-back-trim curve points from the fake TubeGeometry arguments and checks the backmost point z is at or beyond about -0.172".)
6. The three sash wrap bands, the sash roll, knot, loops, tail, tassel, and every other figure part keep their existing geometry and names, and the layered sash remains finished across the back. (Backlog entry scope: only the sash back trim moves.)

## Design decisions

- Replace only the `sashBackTrimPoints` loop formula in the sash group: sweep an angle across a 120-degree back arc centered on negative z (from 210 degrees to 330 degrees around the middle wrap center) and place each of the nine points at `cos(angle) * 0.228` in x, `1.017` in y, and `sin(angle) * 0.175` in z. The radii place the centerline about 0.002 inside the wrap's outer surface (-0.177 at the back center), so the 0.0045-radius cord protrudes about 0.0025 and remains seated on the leather. (Requirements 1, 2, and 4.)
- Keep the `cordMesh` call after the loop byte-for-byte unchanged, so the trim keeps its radius, brass material, name, open curve, and 48 segments. (Requirement 3.)
- Add a focused runtime assertion in the existing `demo/janus headwear, sash, and weapons` describe block that locates the named `sash-wrap-back-trim` node, reads its curve points from the fake `TubeGeometry` arguments, and asserts the minimum z is less than or equal to -0.172. (Requirement 5.)
- Add a short spec subsection to `product/specs/three-js-soldier-demo.md` stating that the brass back trim sits proud on the outer surface of the middle sash wrap across the back. (Requirement 1.)

## Preserved behavior

1. The named sash parts must keep passing: `sash-wrap-0`, `sash-wrap-1`, `sash-wrap-2`, `sash-wrap-back-trim`, `sash-roll`, the knot parts, the tail parts, the tassel head, and all five tassel strands remain among the runtime node names, guarding against a rename or drop while the trim points move. Representative test: `carries the named sash, yatağan, and matchlock parts at runtime on both faces` in `scripts/demo-janus.test.mjs`.
2. The three wrapped sash bands must keep their current center, radii, and tube radii at y 0.975, 1.017, and 1.059, guarding against the trim fix resizing the wrap it sits on instead of moving the trim. Representative test: `carries the named sash, yatağan, and matchlock parts at runtime on both faces` in `scripts/demo-janus.test.mjs`.

## Assumptions

1. The middle sash wrap `sash-wrap-1` is a ring mesh at center [0, 1.017, 0] with tangent [0, 1, 0], x radius 0.208, z radius 0.155, and tube radius 0.022. (`demo/janus/soldier.js:990` — `"ringMesh([0, 1.017, 0], [0, 1, 0], 0.208, 0.155, 0.022, materials.leather, 'sash-wrap-1')"`.)
2. The current back trim centerline uses ellipse radii 0.21 and 0.158 with a -0.004 z shift at y 1.017, reaching z -0.162 at the back center, about 0.007 inside the wrap centerline at z -0.155 and entirely within the 0.022-radius wrap tube whose surface reaches z -0.177. (`demo/janus/soldier.js:1007` — `"const zValue = -0.158 * Math.sqrt(Math.max(0.05, 1 - (xValue / 0.21) ** 2)) - 0.004;"`.)
3. For a ring tangent [0, 1, 0], `frameForTangent` maps radiusA along x and radiusB along z, so the wrap centerline reaches z -0.155 at the back and its tube outer surface reaches z -0.177 there. (`demo/janus/soldier.js:33` — `"function frameForTangent(tangentRaw)"`; `demo/janus/soldier.js:186` — `"function ringMesh(center, tangent, radiusA, radiusB, tubeRadius, material, partName)"`.)
4. The trim cord is built with radius 0.0045 and part name `sash-wrap-back-trim` through the same `cordMesh` call, so a centerline at z -0.175 leaves its outer surface at z -0.1795, proud of the wrap surface at -0.177. (`demo/janus/soldier.js:1010` — `"sashGroup.add(cordMesh(sashBackTrimPoints, 0.0045, materials.brass, 'sash-wrap-back-trim', false, 48));"`.)
5. The fake runtime harness records TubeGeometry constructor arguments on each cord mesh geometry, so the trim curve points are readable from the named node's `geometry.args[0].points`, the same way the weapon tests already read cord points. (`scripts/demo-janus.test.mjs:172` — `"class FakeGeometry"`; `scripts/demo-janus.test.mjs:228` — `"TubeGeometry: FakeGeometry,"`.)
6. The `demo/janus/soldier.js` ESLint block turns off `max-lines`, so the coordinate-only change needs no new module. (`eslint.config.mjs` — the `demo/janus/soldier.js` block setting `'max-lines': 'off'`.)

## Existing functionality

1. `cordMesh` builds a centripetal CatmullRom curve through the supplied points and sweeps a TubeGeometry along it, so moving the trim means supplying the new arc points to the existing call with the same name, radius, material, and segments. (`demo/janus/soldier.js:175` — `"function cordMesh(points, radius, material, partName, closed = false, segments = 48)"`.)
2. `ringMesh` builds the middle wrap as an elliptical closed cord, so its center, radii, and tube radius already define the surface the trim must sit on. (`demo/janus/soldier.js:186` — `"function ringMesh(center, tangent, radiusA, radiusB, tubeRadius, material, partName)"`.)
3. The runtime harness in `scripts/demo-janus.test.mjs` runs the soldier script under a fake THREE, collects named nodes with their geometry arguments, and already pins `sash-wrap-back-trim`, so the new assertion reuses `runSoldierScript`, `collectRuntimeNodes`, and the existing describe block. (`scripts/demo-janus.test.mjs:28` — `"function runSoldierScript"`; `scripts/demo-janus.test.mjs:247` — `"function collectRuntimeNodes(root)"`; `scripts/demo-janus.test.mjs:699` — `"'sash-wrap-back-trim',"`.)

## Implementation steps

1. In `demo/janus/soldier.js`, replace the `sashBackTrimPoints` loop formula in the sash group with an angle-swept back arc: nine points at y 1.017 spanning 120 degrees centered on the back (210 to 330 degrees), with x `cos(angle) * 0.228` and z `sin(angle) * 0.175`. Keep the `cordMesh` call with radius 0.0045, brass material, name `sash-wrap-back-trim`, open curve, and 48 segments unchanged, and leave every other sash part unchanged. Run `npm --silent run check:diff -- --quiet` after this step.
2. In `scripts/demo-janus.test.mjs`, add a runtime test in the `demo/janus headwear, sash, and weapons` describe block that finds the `sash-wrap-back-trim` node, reads its curve points from `geometry.args[0].points`, and asserts the backmost point z is at or beyond -0.172. Run `npm --silent run check:diff -- --quiet` after this step.
3. Update `product/specs/three-js-soldier-demo.md` with a short `### Sash back trim placement` subsection stating that the brass back trim lies on the outer surface of the middle leather wrap, slightly embedded and proud of the leather across the back. Run `npm --silent run check:diff -- --quiet` after this step.

## UI design

1. The standalone demo page is unchanged apart from the rendered figure: as the turntable brings the back of the sash around, the thin brass cord now runs visibly along the middle leather wrap, slightly embedded in the leather and standing a little proud of it, instead of being hidden inside the leather tube so the back reads as plain leather. No controls, text, bindings, or layout change.

## Tests

- `scripts/demo-janus.test.mjs`, new test in the `demo/janus headwear, sash, and weapons` describe block: missing-behavior regression — with the current formula the trim's backmost centerline point sits at z -0.162, so asserting the minimum z is at or beyond -0.172 fails before the fix and passes after it. Scenario: read the `sash-wrap-back-trim` curve points from the fake TubeGeometry arguments and assert the minimum z is less than or equal to -0.172 (requirements 1, 2, 4, and 5).
- Preserved behavior: the existing `carries the named sash, yatağan, and matchlock parts at runtime on both faces` test must keep passing with every sash part name unchanged and the three wrap bands at their current coordinates (requirement 6).

## Out of scope

- Any change to the sash wrap rings, roll, knot, loops, tail, tassel, or any other figure part; only the back trim points move.
- Any other pull-request review finding on this branch, which stays in the backlog untouched unless it is this entry.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; no help page describes the demo, so no help update is needed.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and at the end, and confirm lint, typecheck, and the demo structural tests pass, including the new back-trim assertion and the preserved named-parts test.
- Concrete manual check: serve `demo/janus/` over HTTP, open it in the attached browser, rotate the figure to show the back of the sash, and capture a back screenshot. The brass cord is visible sitting on the middle leather wrap across the back, slightly embedded and proud of the leather, with no gap showing it floating clear of the sash — where the old build showed plain leather with no brass trim. If a back screenshot cannot be captured in this environment, record why and rely on the curve-point assertion for the geometry.
