# Align the Yusuf demo resize framing promise with the knee-height tilt clamp

**Complexity: 1/10** — no production code changes across 0 production files, 6 requirements, 2 test scenarios (p=3.36)

## Goal

Correct the Yusuf demo's camera-framing promises so the spec, the original plan, and the pull request description describe the resize tilt-clamp behavior already implemented in `demo/yusuf/camera.js`. Today they promise that a visitor's selected tilt is preserved across every resize, while reframing recomputes the knee-height floor from the new fit distance and clamps a lower tilt up to it. Pinning the implemented rule with a deterministic camera-rig test keeps the documentation honest without changing rendering or framing behavior.

## Requirements

1. `product/specs/yusuf-demo-camera-framing.md` states that resizing preserves the starting eye height before the visitor tilts, and afterwards preserves the selected tilt only while it stays at or above the recomputed knee-height floor, clamping a lower tilt up to the new minimum; it removes the unconditional promise that the tilt stays where left across resizes. (Backlog summary and Proposal)
2. The matching camera framing requirement 14, tilt requirement 34, camera-rig design bullet, and Resize verification bullet in `product/plans/complete/three-js-janissary-soldier-demo.md` state the same rule and contain no unconditional promise that a resize preserves every selected tilt. (Backlog Issue and Proposal)
3. The pull request description's Resize framing expectation states that the starting eye height is preserved before tilt and the selected tilt is preserved only while it stays at or above the recomputed knee-height floor, clamping up to the new minimum otherwise; every unrelated paragraph stays exactly as written. (Backlog Proposal and Task Step 8 item 5)
4. `scripts/demo-yusuf.test.mjs` gains a deterministic camera-rig test using the real vendored Three.js modules and a stubbed canvas that sets the tilt to the lower bound at 1280 x 740, resizes the canvas to 360 x 760, and asserts the resulting tilt matches the recomputed portrait floor and the camera eye height remains at least 0.5. (Backlog Proposal)
5. The tilt setter, tilt bounds computation, and full-figure and close-up framing behavior stay unchanged. (Backlog Proposal)
6. The resolved entry is removed from `product/backlog/pull-request.md` with the remaining entries byte-for-byte unchanged, and the fix plan is promoted to `product/plans/complete/`. (Task Steps 7 and 8)

## Design decisions

- Change only prose and tests; leave `demo/yusuf/camera.js`, `demo/yusuf/framing.js`, and every rendered page file untouched because the implemented clamp in `reframe` already matches the corrected promise. (Assumptions 1 to 3)
- State the rule once in plain behavior prose in the spec and mirror the same wording in the two plan requirements, the camera-rig design bullet, the Resize verification bullet, and the pull request description's Resize expectation. (Requirements 1 to 3)
- Extend the existing `scripts/demo-yusuf.test.mjs` camera-rig suite using its scratch module loader and real vendored Three.js fixture, adding one test block that starts from the landscape lower bound and verifies the clamp and eye height after the portrait resize. (Assumptions 4 and 5)

## Preserved behavior

1. Full-figure and close-up framing stays consistent through a turn and on resize, including the rotation-safe close-up fit. The existing tests `tracks offset hand and banner close-up regions through a turn at both aspects`, `keeps a rotated close-up tracked and framed when reframed for a narrow panel`, and `keeps full-figure and face framing centered on the vertical axis through a turn` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is an unintended change to `framing.js` or `camera.js` while correcting the wording.
2. Capture head override continues to work for root and parented head controls. The existing tests `applies a capture head angle when the head bone has no parent` and `keeps the parented head override path and rest orientation unchanged` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is a camera-rig API change in the name of the test.
3. Visitor turn and tilt controls continue to call the existing camera-rig tilt seam and keep takeover timing unchanged. The existing `Yusuf demo visitor controls` tests, including `keeps arrow key takeover and movement unchanged`, pin this; the regression to guard against is changing the tilt setter or input behavior while touching the camera-rig tests.

## Assumptions

