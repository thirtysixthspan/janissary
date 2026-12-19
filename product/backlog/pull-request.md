<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's stale code and test line anchors so its behavior examples and verification steps point at the shipping code and named tests.

Existing Issue: The description's cited line anchors for `demo/yusuf/scene.js`, `demo/yusuf/camera.js`, and several `scripts/demo-yusuf.test.mjs` verification targets were written before the close-up, resize, vignette, and pin repairs and now land on unrelated helper lines or shifted ranges rather than the studio lifecycle, capture-head-override, and visitor-controls tests or the capture and head-override functions they claim to anchor. Severity: 3/10

Existing Risk: 3/10 - A reviewer or implementer following the How to verify steps lands on helper stubs and unrelated code instead of the named tests or capture, resize, and head-override paths, so the claims cannot be checked at their anchors and verification effort is misdirected.

Proposal Risk: 1/10 - Re-anchoring the description to current symbols and test titles changes no code or behavior and restores checkable verification links.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "refresh the stale code and test line anchors in the pull request description". Update every stale reference in the PR body without editing any other sentence: in `demo/yusuf/scene.js` point the capture references at `applyCapture` and the context-restoration references at the `webglcontextrestored` handler, in `demo/yusuf/camera.js` point the capture head references at `applyHeadOverride` and the resize references at `onResize` and `reframe`, and replace the stale test line ranges and `How to verify` citations in `scripts/demo-yusuf.test.mjs` with the matching test titles or describe-block names: the three tests under `Yusuf demo studio environment lifecycle`, the two tests under `Yusuf demo capture head override`, and the tests under `Yusuf demo visitor controls` including `keeps the captured pointer path and releases capture once without window drag listeners`, `keeps arrow key takeover and movement unchanged`, `continues an uncaptured drag from window pointer events and cleans up on release`, and `falls back to window listeners when pointer capture throws and ends on pointercancel`. Also update the front and rear Screenshots captions to cite `applyCapture` in `demo/yusuf/scene.js` and verify through `gh pr view 2655 --json body` that every behavior-example, screenshot, and verification anchor names a current symbol or test title and that no stale range remains, leaving the implementation, tests, and title untouched.


* Correct the canonical plan's fixed-camera promises so fixed framing during a turn belongs to the default full-figure view and close-up captures record their rotated-region target tracking.

Existing Issue: `product/plans/complete/three-js-janissary-soldier-demo.md` still states in requirements 15 and 26, the camera-rig design bullet, and the UI design that the framing and camera stay fixed during a turn and that the camera moves only when the visitor tilts it except for resize framing, while the delivered `refreshTarget` path moves the camera target with the rotated region center for close-up captures as the figure turns. Severity: 4/10

Existing Risk: 3/10 - An implementer or reviewer treating the canonical completed plan as shipped behavior will expect a fixed camera in close-up captures and can revert or misjudge the region-tracking fix even though the updated specs and tests pin it.

Proposal Risk: 1/10 - Aligning the plan prose with the existing specs and tests changes no code or rendering behavior and removes the contradictory contract.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "scope the canonical plan's fixed-camera claims to the default full-figure view". Update requirement 15, requirement 26, the `Camera rig, rotation-invariant framing, and close-up bounds` design bullet, and UI design item 1 in `product/plans/complete/three-js-janissary-soldier-demo.md` so fixed framing during a turn applies to the default full-figure view, state that close-up captures refresh the camera target from the model's rotated transform each frame and the hand and banner close-ups follow the rotated region center while the face close-up stays on the vertical axis, and mirror the wording already in `product/specs/yusuf-demo-camera-framing.md`, `product/specs/yusuf-demo-capture-urls.md`, and `product/specs/yusuf-demo-motion.md`; leave code and tests untouched. Verify by reading the updated plan sections alongside `demo/yusuf/camera.js` (`createCameraRig`, `refreshTarget`, `targetFor` usage) and `demo/yusuf/scene.js` (`frame` ordering) and confirming the existing close-up camera framing tests in `scripts/demo-yusuf.test.mjs` still match the prose.


* Reject malformed accessor byte offsets in the offline GLB deliverable validator.

Existing Issue: The `validateGlb` accessor check in `scripts/demo-yusuf.test.mjs` computes `offsetBytes + last > view.byteLength` without requiring `accessor.byteOffset` to be a non-negative safe integer, so a scratch GLB accessor with a negative, fractional, or string byte offset passes validation even though its byte range starts outside its buffer view, contradicting `product/specs/yusuf-demo-model-validation.md`. Severity: 4/10

