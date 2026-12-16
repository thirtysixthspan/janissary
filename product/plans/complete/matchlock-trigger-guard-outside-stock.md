# Make the matchlock trigger and trigger guard render outside the stock

**Complexity: 2/10** — 5 production lines added in 1 file, 5 requirements, 2 scenarios (p=3.93)

## Goal

The matchlock trigger guard and trigger currently lie wholly inside the solid stock profile, so the finished weapon silently lacks its trigger assembly when viewed from the side. Move the guard bow outside the stock back edge and protrude the trigger into that bow, below the curled right-hand fingers, so both named parts render clear of the stock.

## Requirements

1. The trigger-guard bow apex renders outside the stock back edge, at a smaller z than the beveled back edge near z 0.226 at guard heights, instead of lying between z 0.232 and z 0.275 across the interior of the stock. (Backlog entry: "Make the matchlock trigger and trigger guard render outside the stock instead of inside its solid profile.")
2. Both ends of the trigger guard anchor on the stock back edge near the existing first point at y 1.335 and z 0.232, at the upper height and again at the lower height, instead of crossing to the front edge at z 0.275. (Backlog proposal: rebuild the cord points so both ends anchor on the back edge and the bow arcs toward smaller z.)
3. The trigger protrudes from the stock back edge into the guard bow, roughly from [-0.22, 1.32, 0.232] to [-0.22, 1.29, 0.216], instead of sitting wholly at the stock center between z 0.252 and z 0.258. (Backlog proposal: move the trigger segment to protrude from the stock underside into the bow.)
4. The whole guard bow and trigger stay below the right-hand fingers at y 1.36 and above, with no clash with the grip or sleeve. (Backlog proposal: keeping the bow below the right-hand fingers avoids any clash.)
5. The part names `matchlock-trigger-guard` and `matchlock-trigger` stay unchanged, and the trigger stays at x -0.22, the stock center, so the existing runtime name tests still pin both parts. (Backlog proposal: keep the part names unchanged.)

## Design decisions

- Rebuild only the four trigger-guard cord points in the matchlock group: keep the upper anchor near [-0.22, 1.335, 0.232], arc the middle points toward smaller z outside the back edge, and end near the back edge at the lower height, instead of crossing the stock profile to the front edge. (Backlog proposal; requirement 2.)
- Move only the trigger segment endpoints: root embedded in the stock at the back edge and tip protruding outside it into the bow, keeping x at the stock center -0.22 and the existing radius and steel material. (Backlog proposal; requirement 3.)
- Pin the fix with a runtime assertion in the existing headwear, sash, and weapons describe block that reads the trigger-guard curve points from the fake TubeGeometry arguments of the named node and checks the bow apex z is smaller than the beveled back-edge z of about 0.226, plus that the trigger midpoint also lies outside that edge. (Backlog proposal; requirements 1 and 5.)

## Preserved behavior

1. The named-parts runtime test must keep passing: `matchlock-trigger` and `matchlock-trigger-guard` remain present among the runtime node names, guarding against the parts being renamed or dropped while their coordinates move. Representative test: `carries the named sash, yatağan, and matchlock parts at runtime on both faces` in `scripts/demo-janus.test.mjs`.

## Assumptions

1. The stock is the extruded stock shape placed at [-0.202, 0, 0.255] with rotation [0, -Math.PI/2, 0], so shape x maps to world z and the stock occupies roughly z 0.226 to 0.280 including bevel at heights y 1.27 to 1.34 and x -0.241 to -0.199. (`demo/janus/soldier.js:1163` — `'matchlock-stock', [-0.202, 0, 0.255]`.)
2. The back edge at guard heights is the lower-z shape edge passing through control point -0.024 at y 1.3, giving a world back-edge z near 0.231 before bevel and about 0.226 to 0.228 including bevel. (`demo/janus/soldier.js:1152` — `"quadraticCurveTo(-0.024, 1.3, -0.034, 1.14)"`.)
3. The current guard crosses the stock interior from [-0.22, 1.335, 0.232] to [-0.22, 1.335, 0.275] and the current trigger sits between z 0.252 and z 0.258, both inside that profile. (`demo/janus/soldier.js:1273` — `"[-0.22, 1.335, 0.232]"`; `demo/janus/soldier.js:1284` — `"segmentMesh([-0.22, 1.34, 0.252], [-0.22, 1.29, 0.258]"`.)
4. The curled right-hand fingers sit at y 1.36 and above, from base offsets of 0.02 to 0.092 above the right wrist at y 1.34, so a bow at y 1.335 and below clears them. (`demo/janus/soldier.js:342` — `"const rightWristPoint = [-0.25, 1.34, 0.145]"`; `demo/janus/soldier.js:1324` — `"const rightFingerData"`.)
5. The fake runtime harness records TubeGeometry arguments on the mesh geometry of each cord mesh, so the guard curve points are readable from the named node's geometry in the test. (`scripts/demo-janus.test.mjs:172` — `"class FakeGeometry"`; `scripts/demo-janus.test.mjs:221` — `"TubeGeometry: FakeGeometry"`.)
6. The demo script is exempt from the 200-line limit by its ESLint block, so the coordinate-only change needs no new module. (`eslint.config.mjs` — the `demo/janus/soldier.js` block setting `max-lines` off, per the feature-map eslint-classic-script fact verified against that file.)