1. `demo/yusuf/framing.js:6` defines `const MIN_EYE_HEIGHT = 0.5;`, `demo/yusuf/framing.js:103-107` `fitDistance(frame, aspect)` grows with the aspect-limited fit when the viewport narrows to portrait, and `demo/yusuf/framing.js:109-113` `minTiltFor(targetY, distance)` computes the tilt whose camera eye height equals `MIN_EYE_HEIGHT`; a larger narrow-panel fit distance therefore raises the minimum tilt. (Backlog Issue)
2. `demo/yusuf/camera.js:35-37` `tiltBounds()` returns `{ min: Math.max(-90, minTiltFor(target.y, distance)), max: MAX_TILT }`, `demo/yusuf/camera.js:51-65` `reframe()` recomputes `distance = fitDistance(frame, aspect)` and clamps `tilt = Math.min(bounds.max, Math.max(bounds.min, tilt))`, while `demo/yusuf/camera.js:77-83` `setTilt(degrees)` clamps against the same bounds and `getTilt()`/`getTiltBounds()` expose the state. This is the implemented rule the wording must state. (Backlog Issue and Proposal)
3. `product/specs/yusuf-demo-camera-framing.md:9` says "Resizing preserves the starting eye height before the visitor tilts and preserves the selected tilt afterwards" and `product/specs/yusuf-demo-camera-framing.md:13` says "The tilt stays where the visitor leaves it, including across resizes"; `product/plans/complete/three-js-janissary-soldier-demo.md:31`, `:79`, `:97`, and `:244` carry the same unconditional resize promise, and the pull request description's Resize framing item 5 repeats it. These are the statements to correct. (Backlog Issue and Proposal)
4. `scripts/demo-yusuf.test.mjs:4052-4078` `createCameraRigScratch` and `loadCameraRigModules` load the real vendored Three.js modules into scratch copies of `camera.js`, `framing.js`, and `capture.js`; `scripts/demo-yusuf.test.mjs:4080-4093` `createCameraRigModelFixture` builds a real `Group` with body and close-up meshes whose full-frame floor is lower at 1280 x 740 than at 360 x 760. (Backlog Proposal)
5. `product/backlog/pull-request.md:5-13` is the selected first entry and the entries after its separating blank lines must remain byte-for-byte unchanged; `product/backlog/issues.md` is neither read nor edited. (Task Steps 1, 7, and Forbidden 7)
6. `scripts/diff-checks.mjs` selects lint for lintable changed files and server tests when `scripts/` paths change, and `vitest.config.ts:14` includes `scripts/**/*.test.mjs` in the server project, so the verification runs `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs`. (Task Steps 3, 4, and 8)
7. The pull request description is a live GitHub artifact; the correction is applied with `gh pr edit --body-file ./temp/pr-body.md` only after the branch push succeeds, preserving all unrelated text. (Task Step 8 item 5)

## Existing functionality

1. `demo/yusuf/camera.js:15-150` `createCameraRig` already owns viewport size reads, `reframe`, `setArea`, `setTilt`, `getTilt`, and `getTiltBounds`, and already clamps the tilt to the recomputed bounds; reuse it without changes and test it through its public API.
2. `scripts/demo-yusuf.test.mjs:4052-4102` already builds scratch copies of the camera modules with the real vendored Three.js and creates a model fixture; reuse `loadCameraRigModules` and `createCameraRigModelFixture` for the new resize clamp test.
3. `product/specs/yusuf-demo-camera-framing.md:7-13` already owns the resize reframing and tilt bounds behavior in prose; update those existing sections rather than adding a new spec.
4. `product/plans/complete/three-js-janissary-soldier-demo.md` already records the delivered plan; correct its existing requirement, design, and verification wording in place without changing the plan's title or complexity line.
5. `$janissary/scripts/run.mjs pr-check-changes`, `pr-commit`, and the Step 8 pull-rebase-and-push retry already handle publication of this branch's changes.

## Implementation steps

