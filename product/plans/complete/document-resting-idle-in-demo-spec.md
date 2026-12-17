# Document the resting idle in the Janus demo spec

**Complexity: 1/10** — documentation-only: 0 production lines, 0 production files, 5 requirements (p=2.84)

## Goal

`product/specs/janus-demo.md` is the project's authority for what the demo does, but it still describes only the static page. The resting idle added to `demo/janus/soldier.js` now animates the soldier continuously on the demo's single clamped animation loop, so the spec must describe the motion, its periods and bounds, and why the staff rock is deliberately small. Without that, the next subplan or reviewer works from an incomplete description and may treat the idle's timing, bounds, or tiny staff rock as arbitrary and change them.

## Requirements

1. The spec gains a `### Resting idle` subsection beside the figure description that says the page animates continuously after the first frame on one renderer animation loop, timed by the Three.js timer, with each frame's delta clamped to 0.1 s and accumulated into elapsed seconds.
2. The subsection describes the pose as a 20 s cycle: a 4 s breath (chest width up to 1%, depth up to 1.5%, and a 3 mm lift shared by the neck and shoulder pivots), a 20 s look (25° each way, split 40% neck and 60% head, with the eyes leading by 0.2 s and clamped to 10°), and a 10 s staff rock (capped at 0.05°).
3. The subsection states that the small staff rock is deliberate: the near-straight left arm's elbow angle is too sensitive to allow a larger tilt. It also says both arms re-solve onto the tilted grip points and every shoulder and elbow offset stays under 3°.
4. Every period, percentage, angle, and millimetre figure in the subsection matches the constants in `demo/janus/soldier.js` and the bounds pinned by the `demo/janus resting idle` group in `scripts/demo-janus.test.mjs`.
5. The rest pose at elapsed time zero is described: head centred, mid-breath, staff vertical, arms at rest.

## Design decisions

- **Placement.** Insert `### Resting idle` after the camera paragraph that closes "The soldier and the studio" and before `### Reference set`, because it describes what the visitor sees after the first frame and the spec is organized as page-behavior subsections.
- **Voice.** Follow the spec's existing prose style: no file paths, no code blocks, and no code identifiers beyond the library name the spec already uses ("Three.js"). State the timer as "the Three.js timer" and describe the clamp behaviorally: a frame never advances the pose by more than a tenth of a second, so a stalled frame or a backgrounded tab resumes without a jump.
- **Numbers from code, not from the entry.** The entry's sketch says the staff rock is capped at 0.05°, which matches the constant, but the idle subplan's original design allowed 0.5°; `IDLE_STAFF_ROCK` is now 0.05° because the left arm is nearly straight (its comment records about 40 rad of elbow angle per metre of shoulder-to-grip distance). The spec records the current 0.05° and the reason.
- **One reused pose object is code shape, not behavior.** The loop writes into a single object to avoid per-frame allocation; the spec omits that detail and keeps the observable claims (continuous motion, clamped step, repeated cycle).

## Preserved behavior

1. Every other section of `product/specs/janus-demo.md` stays unchanged: the new subsection is inserted, not a rewrite. The regression to guard is accidentally reflowing or retitling neighboring sections while editing.

## Assumptions

1. `product/specs/janus-demo.md` currently ends "The soldier and the studio" with the camera paragraph (`A slight three-quarter camera at waist-to-chest height…`) followed by `### Reference set`.
2. The idle constants in `demo/janus/soldier.js` are `IDLE_BREATH_PERIOD = 4`, `IDLE_LOOK_PERIOD = 20`, `IDLE_STAFF_PERIOD = 10`, `IDLE_LOOK_LIMIT = 25°`, `IDLE_EYE_LIMIT = 10°`, `IDLE_EYE_LEAD = 0.2`, `IDLE_STAFF_ROCK = 0.05°`, `IDLE_CHEST_WIDTH = 0.01`, `IDLE_CHEST_DEPTH = 0.015`, and `IDLE_LIFT = 0.003`.
3. The `demo/janus resting idle` test group pins chest width at most 1.01, chest depth at most 1.015, lift at most 0.003 m, combined look at most 25°, eye yaw at most 10°, staff tilt at most 1° (a looser bound than the 0.05° constant), and every shoulder and elbow offset at most 3°.

## Existing functionality

1. `product/specs/janus-demo.md` already has `### Viewport tracking` and `### Failure states` subsections describing loop-adjacent behavior in the same prose style; the new subsection matches them.
2. The `demo/janus resting idle` group in `scripts/demo-janus.test.mjs` already pins the idle's bounds, its exact 20 s repeat, and the structural `THREE.Timer`/clamped-delta loop, so the spec text can be checked against it.

## Implementation steps

1. Insert the `### Resting idle` subsection into `product/specs/janus-demo.md` between the camera paragraph and `### Reference set`, covering requirements 1–5 with the exact figures from the constants and the deliberate-small-rock reason. Run `npm --silent run check:diff -- --quiet`.
2. Read the new subsection against `demo/janus/soldier.js` (the idle constants, `idlePose`, `idleLook`, and the animation loop) and the `demo/janus resting idle` group in `scripts/demo-janus.test.mjs`; correct any figure that does not match. Run `npm --silent run check:diff -- --quiet`.

## Tests

Documentation-only plan with no code changes: no new tests. Verify by reading the new spec subsection against `demo/janus/soldier.js` and the `demo/janus resting idle` group in `scripts/demo-janus.test.mjs`, and keep `npm --silent run check:diff -- --quiet` green.

## Out of scope

- Editing any code, test, or help page.
- Describing the turntable rotation or banner breeze, which are not implemented on this branch (the loop comment calls them later work).
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- Run `npm --silent run check:diff -- --quiet`.
- Read `product/specs/janus-demo.md`'s new `### Resting idle` subsection beside `demo/janus/soldier.js` (constants at the "Resting idle" block, `idlePose`, `idleLook`, `idleArmOffsets`, and the `setAnimationLoop` callback) and the `demo/janus resting idle` group in `scripts/demo-janus.test.mjs`. Confirm each stated period, split, degree, percentage, and millimetre figure matches a constant or a pinned bound. A mismatch, a missing motion, or a claim the code does not support means the edit is incomplete.
