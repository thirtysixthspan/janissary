# Add the looping resting idle: breathing, looking left and right, and a slight staff rock

**Complexity: 4/10** — ~180 added lines, 1 file, 4 requirements, 11 scenarios (p=5.09)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Make Yusuf read as a living person: a pure `idlePose(seconds, out)` function drives the rig so the chest breathes, the head and eyes look left then right, and the arms rock the planted staff within tight limits, all repeating exactly every 20 seconds in step with the turntable. This subplan also starts the demo's single clamped animation loop, the one the turntable rotation and banner breeze reuse. The feet, legs, pelvis, skirt, sash, and axe never move, and both hands stay on the staff through every motion.

## Requirements

1. While the turntable rotates, the soldier performs a subtle resting idle in place. The figure's feet, legs, pelvis, kaftan skirt, sash, and axe stay still, the staff's foot stays planted on the floor, and the idle has three motions:
   - **Breathing:** once every 4 seconds, the chest and kaftan bodice expand by about 1.5% in depth and 1% in width, and the shoulders and head rise by about 3 mm on the inhale. The arms flex to absorb the rise, so the hands stay on the staff.
   - **Looking left and right:** once every 20 seconds, the head turns about 25° toward the figure's own left, holds, returns to centre, turns about 25° toward its right, holds, and returns. Each turn eases in and out over about 1.5 seconds. The neck takes about 40% of the turn, and the eyes lead the head by about 0.2 seconds, up to 10° ahead of it. At the right-hand extreme, the börk, kaşıklık, and plume stay at least 3 cm clear of the staff.
   - **Slight arm movement:** twice every 20 seconds, the arms rock the staff forward and back, tilting it at most 1° about its planted foot. Both hands stay within 2 mm of their grip points on the staff, and no shoulder or elbow angle moves more than 3° from rest.
2. The idle repeats exactly every 20 seconds, in step with one turntable revolution, so every revolution looks the same and a 20-second recording loops seamlessly.
3. At elapsed time 0 the idle is at its rest pose: head centred, mid-breath, staff vertical, arms at rest.
4. The idle runs on the demo's single clamped animation loop, the one the turntable rotation reuses, allocates nothing per frame, and never makes parts visibly separate or intersect at the neck, collar, shoulders, sleeves, or hands, or between the hands and the staff. It never pushes the figure outside the framing margin.

## Design decisions

