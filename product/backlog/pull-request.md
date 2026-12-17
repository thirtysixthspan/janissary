<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the two-bone arm solve that the idle now implements three times.

Existing Issue: The same two-bone solve - reach from the grip distance, along and height from the triangle, pole projection - is written out in idleSolveArm in demo/janus/soldier.js, again in idleApplier's applyArm in the same file, and a third time in idleElbowFromPose in scripts/demo-janus.test.mjs, where the reach margin and rest lift are also duplicated as literals. Severity: 3/10

Existing Risk: 4/10 - The harness test only asserts that one applied frame does not throw, so a later edit to one copy can leave the rendered arm and the reported offsets disagreeing with no failing test.

Proposal Risk: 2/10 - The move is mechanical and the existing idle assertions exercise the result, but a transcription slip while extracting could shift the solve slightly, which only the kinematic assertions would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "share the idle two-bone solve between the pure pose, the applier, and the test". In demo/janus/soldier.js extract the scalar two-bone solve (the reach clamp with IDLE_REACH_MARGIN, along and height, axis normalization, and pole projection) into one helper used by both idleSolveArm and idleApplier's applyArm; applyArm keeps only the THREE-specific work of writing the elbow Vector3 and deriving the shoulder and elbow quaternions with setFromUnitVectors. In scripts/demo-janus.test.mjs, have idleElbowFromPose call the shared helper instead of re-deriving it, and read IDLE_REST_LIFT and IDLE_REACH_MARGIN from the evaluated context rather than hardcoding 0.0015 and 0.001. The "demo/janus resting idle" group's forward-kinematics, bound, and rate assertions and the render-harness loop test must keep passing unchanged.