## Existing functionality

1. Cord meshes build a CatmullRom curve through the given points and a TubeGeometry from it, so rebuilding the guard means supplying new cord points to the same call with the same name, radius, material, and segments. (`demo/janus/soldier.js` — `cordMesh` definition and the `matchlock-trigger-guard` call at line 1271.)
2. Segment meshes place a capsule between two endpoints at their midpoint, so moving the trigger means changing its two endpoint arguments with the same name, radius, and material. (`demo/janus/soldier.js` — `segmentMesh` definition and the `matchlock-trigger` call at line 1284.)
3. The runtime harness in `scripts/demo-janus.test.mjs` runs the soldier script under a fake THREE, collects named nodes, and already pins both part names, so the new assertion reuses `runSoldierScript` and `collectRuntimeNodes` in the same describe block. (`scripts/demo-janus.test.mjs:28` — `"function runSoldierScript"`; `scripts/demo-janus.test.mjs:240` — `"function collectRuntimeNodes"`; `scripts/demo-janus.test.mjs:619` — `"describe('demo/janus headwear, sash, and weapons'"`.)

## Implementation steps

1. In `demo/janus/soldier.js`, rebuild the `matchlock-trigger-guard` cord points in the matchlock group so both ends anchor on the stock back edge and the bow arcs toward smaller z outside that edge, ending near the back edge at the lower height; keep the name, radius, brass material, and segment count unchanged. Extend the trigger in the same step: move the `matchlock-trigger` segment endpoints so its root sits in the stock at the back edge and its tip protrudes into the bow, keeping x at -0.22 and the name, radius, and steel material. Run `npm --silent run check:diff -- --quiet` after this step.
2. In `scripts/demo-janus.test.mjs`, add a runtime assertion in the headwear, sash, and weapons describe block that reads the trigger-guard curve points from the fake TubeGeometry arguments of the named node, checks the bow apex z is smaller than the beveled back-edge z of about 0.226, checks both ends anchor near the back edge rather than the front edge, and checks the trigger midpoint lies outside the back edge. Run `npm --silent run check:diff -- --quiet` after this step.
3. Update `product/specs/three-js-soldier-demo.md` with a short subsection stating that the matchlock trigger and trigger guard render outside the stock profile below the curled fingers. Run `npm --silent run check:diff -- --quiet` after this step.

## UI design

1. The standalone demo page is unchanged apart from the rendered figure: from the side and as the turntable rotates, the brass trigger guard now bows clear outside the wooden stock back edge and the steel trigger protrudes into the bow below the curled right-hand fingers, instead of both parts being hidden inside the stock prism. No controls, text, bindings, or layout change.

## Tests

- `scripts/demo-janus.test.mjs`, in the `demo/janus headwear, sash, and weapons` describe block: missing-behavior regression — with the current coordinates the guard bow apex z (0.245 at its lowest points) and the trigger midpoint z (0.255) both lie inside the stock back edge, so the new assertion fails before the fix and passes after it. Scenario: read the guard curve points from the named node's fake TubeGeometry arguments and assert the minimum z is smaller than 0.226, both end points sit near the back edge (between 0.22 and 0.24, anchored rather than crossing to the front edge near 0.275), every point stays below y 1.36, and the trigger node's midpoint z is smaller than 0.226 while its x stays at the stock center -0.22.
- Preserved behavior: the existing `carries the named sash, yatağan, and matchlock parts at runtime on both faces` test must keep passing with both part names unchanged; the existing `seats the matchlock stock through the right-hand curl and the yatağan at the left hip` test must keep passing with the stock position unchanged.

## Out of scope

- Seating the matchlock barrel on the stock fore-end, strengthening the weapon seating test, and the sash back trim — the other recorded backlog entries on this branch, which stay in the backlog untouched.
- Any change to the stock profile, barrel, lock plates, serpentine, hand pose, or finger curl; only the guard cord points and the trigger segment endpoints move.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; no help page describes the demo, so no help update is needed.

## Verification

- Run `npm --silent run check:diff -- --quiet` and confirm lint, typecheck, and the demo structural tests pass, including the new outside-the-stock assertion and the preserved named-parts and seating tests.
- Concrete manual check: open the demo page and let the turntable bring the matchlock lock side around; the brass guard bow and steel trigger are visible clear outside the wooden stock back edge, below the curled fingers, with no intersection — where the old build showed a plain wooden stock edge with no trigger assembly at any angle. If a side screenshot cannot be captured in this environment, record why and rely on the curve-point assertion for the geometry.