- **Loop ownership.** This subplan starts the demo's one animation loop: `renderer.setAnimationLoop(onFrame)` with a `THREE.Timer` connected to the document (`timer.connect(document)`) and updated from the callback's millisecond timestamp (`timer.update(timestamp)`). The delta is clamped to 0.1 s and accumulated into one `elapsed` seconds value; the loop never reads `timer.getElapsed()`, so a tab returned from the background resumes without a jump. `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md` reuses this loop and the same `elapsed` for the 18°/s rotation and the banner, so idle, rotation, and breeze cannot drift apart; until it lands, the loop drives only the idle. `THREE.Timer` replaces the deprecated `THREE.Clock`. Sources: https://threejs.org/docs/pages/Timer.html, https://threejs.org/docs/pages/WebGLRenderer.html (`setAnimationLoop`), https://threejs.org/docs/pages/Clock.html (deprecated since r183), https://threejs.org/manual/pages/creating-a-scene.html (read 2026-12-16).
- **Pose fields.** `idlePose(seconds, out)` writes only numbers into one flat, reused object and returns it: `chestWidth` and `chestDepth` (scale factors, 1 at full exhale), `lift` (metres), `neckYaw`, `headYaw`, `eyeYaw` (radians), `staffTilt` (radians about the figure's +x axis through the staff's planted foot, positive tipping the staff top forward), and `shoulderOffsetLeft`, `shoulderOffsetRight`, `elbowOffsetLeft`, `elbowOffsetRight` (radians, offsets from the rest solution; a positive elbow offset bends the arm further). Positive yaw turns toward the figure's own left. `out` is required and nothing is allocated inside; each call writes every field, and the loop's object is initialized with all fields numeric at startup so its shape never changes.
- **Curves and holds.** Every period divides 20 s, and each curve is evaluated from `seconds` reduced modulo its period, so the loop is exact. Breath is a 4 s raised cosine shifted to start at half height: 0.5 and rising at t=0 (mid-inhale), peaking at 1 s and troughing at 3 s (15 breaths a minute); chest depth is 1 + 0.015 × breath, width 1 + 0.01 × breath, lift 0.003 × breath. Look is a 20 s piecewise curve with cosine-eased 1.5 s ramps and constant holds: centre until 2 s, +25° reached at 3.5 s, held 2 s, back to centre by 7 s, held to 10 s, −25° reached at 11.5 s, held 2 s, back to centre by 15 s, held to 20 s; `neckYaw` is 40% and `headYaw` 60% of it. `eyeYaw` is the look curve 0.2 s ahead minus the look curve now, both reduced modulo 20 s, clamped to ±10°: it settles to zero inside each hold and is zero at t=0. Staff rock is a 10 s sine of 0.5° amplitude (half the 1° bound), vertical at t=0.
- **Arm solve and `ARM_RIG`.** `ARM_RIG` already holds `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`'s fields — `upperArm`, `forearm`, `shoulderLeft`, `shoulderRight`, `gripLeft`, `gripRight`, `elbowPoleLeft`, and `elbowPoleRight` (unit elbow pole directions) — plus `staffRadius` from `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md`. This subplan adds only `elbowLeft` and `elbowRight` (the rest elbow points) and `elbowAngleLeft` and `elbowAngleRight` (the rest interior elbow angles), all plain numbers or fixed three-number arrays, with points and pole directions in figure-root space: the post-state is those thirteen fields, with no second pole and no second set of hand points, because the hands' contact points are already `gripLeft` and `gripRight`. The elbow points and angles are baked at the t = 0 pose, mid-breath with the 1.5 mm lift applied, so `idlePose(0)` returns zero arm offsets by construction. Per arm, `idlePose` targets the grip point on the tilted staff: it clamps the lifted shoulder-to-grip distance to the reachable band, between a millimetre above `|upperArm − forearm|` and a millimetre below `upperArm + forearm`, places the elbow in the plane of the shoulder-to-grip axis and the pole direction on the pole side (its along-axis projection from the law of cosines, its perpendicular height from the upper-arm length), and writes the shoulder swing and the elbow interior-angle change from their rest values. The loop turns the shoulder pivot from the rest upper segment toward the solved elbow and bends the elbow pivot by the returned offset, which puts the hand back on the grip.
- **What moves.** The loop writes only the chest group scale (width on x, depth on z, pivot at the sash), the lifted neck and shoulder pivot heights, the neck, head, and eye pivot yaws, the shoulder and elbow pivot rotations, and the staff group tilt about its planted foot. The pelvis group and everything under it (legs, boots, şalvar, skirt, sash, axe) keeps its identity transform, and the turntable, floor, lights, and camera never move.
- **No separation or intersection.** The collar keeps at least 1 cm clearance around the neck, more than the 3 mm lift plus the few millimetres the 1.5% chest scale moves it; the sleeve caps overlap the shoulder geometry by more than the 3° shoulder swing; each hand's grip point is fixed in the hand group, which stays pivoted at the wrist, and the solve keeps that point on the staff, so the wrapped fingers move with the grip instead of sliding across it. The chest scale never exceeds 1.5% depth or 1% width, so seams stay covered.
- **Head turn.** The head turns toward the figure's left first, away from the banner, then right toward it. The right extreme is 25° in total, split 40/60 between neck and head about pivots on the centre line; the börk, kaşıklık, and plume clearance to the staff is confirmed at that extreme in Verification, because the geometry is invisible to the vm test.
- **Framing.** The idle's sweep (3 mm lift, the 25° head turn, the 0.5° staff tilt) stays inside the at least 10% framing margin that `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` computes, so the camera box and distance are unchanged and never recomputed per frame.
- **Rigid parts, not a skeleton.** The idle moves named pivot groups as rigid parts: no `SkinnedMesh`, `Skeleton`, `AnimationMixer`, or morph targets. Sleeves overlap the shoulder caps and the collar leaves clearance around the neck, so the small rotations never open a visible seam.
- **Purity.** `idlePose` uses only `Math` arithmetic: no `THREE`, no DOM, no vectors or arrays created per call, so a bare `node:vm` evaluation of `soldier.js` can call it without starting the page. `idlePose` and `ARM_RIG` are top-level declarations in `soldier.js`, not closure-private, so the vm can read them.