1. Update `product/specs/yusuf-demo-camera-framing.md` in the Resize reframing and Tilt bounds and persistence sections: state that resizing preserves the starting eye height before any tilt and preserves a selected tilt only while it stays at or above the recomputed knee-height floor, clamping up to the new minimum otherwise, and remove the unconditional across-resize promise. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm it passes.
2. Update `product/plans/complete/three-js-janissary-soldier-demo.md` requirement 14, requirement 34, the `Camera rig, rotation-invariant framing, and close-up bounds` design bullet, and the `Resize` verification bullet to state the same floor-clamped rule and remove the unconditional preserved-tilt promise. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
3. Add one camera-rig test to `scripts/demo-yusuf.test.mjs` using `loadCameraRigModules`, `createCameraRigModelFixture`, `installPageDomStubs`, and a mutable canvas stub. At 1280 x 740 read `getTiltBounds().min`, set the rig tilt there, confirm the landscape floor, switch the canvas to 360 x 760, call `reframe()`, and assert the new floor is higher, `getTilt()` equals the new floor, and `camera.position.y` is at least 0.5; also confirm a tilt above the new floor is preserved across a resize. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs`; all existing and new tests must pass.
4. Promote `product/plans/ready/yusuf-demo-resize-tilt-clamp-wording.md` to `product/plans/complete/` with plain `mv`, remove only the first entry from `product/backlog/pull-request.md` through its `Proposal` paragraph and separating blank lines while leaving every other entry byte-for-byte unchanged, inspect `git diff`, and run `$janissary/scripts/run.mjs check-diff` to confirm everything passes.
5. Publish with `$janissary/scripts/run.mjs pr-commit`, push to `demo/yusuf-bayraktar-threejs` using the bounded pull-rebase-and-push retry, and only after a successful push revise the pull request description's Resize framing expectation through `gh pr edit https://github.com/thirtysixthspan/janissary/pull/2655 --body-file ./temp/pr-body.md`, preserving every unrelated paragraph exactly. Confirm PR #2655 remains open and its `headRefOid` matches `git rev-parse HEAD`.

## Tests

- `scripts/demo-yusuf.test.mjs`, new camera-rig resize test in the camera framing area:
  - Landscape lower-bound clamp: with the real vendored Three.js modules, a model fixture, a stub canvas at 1280 x 740, and `getTiltBounds().min` selected through `setTilt`, resize the canvas to 360 x 760 and call `reframe()`; assert the recomputed minimum is higher than the landscape minimum, `getTilt()` matches the recomputed minimum, and `camera.position.y` remains at least 0.5 (requirements 4 and 5).
  - Above-floor preservation: a tilt selected above the recomputed floor stays unchanged after the same landscape-to-portrait resize (requirement 4 and the corrected spec and plan wording).
- Keep every existing test in `scripts/demo-yusuf.test.mjs` passing unchanged, including the close-up framing, head override, static delivery, studio lifecycle, and visitor controls tests (preserved behavior 1 to 3).
- Confirm the new clamp test would fail against a hypothetical rig that skipped the `reframe()` clamp, while it passes on the unchanged implementation; the wording-only edit introduces no behavior change.
- Read the updated `product/specs/yusuf-demo-camera-framing.md` and `product/plans/complete/three-js-janissary-soldier-demo.md` and inspect the edited pull request description through `gh pr view 2655 --json body`; confirm no statement promises an unconditional preserved tilt across resizes and that the rule matches `reframe()` and the new test (requirements 1 to 3).

## Out of scope

- Changing `demo/yusuf/camera.js`, `demo/yusuf/framing.js`, `demo/yusuf/controls.js`, `demo/yusuf/scene.js`, rendering, fit distances, tilt bounds mathematics, or any page behavior.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Changing any other pull request description paragraph, the PR title, or any other backlog entry.
- Resolving the vignette, archive-integrity wording, or any other recorded review finding.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) after each implementation step and confirm lint and selected checks pass.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm all existing and new camera-rig tests pass, including the new lower-bound resize clamp test.
- Read the updated spec, the updated requirement, design, and verification passages in the original plan, and the edited pull request description; confirm each states that resize preserves the starting eye height before tilt, preserves a selected tilt only while it stays at or above the recomputed knee-height floor, and otherwise clamps up to the new minimum, with no remaining unconditional across-resize claim.
- Manual check in the served page: at 1280 x 740 drag down to the knee-height tilt limit, then resize to 360 x 760 and observe that the camera rises to the new knee-height floor while the figure stays framed; select a tilt above the floor, resize again, and observe that the tilt stays put. A camera that keeps the old lower tilt after narrowing, or jumps below the floor, means the stated rule and the page disagree.
- Inspect `git diff` and `git status` to confirm only `product/specs/yusuf-demo-camera-framing.md`, `product/plans/complete/three-js-janissary-soldier-demo.md`, `scripts/demo-yusuf.test.mjs`, the promoted fix plan, and the edited first-entry removal in `product/backlog/pull-request.md` changed.
