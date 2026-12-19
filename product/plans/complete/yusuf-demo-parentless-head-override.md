# Handle a parentless head bone in the Yusuf capture head override

**Complexity: 2/10** — ~7 added production lines in 1 file, 4 requirements, and 3 test scenarios (p=3.97)

## Goal

Stop the Yusuf demo's capture head override from throwing when a model's named head bone has no parent. `applyHeadOverride` in `demo/yusuf/camera.js` already updates the head bone's own world matrix when there is no parent, but it then unconditionally reads `parent.getWorldQuaternion`, so a capture URL with `head` crashes on a model whose head bone is a root node. Treat a missing parent as the identity world orientation, keep the parented neck path and rest-orientation math unchanged, and record the behavior in a functional spec.

## Requirements

1. When a capture requests a head angle and the model's named head bone has no parent, the capture head override completes without throwing and sets the head bone's local quaternion to the requested yaw about the figure's vertical axis relative to its rest orientation, using the identity quaternion as the absent parent's world orientation. (Backlog Issue and Proposal)
2. When the named head bone has a parent, the override keeps its current behavior: it updates the parent's world matrix, reads the parent's world quaternion, and converts the figure-yawed rest world orientation into the head bone's local orientation through the inverse parent world orientation. (Backlog Proposal: "keep the existing parented-neck path ... exactly as is")
3. Rig creation still computes the head rest orientation relative to the figure from the model and head bone world quaternions, and the existing no-op before a head angle is set and the existing error when a model has no separately controllable head bone remain unchanged. (Backlog Proposal: "keep ... the `headRest` computation unchanged")
4. The shipped `demo/yusuf/yusuf.glb` head bone stays parented under `neck`; no model, Blender source, vendor file, or page text/status changes are made, and the normal served page renders with the existing `scripts/demo-yusuf.test.mjs` scene lifecycle tests green. (Backlog Proposal and Task Forbidden rule 1)
5. A functional spec records that capture head yaw applies both when the head control sits beneath a parent bone and when it is a parentless root node, without error and without changing other bones or turntable state. (Task Step 5.)

## Design decisions

- Fix `applyHeadOverride` in `demo/yusuf/camera.js` only. Create `parentWorld = new Quaternion()` (identity by Three.js default) before the parent branch; when `parent !== null && parent !== undefined`, call `parent.updateWorldMatrix(true, false)` and `parent.getWorldQuaternion(parentWorld)`, and otherwise keep the existing `headBone.updateWorldMatrix(true, false)` update while leaving `parentWorld` as identity. Keep the `figureWorld`, `yaw`, `desiredWorld`, and local quaternion calculation unchanged. (Requirements 1 and 2.)
- Leave the `headRest` computation in `createCameraRig` and `setHeadAngle` unchanged; the parentless case uses the same rest orientation and figure-world yaw math as the parented case. (Requirement 3.)
- Add focused regression tests to `scripts/demo-yusuf.test.mjs` using a scratch copy of the real `demo/yusuf/camera.js`, `framing.js`, and `capture.js` modules connected to the vendored Three.js module, with real `Group` and `Object3D` hierarchies and quaternion math. Exercise a parentless head node with a valid `parseCapture('?head=30')` request and a parented head bone under a rotated neck in a rotated figure with `parseCapture('?head=-25')`. Keep the existing page-module stub, scene lifecycle tests, and all other tests unchanged. (Requirements 1–4.)
- Create a new functional spec `product/specs/yusuf-demo-capture-head-override.md` with behavior-only prose, because no existing `product/specs/yusuf-*.md` spec covers camera framing, capture parsing, or the capture head override. (Requirement 5.)

## Preserved behavior

1. **Normal Yusuf scene rendering and lifecycle.** Frames without a capture head angle, context-loss and context-restoration ordering, studio lighting, status transitions, and disposal must continue unchanged; the representative existing test `refreshes the studio environment before restarting the loop after context restoration` in `scripts/demo-yusuf.test.mjs` pins the scene loop, model setup, context restoration, and disposal path and must keep passing. The regression to guard against is an override that mutates the head or console path when no head angle is set or changes the scene lifecycle flow.
2. **Shipped static deliverable and page contract.** The same-origin resource graph, vendored Three.js pin and digests, model deliverable, page text, and status behavior must remain unchanged; the representative existing test `loads only same-origin resources inside demo/yusuf and follows vendor helpers` in `scripts/demo-yusuf.test.mjs` pins the static delivery graph and must keep passing. The regression to guard against is adding an external import, touching vendored or model files, or changing page behavior outside the override.

## Assumptions

