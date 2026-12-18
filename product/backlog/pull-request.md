<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep the full figure visible in very narrow page frames as the plan requires.

Existing Issue: The fit calculation places the published model about 130 units from the camera at 32 × 900, beyond the fixed 120-unit far plane, so the bare viewer can show an empty studio. Severity: 6/10

Existing Risk: 5/10 - A narrow or collapsing page panel makes Yusuf disappear even though the viewer has finished loading.

Proposal Risk: 2/10 - A wider projection range can reduce depth precision, which would show up as flicker around the planted staff and floor.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "keep Yusuf within the camera clipping range in very narrow frames". In `demo/yusuf/studio.js`, derive the camera clipping range from the fitted distance and the depth of the figure and floor. Keep the normal and close-up projections appropriately tight. The structural checks in `scripts/demo-yusuf.test.mjs` cover the asset budget and loading contract. Follow the plan's manual resize check at 32 × 900 and 360 × 760 in both tilt extremes, then return to landscape and inspect the floor and staff for depth artifacts.


* Show the WebGL failure state if the drawing context is lost.

Existing Issue: `demo/yusuf/viewer.js` marks the canvas ready after calling `renderer.render`, even though the vendored renderer returns early when its WebGL context is lost. Severity: 5/10

Existing Risk: 5/10 - A GPU interruption can leave an empty or frozen studio with working input handlers and no explanation.

Proposal Risk: 2/10 - Recovery can still fail if the browser never gives the page a working context, in which case the status remains visible.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "show and recover from WebGL context loss in the Yusuf viewer". Update `demo/yusuf/viewer.js` and `demo/yusuf/view-controls.js` to show the existing WebGL message, clear active input, and withhold readiness while the canvas has no working context. Restore the ready state after Three.js restores the context and the scene draws successfully. Verify the exact message against `scripts/demo-yusuf.test.mjs` and check context loss and recovery manually before the first frame and during a drag. Check that a failed asset request still uses the load-failure message.


* Show the plan's left forearm burn on the visible skin.

Existing Issue: The separate burn geometry lies beneath the exposed forearm mesh in the shipped model, leaving the reference character's distinctive mark absent from the browser comparison. Severity: 5/10

Existing Risk: 5/10 - The browser comparison can pass as a general likeness while omitting the distinguishing injury required by the metadata and plan.

Proposal Risk: 2/10 - A surface mark can still smear or lose contrast at some angles, which close-ups at both ends of the staff rock would expose.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "place the left forearm burn on the visible skin". Map the burn to the exposed forearm surface built by `arms_and_hands` in `demo/yusuf/source/uniform.py` so it shares the skin deformation. Front projection of the checked-in GLB put all 176 sampled burn vertices beneath the skin in the marked area. Compare the rebuilt close-up with `agent-images/yusuf/metadata.json` and the reference images. Inspect the mark in the front and angled views through the staff rock, and retain the structural delivery checks in `scripts/demo-yusuf.test.mjs`.


* Preserve the promised 20-second turn at slower foreground frame rates.

Existing Issue: The viewer caps every timer delta at 50 milliseconds and uses that value for the idle, automatic turn, key movement, and input timeout, so a steady 10 frames per second stretches the 20-second cycle to about 40 seconds. Severity: 5/10

Existing Risk: 5/10 - A desktop using software WebGL can show a slow turn, slow held keys, and an automatic rotation that resumes later than the visitor was told.

Proposal Risk: 2/10 - A foreground stall can still produce a larger step on the next rendered frame, which a throttled capture can reveal.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "keep turntable and input timing tied to visible elapsed time". In `demo/yusuf/viewer.js`, advance the idle phase and automatic turn using the visible elapsed time from `Timer`, and measure the resume delay against the same clock. Keep the existing visibility reset so a hidden tab does not introduce a catch-up jump. Check normal and throttled foreground playback, held arrows, the resume delay, and tab switching manually as the plan prescribes.


