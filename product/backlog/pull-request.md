<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the technical-debt gap in animation authoring by pinning the Yusuf clip, banner skinning, and rig hierarchy in the demo model tests.

Existing Issue: `demo/yusuf/source/animate.py`, `demo/yusuf/source/banner.py`, and `demo/yusuf/source/rig.py` add the `Yusuf_Idle` clip, a three-bone weighted banner chain, and reparented neck and shoulder bones, and `demo/yusuf/yusuf.glb` now carries them, but `scripts/demo-yusuf.test.mjs` has no assertion for the clip name, duration, channels, rest-pose endpoints, banner weights, or bone parents. Severity: 4/10

Existing Risk: 4/10 - A later authoring or export change that drops the clip, shortens the timeline, leaves the loop endpoints in different poses, or misweights the tied or free banner edge still passes the suite green and ships a frozen or torn model.

Proposal Risk: 2/10 - Decoding the committed GLB and pinning the clip, endpoint, weight, and parentage contract catches those regressions, though it still cannot judge the rendered motion or deformation quality.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add model tests for the Yusuf animation clip, banner weights, and rig hierarchy". In `scripts/demo-yusuf.test.mjs` extend the Yusuf demo model deliverable block with `decodeGlb`-based assertions that `demo/yusuf/yusuf.glb` contains exactly one animation named `Yusuf_Idle` whose time accessors span 0 to 20 seconds, whose channels include rotation tracks for `neck`, `head`, `eye.L`, `eye.R`, `staff`, `banner_1`, `banner_2`, `banner_3`, `upper_arm.R`, `forearm.R`, `hand.R`, `upper_arm.L`, `forearm.L`, and `hand.L` plus `spine` translation and `chest` scale, and that the first and last keyframe of every channel are equal with at least one non-rest sample between them. Decode `Banner_Cloth` primitives and assert every vertex has weights summing to one, the staff-tied edge at maximum x carries `staff` weight one, and the free edge at minimum x is dominated by `banner_3` with ripple support increasing across the chain. Inspect the node hierarchy and assert `banner_1`, `banner_2`, and `banner_3` chain under `staff` while `neck`, `shoulder.L`, and `shoulder.R` parent `spine` rather than `chest`. Preserve all existing model container, extension, image, accessor, budget, vendor, static-delivery, and limb-weight assertions and verify with `npm run test:server -- scripts/demo-yusuf.test.mjs`.


* Close the technical-debt gap in page state handling by adding unit tests for the Yusuf motion clock, turntable controls, and context-loss suspension.

Existing Issue: `demo/yusuf/motion.js` adds a new foreground clock and state machine with first-frame suppression, elapsed time and angle normalization, pause and resume, exact-angle and exact-phase controls, context-loss suspension, and disposal, yet no test imports or exercises the module and the existing demo tests only inspect static delivery and model files. Severity: 4/10

Existing Risk: 4/10 - A regression in clock startup, angle wrapping, pause behavior, phase isolation, or context-loss delta handling can freeze or jump the turntable and idle animation while every existing demo test still passes.

Proposal Risk: 2/10 - Deterministic fake Timer, mixer, model, and document boundaries pin every state transition, though fakes can drift from real Three.js and WebGL behavior and still need a served-page check.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add unit tests for the Yusuf motion clock and controls". Add a server Vitest test under `scripts/` (for example `scripts/demo-yusuf-motion.test.mjs`) that imports `demo/yusuf/motion.js` with a mocked or aliased `three` module supplying fake `Timer`, `AnimationMixer`, and `LoopRepeat` exports plus a fake `document`, a fake model whose `getObjectByName('head')` returns the head node, and a fake turntable. Assert the first update applies angle 0 and phase 0 without advancing elapsed, later updates advance elapsed and the turntable at 18 degrees per second and normalize the angle past 360, `pause` stops angle advance while elapsed and the animation phase keep moving and `resume` restores turning, `setAngle` and `setAnimationPhase` normalize their inputs and ignore non-finite values while `setAnimationPhase` holds the mixer at the requested phase in `[0, 20)`, `suspendClock` discards the next frame's delta from a context-loss gap, `getHeadBone` returns the named head node or null, and `dispose` disconnects the timer and stops actions. Keep `demo/yusuf/motion.js` behavior unchanged and verify with `npm run test:server -- scripts/demo-yusuf-motion.test.mjs`.


