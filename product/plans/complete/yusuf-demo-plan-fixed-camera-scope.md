# Scope the Yusuf demo plan's fixed-camera promises to the default full-figure view

**Complexity: 1/10** — no production code changes across 0 production files, 4 requirements, 0 test scenarios, 0 new units (p=2.71)

## Goal

Correct the delivered Yusuf demo plan at `product/plans/complete/three-js-janissary-soldier-demo.md` so its fixed-camera and fixed-framing promises apply only to the default full-figure view and its close-up capture text records the shipped rotated-region target tracking. The existing specs, `demo/yusuf/camera.js`, `demo/yusuf/framing.js`, `demo/yusuf/scene.js`, and the close-up camera framing tests in `scripts/demo-yusuf.test.mjs` already define the behavior; aligning the canonical plan removes a contradictory contract without changing code, tests, or rendered behavior.

## Requirements

1. Requirement 15, requirement 26, the `Camera rig, rotation-invariant framing, and close-up bounds` design bullet, and UI design item 1 in `product/plans/complete/three-js-janissary-soldier-demo.md` scope fixed framing during a turn to the default full-figure view. (Backlog summary and Proposal)
2. The corrected plan states that close-up captures refresh the camera target from the model's rotated transform each frame, with hand and banner close-ups following the rotated region center while the face close-up stays centered on the figure's vertical axis, mirroring `product/specs/yusuf-demo-camera-framing.md`, `product/specs/yusuf-demo-capture-urls.md`, and `product/specs/yusuf-demo-motion.md`. (Backlog Issue and Proposal)
3. The canonical plan's remaining requirements, design decisions, verification bullets, title, and complexity line stay unchanged, and no application code, tests, specs, help pages, or documentation trees change. (Backlog Proposal and Task scope)
4. The resolved first entry is removed from `product/backlog/pull-request.md` leaving the remaining entries byte-for-byte unchanged, and the fix plan moves through `product/plans/draft/` and `product/plans/ready/` to `product/plans/complete/`. (Task Steps 2, 7, and 8)

## Design decisions

- Treat the three updated specs and the pinned tests as the source of truth for the behavior; change only the canonical plan prose that contradicts them, since the delivered camera behavior already matches. (Assumptions 1 to 4)
- State the same three facts consistently in all four plan locations: fixed framing during a turn applies to the default full-figure view; close-up captures refresh their camera target from the model's rotated transform each frame; hand and banner close-ups follow the rotated region center while the face close-up remains centered on the figure's vertical axis. (Requirements 1 and 2)
- Keep the design bullet implementation-aware by naming `refreshTarget`, `targetFor`, and the `scene.js` frame order, while keeping the requirement and UI passages in observable behavior prose. (Assumption 5)
- Leave `scripts/demo-yusuf.test.mjs` untouched; verify the existing close-up framing tests already pin the corrected prose. (Requirement 3)

## Preserved behavior

1. Full-figure and face framing remain centered on the vertical axis through a turn while the camera position and direction stay fixed. The existing test `keeps full-figure and face framing centered on the vertical axis through a turn` in `scripts/demo-yusuf.test.mjs` pins this; the regression to guard against is editing code or tests while correcting the plan.
2. Hand and banner close-ups track their rotated region center and remain framed at landscape and narrow aspects, including after a rotated resize. The existing tests `tracks offset hand and banner close-up regions through a turn at both aspects` and `keeps a rotated close-up tracked and framed when reframed for a narrow panel` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is a plan edit that promises a fixed close-up camera.
3. All other recorded pull request findings and the existing plan's unrelated content remain intact. The next entry in `product/backlog/pull-request.md` begins at `* Reject malformed accessor byte offsets in the offline GLB deliverable validator.` and must stay byte-for-byte unchanged; the regression to guard against is touching another entry while removing the first.

## Assumptions

1. `product/plans/complete/three-js-janissary-soldier-demo.md:32` requirement 15 ends with "The framing stays fixed during a turn."; `:53` requirement 26 says "the camera moves only when the visitor tilts it."; `:97` the camera-rig design bullet says "keeps framing fixed during a turn."; and `:197` UI design item 1 says "The floor, backdrop, lights, and camera stay fixed during a turn except for the camera tilt and resize framing." These are the contradictory statements to correct.
2. `product/specs/yusuf-demo-camera-framing.md:5` says "During a turn the default full-figure camera and framing stay fixed while the figure rotates on its turntable." and `:17` says "As the figure turns, the hand and banner close-ups move the camera target with the rotated region center while the full-figure view and the face close-up stay centered on the figure's vertical axis." The corrected plan mirrors this behavior.
3. `product/specs/yusuf-demo-capture-urls.md:17` says "turning the figure during a close-up keeps the camera tracking the rotated region center and keeps the named region inside the viewport with margin, while the face close-up stays centered on the figure's vertical axis." and `product/specs/yusuf-demo-motion.md:5` says "In the default full-figure view, the camera stays fixed until the visitor tilts it or the viewport resizes; a close-up capture instead follows its named region as the figure turns." No spec edit is needed.
4. `demo/yusuf/framing.js:115-122` `targetFor(frame, model)` returns the local vertical-axis center for `frame.kind === 'sphere'` and transforms the local center by `model.matrixWorld` for box frames; `demo/yusuf/framing.js:70-82` `createFaceFrame` centers on the vertical axis while `demo/yusuf/framing.js:84-101` `createBoxFrame` centers on the measured hand or banner region.
5. `demo/yusuf/camera.js:67-70` exports `refreshTarget()` which recomputes `target = targetFor(frame, model)` and calls `applyPosition()`, and `demo/yusuf/scene.js:35-43` `frame(time)` calls `motion.update(time)`, `controls.update()`, `applyHeadOverride()`, `refreshTarget()`, then `renderer.render(scene, cameraRig.camera)`. The plan wording may name this refresh and ordering accurately.
6. `scripts/demo-yusuf.test.mjs:4274-4375` `describe('Yusuf demo close-up camera framing', ...)` contains the three tests named in Preserved behavior 1 and 2, and they pin the rotated hand and banner tracking, rotated resize tracking, and fixed full-figure and face vertical-axis framing.
7. `product/backlog/pull-request.md:5-13` is the selected first entry, with the next entry beginning at `:16`; the remaining entries must remain byte-for-byte unchanged and `product/backlog/issues.md` is not read or edited. The canonical plan is at `product/plans/complete/three-js-janissary-soldier-demo.md`, promoted by `60b0edebdf2a926534edb55ac8f0ffe077677f00`.
8. `scripts/diff-checks.mjs` selects lint for changed lintable files and server tests when `scripts/` paths change; a plan-only edit runs lint selections that pass without running the demo test, so the verification also reads the updated prose against the existing tests and code. (Task Step 3 and Testing practices)

