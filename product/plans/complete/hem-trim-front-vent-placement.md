# Place the hem trim gaps and front-parting cords at the front and back vent

**Complexity: 3/10** — ~10 added lines in one production file, 4 requirements, and 3 test scenarios (p=4.04).

## Goal

The kaftan's gold hem trim and its front-parting cords are placed by skirt-section angle, but the code assumes section angle 0 is the figure's front. The skirt's Frenet frame actually puts angle 0 at the figure's right side (-x), pi/2 at the back and 3pi/2 at the front, so the trim's two gaps sit on the sides while the brass band crosses the front centre and the vent, and both parting cords hang down the right side. Move the gaps to the front parting and the vent and the cords to the parting edges, so the trim runs from the front parting around both sides to the vent as the uniform spec and subplan describe, and pin the placement with a regression test instead of only the trim's z extent.

## Requirements

1. The hem trim leaves exactly two openings: one centred on the front parting (section angle 3*pi/2) and one centred on the back vent (pi/2), keeping the existing gap widths 0.3 (front) and 0.18 (vent).
2. No hem trim vertex lies near the centre line at the front (|x| < 0.02 with z > 0.2) or at the vent (|x| < 0.02 with z < -0.2).
3. The trim still reaches both sides of the skirt: some vertex has x > 0.3 and some has x < -0.3.
4. Both front-parting cords hang on the front half of the skirt near the centre line: each cord's bounding box has min z > 0.05 and lies within |x| < 0.15.

## Design decisions

- Keep the existing `skirtPointAt(0.975, angle)` sampling for the trim and `skirtPointAt(partingT, angle)` for the cords; only the angles change, so the trim keeps following the skirt's pleats, fold and profile (see Assumption 1).
- Name the two gap centres as constants (`hemFront = Math.PI * 1.5`, `hemVent = Math.PI / 2`) instead of relying on the implicit 0/pi the current loop assumes.
- Run each band between two gap edges as one continuous open curve with capped ends: the first from `hemFront + gapFront` increasing through 2*pi (the figure's right side) to `hemVent - gapVent + 2*pi`, the second from `hemVent + gapVent` increasing through pi (the left side) to `hemFront - gapFront`.
- Place each parting cord at `hemFront + partingSide * gapFront`, so the pair lines the front gap's edges.
- Extend the existing hem test with a walk over `hemTrim` child geometry positions and add one test for the parting cords. `pelvisGroup` carries no transform, so the meshes' local positions are world positions and the existing test style of reading `geometry.getAttribute('position')` applies.

## Preserved behavior

1. The trim still lies on the skirt surface at hem height and still spans front and back. Representative test: `trims the hem all the way around and finishes the back of every part` in `scripts/demo-janus.test.mjs` (trimBox max z > 0.1, min z < -0.1).
2. The hem still carries two named trim bands and the whole uniform still builds. Representative test: the same test (`hemTrim.children` has length 2) and `hangs every part from its pivot`.
3. The figure still builds and renders in the harness. Representative test: `builds the figure and studio through the render harness`.

## Assumptions

1. `demo/janus/soldier.js:2142` `var skirtPointAt = loftSurface({` reproduces the skirt loft exactly, and at the hem its Frenet `normal` is (-1, 0, 0) and `binormal` is (0, ~0.04, -1), verified by computing `skirtSpine.computeFrenetFrames` for the skirt spine: section angle 0 is -x, pi/2 is -z, pi is +x, 3*pi/2 is +z.
2. The figure faces +z: `demo/janus/soldier.js:982` places the eyebrow at z 0.072 and `demo/janus/soldier.js:1665` ties the sash knots at `var knotZ = 0.15 + knot * 0.005;`, so +z is the front and -z the back vent.
3. `demo/janus/soldier.js:101` `{ h: 0.3183, halfWidth: 0.3329, halfDepth: 0.2397, widthFrom: 'front', depthFrom: 'hand' }` is the kaftan skirt profile at the hem, so at parametric height 0.975 the half-width is about 0.33 and the half-depth about 0.24; the 0.02/0.2/0.3 thresholds separate the centre line from the sides.

## Existing functionality

1. `loftSurface` in `demo/janus/soldier.js:499` already samples the skirt's superellipse, fold and Frenet frame at a height and angle, so the trim and cords lie on the cloth without new geometry maths.
2. `hemTrim` is already a named group under `pelvisGroup` (`demo/janus/soldier.js:1579-1581`), and `createRenderHarness` in `scripts/demo-janus.test.mjs` already runs the real soldier script against the real Three.js bundle, so the test can walk the assembled trim.

## Implementation steps

1. In `buildKaftanDetails` in `demo/janus/soldier.js`, add `hemFront` and `hemVent` constants beside `gapFront`/`gapVent`, rewrite the hem band loop's `trimStart`/`trimEnd` to the two gap-edge ranges above, and update the block comment to say the trim runs from the front parting around both sides to the vent. Run `$janissary/scripts/run.mjs check-diff`.
2. Change the parting angle from `partingSide * gapFront` to `hemFront + partingSide * gapFront`. Run `$janissary/scripts/run.mjs check-diff`.
3. Extend the hem test in `scripts/demo-janus.test.mjs` to collect every `hemTrim` child's position vertices and assert Requirement 2 and Requirement 3, and add a test asserting a bounding box per `frontParting-Left`/`frontParting-Right` for Requirement 4. Confirm the new assertions fail on the old angles, then pass with the fix. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Seen from the front, the kaftan's skirt now shows the brass trim ending at both sides of the front parting, with the two parting cords running down those edges; the sides are trimmed continuously and the back trim ends at both sides of the vent. The old placement is visibly wrong: one brass band crosses the front centre and the vent while both sides are bare.

## Tests

`scripts/demo-janus.test.mjs`:

- `trims the hem all the way around and finishes the back of every part` (extended): walk every vertex of both `hemTrim` children; assert no vertex has |x| < 0.02 with z > 0.2 (front centre clear), none has |x| < 0.02 with z < -0.2 (vent clear), some has x > 0.3 and some has x < -0.3 (both sides trimmed). The old angles fail the front and vent assertions; the same test keeps its existing z-extent and 2-band checks.
- `runs the front-parting cords down the front of the skirt` (new): for `frontParting-Left` and `frontParting-Right`, assert the bounding box has min z > 0.05 and min x > -0.15 and max x < 0.15. The old angles put both cords on the right side at x around -0.3 to -0.05, failing the box checks.

## Out of scope

- The other recorded pull-request entries: the sash tails, the boot details, and the plume rear-vane assertion.
- Any change to the skirt's profile, pleats, fold, or the back seam and vent meshes.
- User and developer documentation.

## Verification

`$janissary/scripts/run.mjs check-diff` passes, and `npx vitest run --project server scripts/demo-janus.test.mjs` runs both tests with the rest of the file. Manual check: open `demo/janus/index.html` in a browser with WebGL and watch a full turn; the hem trim is continuous over both sides with its openings only at the front parting and the back vent, and the parting cords run down the front edges. A render without the fix shows the trim crossing the front centre and the vent with bare sides, which is the failure the new assertions guard against.