* Close the technical-debt gap of undocumented animation behavior by specifying the Yusuf demo turntable, idle clip, and motion control contract in the product specs.

Existing Issue: `demo/yusuf/motion.js`, `demo/yusuf/scene.js`, `demo/yusuf/main.js`, and `demo/yusuf/source/animate.py` add visitor-visible turntable rotation, a looping 20-second `Yusuf_Idle` animation, banner ripple skinning, and pause, angle, phase, and context-loss clock controls, but `product/specs/` has no spec for this behavior even though the surrounding demo features are covered by specs such as `product/specs/yusuf-demo-static-delivery.md` and `product/specs/yusuf-demo-model-validation.md`. Severity: 3/10

Existing Risk: 3/10 - Later page and source changes have no written authority for timing, loop rest pose, hidden-time or context-loss rules, or control semantics, so the behavior can drift while reviewers and tests have nothing to compare against.

Proposal Risk: 1/10 - A written spec makes the motion contract reviewable and gives the behavioral tests a source of truth, though it cannot prevent code drift by itself.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "document the Yusuf demo turntable and idle animation contract". Add `product/specs/yusuf-demo-animation.md` covering the page wrapping only the loaded glTF scene in a turntable group about the model origin; a foreground clock starting at rest on the first rendered frame, advancing the turntable at 18 degrees per second from front toward the viewer's right, evaluating `Yusuf_Idle` at elapsed time modulo 20 seconds, excluding hidden-tab time, and discarding elapsed time across WebGL context loss; the 30 fps frame-0-to-600 clip with identical rest endpoints, 4-second breathing, left and right glances with leading eyes, staff rock about the planted foot, and banner ripples weighted from `staff` at the tied edge to the banner bone chain; and the exposed motion seam for elapsed seconds, normalized turntable angle, pause and resume, exact-angle setting, exact animation-phase evaluation in `[0, 20)` seconds, the named head bone, clock suspension, and disposal without pause or angle changes altering animation phase. Reference `demo/yusuf/motion.js`, `demo/yusuf/scene.js`, `demo/yusuf/main.js`, `demo/yusuf/source/animate.py`, `demo/yusuf/source/rig.py`, `demo/yusuf/source/banner.py`, `demo/yusuf/source/build.py`, and `demo/yusuf/source/export.py`, and verify the wording against the committed model and served page.


* Remove the duplicated banner tie offset so the banner geometry and the banner bone chain share one definition.

Existing Issue: `demo/yusuf/source/rig.py` defines `BANNER_TIE_X = STAFF_X - 0.026` for the head of `banner_1`, while `_banner_point` in `demo/yusuf/source/banner.py` computes `inner_x` from its own `STAFF_X - 0.026` literal, leaving the tied cloth edge and the bone chain origin aligned only by two matching constants. Severity: 2/10

Existing Risk: 2/10 - An adjustment to the tie offset in one module leaves the bones pivoting from a different x than the attached cloth edge, creating shear or a visible gap at the staff.

Proposal Risk: 1/10 - A single shared constant keeps the geometry and rig aligned, though the rest of the chain length and z placement still depends on manual tuning.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "share the banner tie offset between geometry and rig". In `demo/yusuf/source/banner.py` replace the inline `STAFF_X - 0.026` in `_banner_point` with `rig.BANNER_TIE_X`, which `banner.py` already imports, and keep `BANNER_TIE_X` in `demo/yusuf/source/rig.py` as the single definition used when `bone_definitions` places `banner_1`; if a figure-level constant is preferable, move it to `demo/yusuf/source/figure.py` and import it from both modules instead. Verify with a scratch model build and `npm run test:server -- scripts/demo-yusuf.test.mjs` that the tied edge remains at the same x coordinate, the banner weights and committed model remain unchanged after a rebuild, and no circular import is introduced.