* Validate the complete inspection query before pausing the normal turntable.

Existing Issue: `inspectionView` accepts a nonnumeric `head` value and keeps inspection mode active, and it can convert a very large finite angle into a nonfinite rotation. Severity: 4/10

Existing Risk: 4/10 - A mistyped authoring URL can leave the visitor in a frozen view or produce a blank scene instead of falling back to the normal turntable.

Proposal Risk: 2/10 - Strict numeric parsing can reject a valid capture URL if it changes the treatment of omitted values or signed angles.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "fall back to the turntable for invalid inspection parameters". Have `inspectionView` in `demo/yusuf/viewer.js` validate `head`, `angle`, and `time` together with `area`, retain the defaults for absent parameters, and normalize angle inputs before converting them to radians. Check the existing front, profile, rear, grip, and banner URLs and confirm that unsupported values leave automatic rotation and visitor controls working. Keep the verification manual as specified in `product/plans/complete/three-js-janissary-soldier-demo.md`.


* Keep the default viewpoint at Yusuf's waist-to-chest height when the frame resizes.

Existing Issue: The initial positive tilt in `demo/yusuf/viewer.js` and distance-based eye height in `demo/yusuf/studio.js` put the camera above the neck at 1280 × 740 and above the headdress at 240 × 1080. Severity: 4/10

Existing Risk: 4/10 - Portrait resizing changes the viewpoint before the visitor requests a tilt and departs from the reference comparison's starting perspective.

Proposal Risk: 2/10 - A lower starting eye position can hide part of the floor or bring the banner close to a frame edge if fit margins are calculated for the old angle.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "set the opening camera to the planned waist-to-chest height". In `demo/yusuf/studio.js` and `demo/yusuf/viewer.js`, choose the starting eye height relative to the Blender figure and calculate framing around that view while preserving the visitor's chosen tilt on resize. Use `demo/yusuf/source/uniform.py` for the body's height landmarks. Compare landscape and narrow portrait captures at startup, then verify both tilt limits and the fixed three-quarter starting angle manually.


* Match the front opening of the kaftan to the source views.

Existing Issue: `lower_body` builds the kaftan as a closed volume with an arched notch at the hem, while the original front and angled views show two separate bound front edges running down from the sash. Severity: 4/10

Existing Risk: 4/10 - The front and angled silhouettes remain visibly different from the original costume even after palette and material adjustments.

Proposal Risk: 2/10 - The revised edges can expose missing lining or intersect the trousers, which the round-trip model inspection can catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "model the source kaftan's two bound front edges". Update `lower_body` in `demo/yusuf/source/uniform.py` to carry the visible opening and its binding from the sash to the hem. Use the original views in `agent-images/yusuf/` and the discrepancy in `product/screenshots/2653/reference-comparison.png` to judge the shape. Inspect the lining, trouser clearance, and rear seam in the rebuilt GLB before refreshing the comparison. Keep the delivery checks in `scripts/demo-yusuf.test.mjs` passing.


* Preserve the deliverable when generating a plain Blender study.

Existing Issue: `build.py` gives `--plain` the production `demo/yusuf/yusuf.glb` output path, so asking for a plain study can replace the finished model with a clay export. Severity: 5/10

Existing Risk: 5/10 - A contributor reviewing the sculpt can serve or commit the clay model over the textured deliverable by omitting a separate output argument.

Proposal Risk: 2/10 - An explicit output path can still replace the production file if the author deliberately points to it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "protect the shipped GLB from plain Blender previews". In `demo/yusuf/source/build.py`, require an explicit scratch output for a plain GLB or make a plain stills request render only the stills. Preserve the default output of the normal production rebuild. Verify the plain study and normal build from scratch paths and compare the shipped file's hash before and after the plain invocation. Keep CI limited to the existing static deliverable checks.


* Route failed embedded texture loads through the viewer's asset fallback.

Existing Issue: The vendored GLTFLoader resolves failed embedded texture decodes to null, so `start` can hide the loading message and present a partially loaded model. Severity: 4/10

