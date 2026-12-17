<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Document the resting idle in the demo spec, which the new animation loop leaves silent.

Existing Issue: The idle added to demo/janus/soldier.js animates the figure continuously (breath, look, eye lead, staff rock, re-solved arms), while product/specs/janus-demo.md still describes only the static page and never mentions the motion or the clamped THREE.Timer loop. Severity: 4/10

Existing Risk: 4/10 - The spec is the project's authority for the demo's behavior, so the next subplan or reviewer works from an incomplete description and may treat the idle's timing, bounds, or deliberately small staff rock as arbitrary and change them.

Proposal Risk: 1/10 - A documentation-only edit cannot change runtime behavior; the only failure is wording that drifts from the constants, which a reviewer can check against demo/janus/soldier.js and the idle tests.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "describe the resting idle in the demo spec". Add a short "Resting idle" section to product/specs/janus-demo.md beside the figure description: after the first frame the page animates continuously through one renderer animation loop driven by THREE.Timer, accumulating a delta clamped to 0.1 s into elapsed seconds and reusing one pose object; the pose is a 20 s cycle made of a 4 s breath (chest width scaled up to 1%, depth to 1.5%, and a 3 mm lift shared by the neck and shoulder pivots), a 20 s look of 25 degrees each way split 40% neck and 60% head with the eyes leading by 0.2 s and clamped to 10 degrees, and a 10 s staff rock capped at 0.05 degree so every shoulder and elbow offset stays under 3 degrees while both arms re-solve onto the tilted grip points. State that the small rock is deliberate: the near-straight left arm's elbow angle is too sensitive to allow a larger tilt. Match the constants in demo/janus/soldier.js and the bounds pinned by the "demo/janus resting idle" group in scripts/demo-janus.test.mjs.


* Share the two-bone arm solve that the idle now implements three times.

Existing Issue: The same two-bone solve - reach from the grip distance, along and height from the triangle, pole projection - is written out in idleSolveArm in demo/janus/soldier.js, again in idleApplier's applyArm in the same file, and a third time in idleElbowFromPose in scripts/demo-janus.test.mjs, where the reach margin and rest lift are also duplicated as literals. Severity: 3/10

Existing Risk: 4/10 - The harness test only asserts that one applied frame does not throw, so a later edit to one copy can leave the rendered arm and the reported offsets disagreeing with no failing test.

Proposal Risk: 2/10 - The move is mechanical and the existing idle assertions exercise the result, but a transcription slip while extracting could shift the solve slightly, which only the kinematic assertions would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "share the idle two-bone solve between the pure pose, the applier, and the test". In demo/janus/soldier.js extract the scalar two-bone solve (the reach clamp with IDLE_REACH_MARGIN, along and height, axis normalization, and pole projection) into one helper used by both idleSolveArm and idleApplier's applyArm; applyArm keeps only the THREE-specific work of writing the elbow Vector3 and deriving the shoulder and elbow quaternions with setFromUnitVectors. In scripts/demo-janus.test.mjs, have idleElbowFromPose call the shared helper instead of re-deriving it, and read IDLE_REST_LIFT and IDLE_REACH_MARGIN from the evaluated context rather than hardcoding 0.0015 and 0.001. The "demo/janus resting idle" group's forward-kinematics, bound, and rate assertions and the render-harness loop test must keep passing unchanged.