## Preserved behavior

1. The status slot still shows `Loading 3D viewer…` until a successful frame renders and then hides, and both failure sentences are unchanged. The regression to guard is starting `setAnimationLoop` around a callback that throws or renders nothing before its first render, leaving the slot stuck. The exact-text assertions in `scripts/demo-janus.test.mjs` (added by `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md`) pin it.

## Assumptions

1. The pivot hierarchy and `ARM_RIG` exist from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`, which records the assembled arm lengths, shoulder points, grip points, and elbow poles; the articulated hands come from `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md` and the staff from `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md`.
2. The börk, kaşıklık, and plume from `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md` are parented under the head pivot that `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` places at the top of the neck, so they turn with the head.
3. `demo/janus/index.html`, `demo/janus/styles.css`, `demo/janus/soldier.js`, and the vendored `THREE` global exist from `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md` and `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md`; the r187 bundle exposes core `THREE`, so `THREE.Timer` is available (https://threejs.org/docs/pages/Timer.html).
4. `scripts/demo-janus.test.mjs` exists from `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md`, and the Vitest `server` project includes it: `vitest.config.ts:14` `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`.
5. `soldier.js` keeps every `THREE` and DOM access inside functions and starts only when `document` exists, per `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`, so a bare `node:vm` evaluation defines `idlePose` and `ARM_RIG` without starting the page.

## Existing functionality

1. The pivot hierarchy and `ARM_RIG` from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` are the rig the idle drives.
2. The hands from `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md` and the staff from `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md` fix the grip points the arm solve follows.
3. The vendored `THREE` global from `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md` supplies `Timer` and `setAnimationLoop`; the canvas and renderer from `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md` and the scene from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` exist and only need the loop.
4. The Vitest `server` project (`vitest.config.ts:14`) hosts the idle assertions in `scripts/demo-janus.test.mjs`.

## Implementation steps

1. Extend `ARM_RIG` with `elbowLeft`/`elbowRight` and `elbowAngleLeft`/`elbowAngleRight`, baked at the t = 0 pose and reusing its existing elbow poles and grip points, and add `idlePose(seconds, out)` with the breath, look, and staff curves, the eye lead, and the two-bone solve. Keep it free of `THREE` and DOM access. Run `$janissary/scripts/run.mjs check-diff`.
2. Start the single clamped loop with `THREE.Timer`, `setAnimationLoop`, and the accumulated `elapsed`, and drive the pivots (chest scale, lifted neck and shoulder heights, neck/head/eye yaws, shoulder and elbow rotations, staff tilt about +x) from one reused pose object with no per-frame allocation. Run `$janissary/scripts/run.mjs check-diff`.
3. Extend `scripts/demo-janus.test.mjs` with the idle-pose group. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The chest visibly but gently rises and falls about five times per turn; once per turn the head turns left, holds, returns, turns right, holds, and returns with the eyes leading slightly; twice per turn the arms rock the staff very slightly.
2. The feet, skirt, sash, and axe stay still and the staff foot never slides. No gap or intersection appears at the neck, collar, shoulder seams, sleeves, or hands at any point in the cycle.
3. The motion is identical on every turn, with no jump at the loop point.

## Tests

- `scripts/demo-janus.test.mjs` (extended), idle-pose group (requirements 1–4): evaluates `soldier.js` in a bare `node:vm` context with no `document` or `THREE` (reading `idlePose` and `ARM_RIG` from the script's completion value or a follow-up `runInContext` expression, since top-level bindings are not vm-global properties), asserts nothing throws and both are defined, then samples `idlePose` every 0.05 s over 0–40 s and asserts:
  - `ARM_RIG` carries `upperArm`, `forearm`, `shoulderLeft`, `shoulderRight`, `gripLeft`, `gripRight`, unit `elbowPoleLeft` and `elbowPoleRight`, `staffRadius`, and this subplan's `elbowLeft`, `elbowRight`, `elbowAngleLeft`, and `elbowAngleRight`, with no duplicated pole or hand-point field.
  - The pose at `t` equals the pose at `t + 20` within 1e-9, field by field.
  - `idlePose(0)` is the rest pose: zero yaws, zero staff tilt, zero arm offsets, `chestWidth` 1.005, `chestDepth` 1.0075, and `lift` 0.0015 m.
  - No value exceeds its bound: chest depth at most 1.015, width at most 1.01, lift at most 0.003 m, neck plus head yaw at most 25°, eye yaw at most 10°, staff tilt at most 1° (the curve's 0.5° amplitude leaves margin), and every shoulder and elbow offset at most 3°.
  - The neck yaw is 40% of the combined yaw and the head yaw the other 60%.
  - Forward kinematics from `ARM_RIG` and the returned offsets puts each hand within 2 mm of its grip point on the tilted staff: the test rebuilds the elbow with the law of cosines on the `elbowPoleLeft`/`elbowPoleRight` side from the `elbowAngleLeft`/`elbowAngleRight` rest angles, checks both segment lengths, and checks the offsets describe that elbow.
  - The combined head yaw reaches +25° and −25° once each per cycle, positive (the figure's left) first, and holds each extreme for 2 s; the breath reaches its maximum five times per cycle, at 1 s plus each 4 s.
  - Adjacent samples stay within each curve's peak rate: at most 1.35° of look yaw, 1.4° of eye yaw, 0.02° of staff tilt, 0.0015 of chest depth scale, 0.001 of chest width scale, 0.0003 m of lift, and 0.2° of any arm offset.
  - Calling `idlePose` with the same `out` object returns that object, and `out` carries only the documented numeric fields.
  - Structurally, `soldier.js` uses `THREE.Timer` with `connect(document)` and `setAnimationLoop`, contains no `THREE.Clock`, and clamps the delta to 0.1 s.

## Out of scope

- Turntable rotation and banner motion (`three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md`).
- The `?view=` modes showing the rest pose (`three-js-janissary-soldier-demo-12-authoring-view-mode.md`).
- Blinking, finger or mouth movement, weight shift, postural sway, and secondary motion of the plume, sash tails, or kaftan.
- A skeleton, skinned mesh, morph targets, or `AnimationMixer` clips.
- Reduced-motion handling.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Open `file:///…/demo/janus/index.html` and watch at least two full turns: the chest rises and falls about five times per turn; once per turn the head turns to the figure's left, holds, returns, turns right, holds, returns, with the eyes leading; twice per turn the arms rock the staff very slightly; both hands stay locked on the staff and its foot never slides.
- Confirm the feet, legs, skirt, sash, and axe never move and the boots never slide.
- Up close from the front and back, confirm no gap or intersection at the neck, collar, shoulder seams, sleeves, hands, or between fingers and staff at any point in the cycle, that the börk, kaşıklık, and plume stay at least 3 cm clear of the staff at the right extreme, and that the finial and plume never leave the framing margin.
- Confirm the motion is identical on the second turn with no visible jump, and that switching to another tab for a few seconds and back resumes without a jump.
- Confirm the loading line still disappears when the loop's first frame renders.

A frozen idle, a visible jump, a gap opening at a joint, a hand slipping off or into the staff, a sliding foot, a tilting staff beyond 1°, or a headwear part touching the staff is a failure.