Existing Risk: 4/10 - A damaged texture can silently remove the banner's motif or other defining materials while the page looks ready.

Proposal Risk: 2/10 - Treating all required embedded textures as part of a successful load makes decode failures visible but can withhold a partially usable figure on a browser with a broken image codec.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "surface required embedded texture decode failures". In `demo/yusuf/viewer.js`, observe failed resource decoding through a dedicated Three.js loading manager, trace the behavior of `loadTextureImage` in `demo/yusuf/vendor/addons/loaders/GLTFLoader.js`, and reject a required texture failure before showing the scene. Keep the vendored loader intact. Manually load an isolated copy with a damaged embedded image and check the existing load-failure message, then confirm the checked-in GLB, blocked model request, and disabled WebGL paths.


* Make the stated byte-for-byte Blender rebuild reproducible from the pull request.

Existing Issue: The description claims byte-for-byte output from Blender 5.3.1 without giving the concrete entry point, export arguments, scratch destination, or hash comparison needed to repeat the claim. Severity: 4/10

Existing Risk: 4/10 - A reviewer can inspect a visually similar export without establishing that it came from the committed source or matches the published asset.

Proposal Risk: 2/10 - Rebuild bytes may still differ across Blender builds or platforms, which the stated environment and retained comparison output would make apparent.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "document and verify the exact repeatable Blender rebuild". Add the specific `demo/yusuf/source/build.py` production invocation and Blender build identity to the PR's verification instructions, using the factory-startup and scratch locations from `product/plans/complete/three-js-janissary-soldier-demo.md`. Record the decisive modeling and export choices, including the PNG-backed GLB and how the banner materials move with the mesh. Rebuild to a scratch file and report the hash comparison with `demo/yusuf/yusuf.glb`, narrowing the claim to the environment actually verified.


* Anchor the pull request examples, captures, and verification steps to the implementation.

Existing Issue: The three behavior examples, four image captions, turntable recording, and nine Do/Expect cases describe outcomes without source or test assertion anchors for those outcomes. Severity: 4/10

Existing Risk: 4/10 - Later changes can invalidate a walkthrough or capture without giving the reviewer a path from the claim to the affected code.

Proposal Risk: 2/10 - Anchors can drift when code moves, which checking links against the published revision would expose.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "add implementation anchors to the PR examples, evidence and verification". Link loading, WebGL failure, and file handling to `demo/yusuf/index.html`, `demo/yusuf/viewer.js`, and the exact-text assertions in `scripts/demo-yusuf.test.mjs`. Link rotation, input, resize, pause and loop checks to `demo/yusuf/view-controls.js`, `demo/yusuf/studio.js`, `demo/yusuf/viewer.js`, and `demo/yusuf/source/rig.py`. Link the embedding claim to `web/src/plugins/page/PageTab.tsx`. Keep each named image and recording in `product/screenshots/2653/` paired with the source path or assertion that establishes what it shows, and record the inspection parameters for the comparisons, including independent head angles. Check every Do/Expect pair and example against the anchored revision.


* Add the right-side turnaround view the plan calls for.

Existing Issue: The center panel of `demo/yusuf/reference/turnaround.jpg` shows Yusuf's left side, identified by the exposed axe on his left hip, while the plan calls for a true profile of his right side. Severity: 3/10

Existing Risk: 4/10 - A later sculpting pass can use the wrong side as evidence for asymmetrical costume and equipment details.

Proposal Risk: 2/10 - A corrected generation can still alter minor proportions, which comparing it with the original views will expose.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "supply Yusuf's planned right-side orthographic reference". Correct the side panel in `demo/yusuf/reference/turnaround.jpg` using `agent-images/yusuf/` as the authority for which hand, staff, and hip carry each detail. Preserve the front and rear references, the plan's size limits, and the recorded inputs and tool terms in `demo/yusuf/reference/provenance.md`. Verify the profile orientation against the character's own right rather than the direction in which the face points on the page.


