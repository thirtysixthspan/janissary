# Strengthen the matchlock and yatağan seating test to check the hands

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 6 requirements, 2 scenarios (p=3.36)

## Goal

Make the weapon seating test prove the grips it names instead of only naming them: the right-hand fingers must wrap the matchlock stock volume at the heights where the stock runs, and the yatağan guard must sit beside the relaxed left hand, so a later pose edit that moves a hand off its weapon fails the checks instead of passing silently. This is a test-only strengthening of the demo's structural checks; the rendered figure does not change.

## Requirements

1. At heights overlapping the matchlock stock profile, right-hand finger segment midpoints lie on both x sides of the stock cross-section (stock x about -0.241 to -0.199).
2. At those overlapping heights, a right-hand finger segment midpoint inside the stock x range lies at the stock's front edge in z, so the curl wraps the stock volume rather than merely existing in the scene.
3. The matchlock stock profile points span the right-hand finger heights, pinning the overlap in requirement 1 against the profile itself rather than the stock mesh origin, whose y is always 0.
4. The yatağan guard position x is within about 0.05 of the left-wrist x.
5. The yatağan guard sits ahead of the left palm in z by less than about 0.1, replacing the single scabbard-origin x comparison against the left wrist.
6. Every existing part-name assertion in the headwear, sash, and weapons block keeps passing unchanged.

## Design decisions

- Compute finger midpoints in figure space by adding the `right-wrist` node position to each right finger segment node position, since fake segment mesh positions are local segment midpoints under the wrist group.
- Extend `FakeShape` in the same test file to record `moveTo`, `lineTo`, and `quadraticCurveTo` endpoint points per shape instance, then read the recorded points from the `matchlock-stock` mesh geometry arguments, the same way the test already reads barrel and ramrod curve points from geometry arguments.
- Filter right finger midpoints to the stock profile height range from those recorded points before asserting the wrap, so the check binds to heights where stock actually runs.
- Derive the stock front edge in z from the stock mesh z position plus the maximum recorded profile x, and assert a midpoint inside the stock x range within about 0.01 of that edge.
- Replace the scabbard-origin x comparison with guard-to-left-wrist x closeness and guard-to-left-palm z aheadness, computing the palm in figure space from the `left-wrist` and `left-palm` node positions; the scabbard node itself stays defined.
- Change no production code, pose, or profile in `demo/janus/soldier.js`; the current geometry already satisfies the strengthened assertions.

## Preserved behavior

1. The barrel, muzzle, bore, band, pin, ramrod, fore-end cap, and barrel tang seating assertions in the same test must keep passing, guarding against the strengthened test disturbing the existing matchlock seating checks in `seats the matchlock stock through the right-hand curl and the yatağan at the left hip`.
2. The named-parts test `carries the named sash, yatağan, and matchlock parts at runtime on both faces` must keep passing unchanged, guarding against a dropped or renamed weapon part.
3. The hand anatomy test `carries both palms, thumbs, and four three-segment fingers per hand at the wrists` must keep passing, guarding against the finger-name filter matching nothing.

## Assumptions

1. Right finger segment nodes are named `right-index-finger-0` style and their fake mesh positions are segment midpoints, per `addFinger` at `demo/janus/soldier.js:1297` building `segmentMesh` nodes and `segmentMesh` at `demo/janus/soldier.js:250` setting the position to the start/end average.
2. The right wrist sits at `[-0.25, 1.34, 0.145]` per `rightWristPoint` at `demo/janus/soldier.js:342`, and the left wrist at `[0.258, 0.95, 0.05]` per `leftWristPoint` at `demo/janus/soldier.js:343`.
3. The matchlock stock mesh sits at `[-0.202, 0, 0.255]` per `matchlock-stock` at `demo/janus/soldier.js:1163`, with its heights carried by the extruded shape profile built just above it at `demo/janus/soldier.js:1143`.
4. The yatağan guard sits at `[0.228, 1.091, 0.131]` per `yatagan-guard` at `demo/janus/soldier.js:1089`, and the left palm local offset sits under `left-palm` at `demo/janus/soldier.js:1356`.
5. The test harness runs the soldier script against fake THREE constructors and collects the runtime scene with `collectRuntimeNodes`, per `runSoldierScript` at `scripts/demo-janus.test.mjs:28` and `collectRuntimeNodes` at `scripts/demo-janus.test.mjs:240`.

## Existing functionality

1. `runSoldierScript` and `collectRuntimeNodes` in `scripts/demo-janus.test.mjs` already build the full fake-THREE scene and expose every named node with its local position, so the strengthened assertions need no new harness.
2. `FakeShape` at `scripts/demo-janus.test.mjs:177` is the existing shape stub whose no-op methods the recording extension replaces in place.
3. The geometry-argument reading pattern already used for `matchlock-barrel`, `matchlock-ramrod`, and `matchlock-trigger-guard` curve points in the same describe block extends to the stock shape points.
4. `segmentMesh` at `demo/janus/soldier.js:243` already positions each finger segment mesh at its segment midpoint, which is the value the wrap assertions read.

## Implementation steps

1. Extend `FakeShape` in `scripts/demo-janus.test.mjs` to record `moveTo`, `lineTo`, and `quadraticCurveTo` endpoint points per instance, keeping the constructor surface the soldier script uses unchanged. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`); the tree stays green because recording points changes no assertion yet.
2. In the seating test, add the right-hand wrap assertions: locate `right-wrist` and the stock profile points, compute figure-space finger midpoints filtered to the profile height range, assert the profile spans the finger heights, assert midpoints on both x sides of -0.241 to -0.199, and assert a midpoint inside that x range at the front edge derived from the profile. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`); the strengthened assertions pass against the current pose.
3. Replace the scabbard-origin x comparison in the same test with the guard assertions: guard x within about 0.05 of the left-wrist x, and guard z ahead of the figure-space left palm by less than about 0.1. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`); the tree stays green with every part-name assertion unchanged.
4. Add a weapon-seating subsection to `product/specs/three-js-soldier-demo.md` describing the hand grips the checks now pin. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`); the tree stays green.

## Tests

- `scripts/demo-janus.test.mjs`, seating test `seats the matchlock stock through the right-hand curl and the yatağan at the left hip` (extended): right finger midpoints on both stock x sides and at the front edge (Requirements 1 and 2), stock profile spanning the finger heights (Requirement 3), yatağan guard beside the left wrist and ahead of the left palm (Requirements 4 and 5). The old assertions would pass with the right hand moved clear of the stock or the yatağan lifted from the left hand; the new finger and guard assertions fail in those cases.
- Preserved behavior tests in the same file: the barrel-seating assertions in the seating test, `carries the named sash, yatağan, and matchlock parts at runtime on both faces`, and `carries both palms, thumbs, and four three-segment fingers per hand at the wrists` (Requirement 6).

## Out of scope

- Any change to `demo/janus/soldier.js` pose, profile, or placement; the current geometry is the fixture the strengthened test pins.
- The sash back trim entry elsewhere in the pull-request backlog.
- Help pages and user or developer documentation; no command, flag, or key binding changes, and documentation trees are owned by `update-documentation.md`.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` after each step and confirm lint passes and the extended `scripts/demo-janus.test.mjs` passes.
- Read the final diff: only the test file, the spec, this plan's promotion, and the resolved backlog entry removal change; `demo/janus/soldier.js` is untouched. A diff touching the soldier script or dropping a part-name assertion means the scope was exceeded.
