# Share the idle two-bone solve across the pure pose, the applier, and the test

**Complexity: 2/10** — ~5 added lines in one production file, 4 requirements, 4 scenarios (p=3.99): `idleSolveArm` grows an optional angle and records its reach, `applyArm` calls it instead of its own triangle math, and the test helper calls it too.

## Goal

The resting idle's two-bone arm geometry is written three times: `idleSolveArm` in `demo/janus/soldier.js`, `idleApplier`'s `applyArm` in the same file, and `idleElbowFromPose` in `scripts/demo-janus.test.mjs`. Each copy repeats the reach clamp, the along-axis/height split, the axis normalization, and the pole projection, and the test also hardcodes the reach margin and the rest lift as literals. A later edit to one copy can leave the rendered arm and the reported offsets disagreeing with no failing test, because the render-harness loop only checks that one applied frame does not throw. This change makes one helper the single solve for all three callers, and pins its reach clamp with a direct test.

## Requirements

1. `idleSolveArm` in `demo/janus/soldier.js` is the one scalar two-bone solve: it lifts the shoulder, tilts the grip about the staff, clamps the shoulder-grip distance between `|upperArm - forearm| + IDLE_REACH_MARGIN` and `upperArm + forearm - IDLE_REACH_MARGIN`, splits the reach into the along-axis and perpendicular heights, normalizes the reach axis, projects the elbow pole perpendicular to it, writes the elbow point into `out`, records the solved reach on `out.reach`, and returns the interior elbow angle.
2. Given an interior angle, `idleSolveArm` solves for the reach that angle implies (law of cosines) instead of the clamped distance, so the applier can keep bending the elbow by the pose's elbow offset.
3. `idleApplier`'s `applyArm` calls `idleSolveArm` and keeps only the Three.js work: writing the elbow `Vector3`, the shoulder pivot height, and the shoulder and elbow quaternions through `setFromUnitVectors`.
4. `idleElbowFromPose` in `scripts/demo-janus.test.mjs` calls the evaluated `idleSolveArm` for both reaches instead of re-deriving the solve, and the resting-idle assertions read `IDLE_REST_LIFT` from the evaluated context instead of the literal `0.0015`.
5. A vm test pins the shared solve's clamp at both ends of the reachable band, reading `IDLE_REACH_MARGIN` from the evaluated context.

## Design decisions

- The optional angle is the helper's last parameter, so the pure path keeps its existing seven-argument call and only the applier and the test add the angle. `angle === undefined` selects the distance path.
- `out.reach` is a number property written onto the caller's existing elbow array, not a new result object: the idle loop still allocates nothing per frame, and `ARM_RIG.elbowLeft`/`elbowRight` keep their three-number shape.
- In the angle path the reach is not clamped again. The angle came from a pose offset around a reach that was already inside the band, so clamping would be a no-op, and leaving it unclamped keeps the applier's elbow exactly where the law of cosines puts it, as today.
- `applyArm` keeps computing its lifted shoulder and tilted grip `Vector3`s because it needs those points to aim the two quaternions; only the triangle solve moves into the helper.
- The static figure's `solveElbow` in the viewer IIFE is left alone: it is not the idle solve, it takes THREE vectors, and it clamps only the upper bound.
- No spec or help change: no user-visible behavior changes, so `product/specs/janus-demo.md`'s resting-idle description stays exact.

## Preserved behavior

1. The resting idle's forward-kinematics assertions keep passing: the shared solve puts the elbow at the same point, both segment lengths still equal the rig's, and the interior angle and rest swing still match the pose offsets. Pinned by `solves both arms onto the tilted staff` in `scripts/demo-janus.test.mjs`; the regression guarded is a transcription slip that shifts the elbow.
2. The idle's bounds and rates keep passing: no field exceeds its bound, the look still splits 40/60, and adjacent samples stay inside each curve's peak rate. Pinned by `keeps every value inside its bound and splits the look 40/60` and `keeps adjacent samples within each curve peak rate`.
3. The applier still aims both pivots and sets the shoulder height from one applied frame. Pinned by `applies a frame through the render harness loop`.