Existing Risk: 3/10 - A malformed GLB with an out-of-range or non-integer accessor byte offset passes the deliverable gate and can drive out-of-range or coerced reads in the accessor decoding path instead of being rejected at validation.

Proposal Risk: 1/10 - Adding the offset integer check and focused scratch fixtures rejects malformed metadata while the committed model and all valid accessors keep passing.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "reject malformed accessor byte offsets in the GLB deliverable validator". In `scripts/demo-yusuf.test.mjs` `validateGlb`, resolve `const offsetBytes = accessor.byteOffset ?? 0` and throw an invalid accessor byte-offset error unless `Number.isSafeInteger(offsetBytes) && offsetBytes >= 0` before computing `last`; likewise validate any declared `view.byteStride` as a positive safe integer before using it in the accessor range calculation. Add minimal scratch GLB fixtures in the `Yusuf demo GLB validator` block for negative, fractional, and string `byteOffset` values plus a fractional `byteStride`, asserting they throw the new validation error, and keep the existing valid committed-model and fixture assertions unchanged. Verify by running `npm run test:server -- scripts/demo-yusuf.test.mjs` after the edit and confirming the new fixtures fail on the current validator and pass with the check while the committed model still validates.


* Add the plan-promised minimal GLB fixtures for all six accessor component sizes and binary-payload bounds.

Existing Issue: The plan's Tests section promises minimal scratch GLBs covering all six glTF component byte sizes and buffer-view bounds against both the declared buffer length and BIN payload, but `scripts/demo-yusuf.test.mjs` only builds scratch accessors with component types 5122, 5125, and 5126, leaving signed BYTE 5120 completely unexercised and 5121 and 5123 covered only incidentally by the committed model, while its embedded-image payload-overrun fixture is rejected earlier by the buffer-length check so the view and image BIN-payload branches are never reached. Severity: 4/10

Existing Risk: 3/10 - A regression in BYTE or UNSIGNED_BYTE/UNSIGNED_SHORT accessor sizing, or in the view and image bounds checks against the BIN payload, still passes the offline suite and weakens the model-delivery gate.

Proposal Risk: 1/10 - Adding the named fixtures closes the coverage gap without changing the committed model, budgets, or validator behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "cover all accessor component sizes and BIN payload bounds in the GLB validator tests". In the `Yusuf demo GLB validator` block of `scripts/demo-yusuf.test.mjs`, add minimal scratch GLB fixtures exercising component types 5120, 5121, 5122, 5123, 5125, and 5126 for valid in-bounds accessors and for out-of-bounds signed/unsigned byte, short, and int widths, including bufferless accessors. Add buffer-view fixtures that exercise the bounds against the declared buffer length and against the BIN payload, adjusting the fixture or validation order where the earlier buffer-length check currently intercepts the payload-overrun case, and make the embedded-image payload-overrun fixture fail on the intended image/view bound rather than the earlier buffer check. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs` that all new and existing fixtures pass and that each new fixture targets its intended error message, and keep `product/specs/yusuf-demo-model-validation.md` aligned with the tested behavior.


* Add the plan-promised static-delivery scratch fixtures for module re-export validation.

Existing Issue: The plan's Tests section promises the static-delivery tests cover static imports and re-exports anywhere, but `scripts/demo-yusuf.test.mjs` has no scratch fixture that adds `export * from` or `export { ... } from` to a remote or missing target or rejects an export declaration in a classic script, so the re-export and classic-export branches in `validateDelivery` and `connectScriptSource` are never proven to reject bad module syntax. Severity: 3/10

Existing Risk: 3/10 - A regression that stops validating re-exports or classic export declarations still passes the offline suite, allowing a future page module to pull a remote or missing re-export target past the delivery check.

Proposal Risk: 1/10 - Adding the focused scratch fixtures proves the existing validator branches without changing page or validator behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add static-delivery test fixtures for module re-exports and classic exports". In the `Yusuf demo static delivery` block of `scripts/demo-yusuf.test.mjs`, add scratch-copy tests that write `export * from 'https://example.com/x.js';`, `export { x } from './missing.js';`, and a re-export placed after another statement on the same line into `main.js` and assert the existing external-target and missing-target delivery errors, plus a classic script resource containing an `export` declaration that asserts the classic-export rejection; keep the shipped static-delivery and extension tests untouched. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs` that the new fixtures fail if the re-export or classic-export checks are removed and pass with the current implementation.