## Existing functionality

1. `product/plans/complete/three-js-janissary-soldier-demo.md` is the canonical delivered plan; correct its existing requirement, design, and UI passages in place without changing its title, complexity line, or unrelated sections.
2. `product/specs/yusuf-demo-camera-framing.md`, `product/specs/yusuf-demo-capture-urls.md`, and `product/specs/yusuf-demo-motion.md` already state the rotation-safe close-up tracking and default full-figure fixed framing; mirror their behavior wording rather than adding new spec sections.
3. `demo/yusuf/camera.js`, `demo/yusuf/framing.js`, `demo/yusuf/scene.js`, and `scripts/demo-yusuf.test.mjs` already implement and pin the behavior; read them for verification without editing.
4. `$janissary/scripts/run.mjs check-diff`, `pr-check-changes`, and `pr-commit` are the branch's verification and publication commands; the fix plan follows the existing plan-template workflow under `product/plans/`.

## Implementation steps

1. Edit the four passages in `product/plans/complete/three-js-janissary-soldier-demo.md`: requirement 15, requirement 26, the `Camera rig, rotation-invariant framing, and close-up bounds` design bullet, and UI design item 1. Scope fixed framing during a turn to the default full-figure view; state that close-up captures refresh the camera target from the model's rotated transform each frame, with hand and banner close-ups following the rotated region center and the face close-up staying centered on the figure's vertical axis; in the design bullet name `refreshTarget`, `targetFor`, and the `scene.js` frame order. Leave every other sentence and line unchanged. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm it passes.
2. Promote this plan from `product/plans/ready/yusuf-demo-plan-fixed-camera-scope.md` to `product/plans/complete/` with plain `mv`, remove only the resolved first entry from `product/backlog/pull-request.md` through its `Proposal` paragraph and separating blank lines while preserving every other entry byte-for-byte, inspect `git diff`, and run `$janissary/scripts/run.mjs check-diff` to confirm everything passes.
3. Publish with `$janissary/scripts/run.mjs pr-commit` and `git push` to `demo/yusuf-bayraktar-threejs`, applying the bounded pull-rebase-and-push retry from Step 8 if the remote advances, and confirm PR #2655 remains open with its `headRefOid` matching `git rev-parse HEAD`. Do not change the PR description.

## Tests

Documentation-only plan with no code changes and no new tests. Read the four updated plan passages alongside `product/specs/yusuf-demo-camera-framing.md`, `product/specs/yusuf-demo-capture-urls.md`, `product/specs/yusuf-demo-motion.md`, `demo/yusuf/camera.js` (`createCameraRig`, `refreshTarget`, `targetFor` usage), `demo/yusuf/framing.js` (`targetFor`, `createFaceFrame`, `createBoxFrame`), and `demo/yusuf/scene.js` (`frame` ordering) and confirm the wording matches the shipped behavior. Read the existing close-up camera framing tests in `scripts/demo-yusuf.test.mjs` (`tracks offset hand and banner close-up regions through a turn at both aspects`, `keeps a rotated close-up tracked and framed when reframed for a narrow panel`, and `keeps full-figure and face framing centered on the vertical axis through a turn`) and confirm they pin the corrected promises without edits.

## Out of scope

- Editing `demo/yusuf/camera.js`, `demo/yusuf/framing.js`, `demo/yusuf/scene.js`, `scripts/demo-yusuf.test.mjs`, `product/specs/`, `help/`, `documentation/user-documentation/`, or `documentation/developer-documentation/`.
- Correcting the Yusuf demo's other wording issues, pull request description anchors, or any other backlog entry.
- Changing camera behavior, close-up bounds, resize framing, visitor controls, capture parsing, or head override.
- Changing the pull request title, description, state, or target branch.

## Verification

Automated: `$janissary/scripts/run.mjs check-diff` after the plan and backlog edits and before publication.

Manual: read the four updated passages in `product/plans/complete/three-js-janissary-soldier-demo.md` next to the three specs, `demo/yusuf/camera.js`, `demo/yusuf/framing.js`, `demo/yusuf/scene.js`, and the three existing tests in `scripts/demo-yusuf.test.mjs`; confirm every fixed-camera claim is limited to the default full-figure view, every close-up promise names rotated-region target tracking with the face on the vertical axis, no stale fixed-camera claim remains, and every unrelated plan sentence is unchanged. The edit is incomplete if any of the four passages still promises a fixed close-up camera, omits the per-frame rotated-target refresh, or if any code, test, spec, or unrelated backlog entry changed.