1. `demo/yusuf/camera.js:101-110` defines `applyHeadOverride` with `const parent = headBone.parent;` at line 101 and calls `parent.getWorldQuaternion(parentWorld);` unconditionally at line 105 after the parent-or-head world-matrix update branch at lines 102-103, so a null or undefined parent throws a TypeError. (Backlog Issue reproduced at the current branch head.)
2. `demo/yusuf/camera.js:26-33` computes `headRest = figureWorld.invert().multiply(headWorld);` when `headBone !== null`, and `demo/yusuf/camera.js:93-95` throws `'Yusuf model has no separately controllable head bone'` when `setHeadAngle` is called without a head bone or rest orientation.
3. `demo/yusuf/scene.js:37` calls `cameraRig.applyHeadOverride()` each frame after `motion.update(time)`, `demo/yusuf/scene.js:56` passes `request.head` to `cameraRig.setHeadAngle`, and `demo/yusuf/motion.js:19` resolves `const headBone = model.getObjectByName('head') ?? null;`.
4. `demo/yusuf/source/rig.py:90` defines the shipped head bone with parent `'neck'` as `('head', (0.0, 0.0, 1.63), (0.0, 0.0, 1.94), 'neck')`, so the shipped model uses the parented branch.
5. `demo/yusuf/vendor/three/build/three.module.js` (Three.js 0.187.0) supplies `Quaternion`, `Vector3`, `Object3D`, `Group`, and `PerspectiveCamera`; the existing test at `scripts/demo-yusuf.test.mjs:3225` imports the vendored module dynamically, and `new Quaternion()` is the identity orientation with real multiply, invert, copy, and setFromAxisAngle behavior.
6. `scripts/demo-yusuf.test.mjs:82-85` cleans up the shared `temp/demo-yusuf-*` fixture, `scripts/demo-yusuf.test.mjs:3680-3710` holds the page-module scratch helpers, and `scripts/demo-yusuf.test.mjs:3852-4038` holds scene lifecycle tests that call `setModel` without a capture request; no existing test exercises the capture head override.
7. `scripts/diff-checks.mjs:52` and `scripts/diff-checks.mjs:58` select server tests when a changed path starts with `scripts/`, `vitest.config.ts:14` includes `scripts/**/*.test.mjs` in the server project, and `eslint.config.mjs:62` enforces the 200-code-line limit while `eslint.config.mjs:202` grants browser globals to `demo/yusuf/**/*.js` and `eslint.config.mjs:218` ignores `demo/yusuf/vendor/`; `demo/yusuf/camera.js` is 141 raw lines and has room for the change.
8. `product/specs/` has no `yusuf-*.md` spec covering camera framing, capture parsing, or the capture head override; the existing Yusuf specs cover model validation, static delivery, status announcements, studio lighting, source scripts, and provenance only.
9. `product/backlog/pull-request.md:5-13` contains the single recorded entry for this fix, so removing it must restore the exact master comment-and-heading skeleton present in `git show master:product/backlog/pull-request.md`.

## Existing functionality

1. `createCameraRig` at `demo/yusuf/camera.js:15` already owns the head bone, computes `headRest`, and exposes `setHeadAngle` and `applyHeadOverride`; reuse that seam unchanged except for the parentless guard in `applyHeadOverride`.
2. The `else headBone.updateWorldMatrix(true, false);` branch at `demo/yusuf/camera.js:103` already updates the head bone's own world matrix when there is no parent; keep that branch and pair it with an identity `parentWorld`.
3. `scripts/demo-yusuf.test.mjs` already owns the Yusuf demo test suite, the shared `temp/demo-yusuf-*` fixture cleanup, and a working dynamic import of the vendored Three.js module; add the regression tests there instead of creating a separate test file.
4. `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification commands used by previous fixes on this branch.

## Implementation steps

1. In `demo/yusuf/camera.js`, change `applyHeadOverride` so `const parentWorld = new Quaternion();` is created before the parent check. Only when `parent !== null && parent !== undefined` call `parent.updateWorldMatrix(true, false)` and `parent.getWorldQuaternion(parentWorld)`; in the else branch keep `headBone.updateWorldMatrix(true, false)`. Leave `figureWorld`, `yaw`, `desiredWorld`, `headBone.quaternion.copy(parentWorld.invert().multiply(desiredWorld))`, the `headRest` initialization in `createCameraRig`, and `setHeadAngle` unchanged. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm lint passes.
2. In `scripts/demo-yusuf.test.mjs`, add a scratch helper under the existing `temp/demo-yusuf-*` fixture that copies `demo/yusuf/camera.js`, `framing.js`, and `capture.js` and redirects their bare `'three'` import to the vendored `demo/yusuf/vendor/three/build/three.module.js` module. Add a `Yusuf demo capture head override` describe block covering the parentless and parented branches:
   - A model fixture with the three close-up nodes and a parentless root `head` node (`parent === null`); apply a valid `parseCapture('?head=30')` request through `createCameraRig`'s `setHeadAngle` and `applyHeadOverride`; assert no exception and assert the head bone's local quaternion is the expected 30-degree yaw about the vertical axis under identity parent world orientation.
   - A model fixture whose rotated neck parents the head bone inside a rotated figure; apply `parseCapture('?head=-25')`; assert the resulting head world quaternion equals `figureWorld * yaw(-25°) * headRest`, pinning the unchanged parent-world update and inverse-parent conversion.
   Keep all existing tests unchanged. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs`, confirming lint and every existing and new test pass.