## Assumptions

- `demo/janus/soldier.js:1120` `function idleSolveArm(rig, shoulder, grip, pole, lift, tilt, out)` is a top-level declaration, so a bare `node:vm` evaluation exposes it as `idleSolveArm` on the context.
- `scripts/demo-janus.test.mjs:1960` `function idleGlobals()` already returns the evaluated `context`, so the test can reach `idleSolveArm`, `IDLE_REST_LIFT`, and `IDLE_REACH_MARGIN` without a new loader.
- `demo/janus/soldier.js:4131` `function idleApplier(THREE, figure)` is closure-private inside the viewer IIFE, so its sharing is verified through the source shape and the harness loop rather than by a direct call.

## Existing functionality

1. `idleSolveArm` already owns the pure solve for the idle pose and the baked rest elbows, so it is extended in place rather than joined by a parallel function.
2. `createRenderHarness` in `scripts/demo-janus.test.mjs` builds the whole viewer with real THREE vectors and runs one animation frame, so the applier path is already exercised end to end.
3. The branch's earlier `share-height-to-normal-with-zone-maps` refactor established the pattern of one structural check plus existing behavioral assertions for a shared-helper move.

## Implementation steps

1. In `demo/janus/soldier.js`, extend `idleSolveArm` with the optional `angle` parameter: compute `reach` with the existing clamp on the distance path or the law of cosines on the angle path, write `out.reach = reach`, and keep the along/height/axis/pole writes unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. In `idleApplier`'s `applyArm`, delete the local reach/along/height/pole lines and call `idleSolveArm(ARM_RIG, arm.shoulder, arm.grip, arm.pole, pose.lift, pose.staffTilt, elbowSolve, arm.restAngle + pose[arm.offset])`, then copy `elbowSolve` into the elbow `Vector3` and keep the pivot height and both `setFromUnitVectors` aims. Remove the now-unused `axis` and `perpendicular` scratch vectors. Run `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-janus.test.mjs`, rewrite `idleElbowFromPose` to call the context's `idleSolveArm` once without an angle (recording `out.reach` as `reach`) and once with the pose angle (recording `out.reach` as `reconstructed`), switch the rest-lift literals to `context.IDLE_REST_LIFT`, and add the clamp test. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `clamps the shared idle solve to the reachable band`, in `scripts/demo-janus.test.mjs` under `describe('demo/janus resting idle')`: calls `idleSolveArm` with a grip far outside the arm's reach and expects `out.reach` to equal `upperArm + forearm - IDLE_REACH_MARGIN` from the context, then with a grip almost at the shoulder and expects `|upperArm - forearm| + IDLE_REACH_MARGIN`. This pins requirements 1 and 5, and fails if either clamp bound drifts from the constant.
- `solves both arms onto the tilted staff` keeps its assertions unchanged after `idleElbowFromPose` starts calling the helper: it pins requirement 2 and the forward kinematics, comparing the angle path's reach with the distance path's.
- `applies a frame through the render harness loop` keeps passing, pinning requirement 3's applier path.
- `keeps every value inside its bound and splits the look 40/60`, `keeps adjacent samples within each curve peak rate`, and `starts at the rest pose` keep passing, with the rest lift read from the context.

## Out of scope

- The static figure's `solveElbow` two-bone solve for the resting arms; it is not the idle solve and has a different clamp.
- Any change to the rendered pose, the rig fields, or the pose object's shape.
- Any spec or help change, because nothing user-visible changes.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for `demo/janus/soldier.js` and the whole `scripts/demo-janus.test.mjs` passes.
- The concrete check is the resting-idle group: the clamp test fails with the old and new bound values printed if `IDLE_REACH_MARGIN` is not applied, and `solves both arms onto the tilted staff` fails if the shared solve's elbow differs from the pose offsets.
- Manually open `demo/janus/index.html` and watch one 20 s cycle: the arms track the staff with no jump at the loop point and no change from the previous build's motion.