* Deliver the planned contact occlusion on the costume and grip.

Existing Issue: The Blender build emits color and normal detail without an occlusion bake or equivalent asset-level treatment for the folds and grip, while the extra contact-shadow geometry affects only the floor. Severity: 4/10

Existing Risk: 4/10 - The floor reads as grounded while the hand-to-staff and layered costume contacts lose depth under the room fill.

Proposal Risk: 2/10 - Baked occlusion can paint dark patches into moving joints if it spans surfaces whose separation changes through the idle.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "add soft contact occlusion at Yusuf's costume overlaps and grip". In `demo/yusuf/source/materials.py` and `demo/yusuf/source/build.py`, author soft contact shading for the overlapping cloth and hands, with Blender export support for an occlusion channel or an equivalent surface treatment. Check the grip and garment contacts from both sides at rest and through the staff rock. Keep the broad floor contact behavior in `demo/yusuf/studio.js` and the GLB size checks in `scripts/demo-yusuf.test.mjs`.


* Validate the actual runtime modules and model URL in the static delivery test.

Existing Issue: The static delivery assertion resolves handwritten import strings but omits the add-ons' transitive imports and the URL actually passed to `GLTFLoader` in `start`. Severity: 4/10

Existing Risk: 4/10 - The structural test can pass when a vendor helper is missing or when a model rename leaves the configured load path broken.

Proposal Risk: 2/10 - A narrowly scoped asset scan can still need updating when the viewer adopts a new resource declaration form.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "test the Yusuf viewer's complete static resource graph". Extend `scripts/demo-yusuf.test.mjs` to follow the actual relative and import-map module graph from `demo/yusuf/index.html`, including `demo/yusuf/vendor/addons/`, and source the model path from the declaration used by `demo/yusuf/viewer.js`. Assert local existing files and the absence of external runtime targets. Verify that the checks catch a missing add-on helper and a broken model reference in isolated fixtures, while retaining the existing title and budget checks.


* Validate the GLB payload against the viewer's configured loader.

Existing Issue: The GLB test can accept an invalid binary chunk or a required Draco asset with decoder files present even though the viewer never attaches a Draco loader. Severity: 4/10

Existing Risk: 4/10 - A later model rebuild can pass the deliverable test and still fail to load for every visitor.

Proposal Risk: 2/10 - Structural validation still cannot detect every rendering or decoding defect, which the manual delivery check covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "validate GLB binary chunks and configured extension support". In `scripts/demo-yusuf.test.mjs`, verify the BIN chunk type and declared bounds and ensure embedded buffer and image views fit within it. Make the required-extension check reflect the `GLTFLoader` configuration in `demo/yusuf/viewer.js`. Reject Draco unless the viewer explicitly enables it and the decoder assets exist. Exercise a malformed BIN chunk and a required but unconfigured extension with structural fixtures, and retain the existing size and self-containment assertions.


* Pin the vendored renderer's release integrity alongside its version.

Existing Issue: The Three.js executable modules live outside the npm lockfile and ESLint coverage, while the shipped version test asserts only a revision string and an MIT heading. Severity: 4/10

Existing Risk: 5/10 - A future replacement of a vendored executable can drift from the approved release without a change that the current revision test catches.

Proposal Risk: 2/10 - Updating a manifest and its files together still depends on a reviewer independently checking the upstream archive.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2653 "verify provenance and integrity for the vendored Three.js files". In `demo/yusuf/vendor/`, record the package version, registry archive integrity, and source paths and digests for the license, both builds, RoomEnvironment, GLTFLoader, BufferGeometryUtils, and SkeletonUtils. The files currently match the integrity-verified npm release byte for byte. In `scripts/demo-yusuf.test.mjs`, verify the manifest against the shipped file set before importing vendor code, and confirm an altered file fails without any network request. Document the existing package blocklist check as part of an intentional future vendor refresh, keeping the viewer install-free.