3. Create `product/specs/yusuf-demo-capture-head-override.md` with behavior-only prose describing capture head yaw for both parented and parentless head controls, the rest orientation relative to the figure, unchanged other-bone and turntable behavior, and that a root head control no longer fails. Run `$janissary/scripts/run.mjs check-diff`.
4. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md` leaving the exact master comment-and-heading skeleton because no entries remain, inspect the diff, commit with `$janissary/scripts/run.mjs pr-commit`, and push to `demo/yusuf-bayraktar-threejs` per Step 8 with the bounded pull-rebase-and-push retry. Confirm PR #2655 remains open and its `headRefOid` matches `HEAD`.

## Tests

- `scripts/demo-yusuf.test.mjs`, new `Yusuf demo capture head override` describe block:
  - Parentless head bone: model fixture with a root `head` node whose `parent` is null and a valid capture request `?head=30`; `createCameraRig` plus `setHeadAngle` and `applyHeadOverride` does not throw and sets `headBone.quaternion` to the expected 30-degree yaw about the vertical axis assuming identity parent world orientation (requirement 1). Before the fix this fails with a TypeError because `parent.getWorldQuaternion` is called on null.
  - Parented head bone: head bone under a rotated neck inside a rotated figure with `?head=-25`; the override sets the head bone's world orientation to `figureWorld * yaw(-25°) * headRest`, proving the parent matrix update and inverse-parent conversion remain intact alongside the unchanged `headRest` calculation (requirements 2 and 3). This path already passes before the fix and guards the unchanged parented-neck behavior.
- Keep every existing test in `scripts/demo-yusuf.test.mjs` passing unchanged: static delivery graph, vendored Three.js pin, model deliverable and GLB validation, page text and status live region, and the studio/scene lifecycle tests that cover the normal served page without capture (requirements 3 and 4; preserved behavior 1 and 2).
- Read `product/specs/yusuf-demo-capture-head-override.md` and confirm it describes both head-control hierarchies in behavior-only prose without code, file paths, or implementation details (requirement 5).

## Out of scope

- Changing `applyHeadOverride` behavior for parented head bones, `headRest` computation, `setHeadAngle`, tilt/framing math, or close-up framing beyond the parentless guard.
- Changing `demo/yusuf/motion.js`, `demo/yusuf/scene.js`, `demo/yusuf/capture.js`, `demo/yusuf/studio.js`, page markup, status text, visitor controls, or input behavior.
- Changing `demo/yusuf/yusuf.glb`, the Blender source under `demo/yusuf/source/`, or vendored Three.js files.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Resolving any other backlog entry or changing the pull request title or description.
- Adding automated browser/WebGL tests or a Playwright suite for the demo.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) after each implementation step and confirm lint and selected checks pass.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm all existing tests plus the new head override tests pass. Confirm the parentless-case test fails against the unfixed code because `parent.getWorldQuaternion(parentWorld)` throws a TypeError when `parent` is null.
- Inspect `git diff` and `git status` to confirm only `demo/yusuf/camera.js`, `scripts/demo-yusuf.test.mjs`, `product/specs/yusuf-demo-capture-head-override.md`, the plan under `product/plans/complete/`, and the drained `product/backlog/pull-request.md` changed.
- Read `product/specs/yusuf-demo-capture-head-override.md` and confirm it describes both head-control hierarchies in behavior-only prose without code, file paths, or implementation details.
- Manual browser check: serve `demo/yusuf/` from a loopback static server kept out of the repository, open the standard page and a capture URL with a head angle such as `?area=front&head=30` in a WebGL-capable browser, and confirm the page renders the figure with the requested head yaw and no console error; record the browser and renderer or state honestly if WebGL or an attached browser is unavailable.
