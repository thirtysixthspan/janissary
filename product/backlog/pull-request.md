<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep the whole figure inside the camera's far plane in the very narrow panels the plan requires.

Existing Issue: At a 32-pixel-wide viewport the framing distance grows to about 87 units while the camera's far plane stays at 60, so the figure is entirely clipped and the page shows an empty studio, even though the plan's resize check names a 32 × 900 frame. Severity: 5/10

Existing Risk: 5/10 - The narrowest viewport the plan calls out renders nothing, and a visitor cannot tell a clipping bug from a failed model load.

Proposal Risk: 1/10 - Deriving the far plane from the fitted distance removes the failure entirely; it can only come back if a later framing change stops updating it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "keep the figure inside the camera's far plane in narrow panels". In demo/yusuf/src/framing.js the fit distance is computed in Framing.fit and applied in Framing.apply, while demo/yusuf/src/scene.js creates the PerspectiveCamera with a fixed far of 60. Make the far plane follow the framing distance, for example by setting camera.far from the distance plus a margin for the figure's depth inside Framing.apply before updateProjectionMatrix, or by sizing it from the maximum expected aspect. Keep the near plane at 0.1 so the face close-up modes still render. Verify at 1280 × 740, 360 × 760 and 32 × 900 that the figure is visible at both tilt limits and through a full turn; no automated test covers rendering, so this needs the manual browser check the plan defers to.


* Keep the camera above the turntable floor at the lower tilt limit in portrait and narrow viewports.

Existing Issue: The tilt limit is a fixed -14 degrees, but the framing distance grows as the viewport narrows, so at 360 × 760 the distance is about 6.5 units and the camera's height at the lower limit is roughly -0.3 metres, below the floor; at 1280 × 740 it sits at about 0.31 metres, below the knee. Severity: 5/10

Existing Risk: 4/10 - Tilting fully down in a portrait panel puts the camera under the floor, so the promised knee-height limit is not what ships and the figure is seen from beneath the floor plane.

Proposal Risk: 1/10 - Clamping the applied elevation by the fitted distance keeps the camera above the floor at any aspect; the only residual is that the stored tilt may differ from the applied one in extreme panels, so the stored value must be left untouched.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "keep the camera above the floor at the lower tilt limit". In demo/yusuf/src/framing.js, before setting camera.position, derive a lower elevation bound from the current distance and a floor clearance, for example Math.asin((clearance - targetY) / distance), and apply it only to the elevation used for the camera without overwriting tilt.elevation, so the chosen tilt is preserved when the viewport widens again; alternatively pass the distance into a clamp in demo/yusuf/src/tilt.js. Keep the upper 40-degree limit. Verify at 1280 × 740, 360 × 760 and 32 × 900 after dragging down to the limit that the camera stays above the floor and the figure stays framed, and that resizing back restores the chosen tilt. The plan's resize check covers this manually.


* Give the model the art-directed material detail the plan requires instead of twenty-two flat colours.

Existing Issue: Every one of the GLB's 22 materials is a single flat Principled colour with no image, normal or occlusion map - the file embeds no images at all - so wool, silk, felt, leather, wood, brass, steel and skin all shade the same smooth way, and the shipped screenshots show the crimson sash reading pink under the warm key light. Severity: 7/10

Existing Risk: 6/10 - The figure reads as a toy rather than the high-fidelity Janissary the plan is built around, and adding the detail later means redoing UVs, materials, export settings and the size budget together.

Proposal Risk: 3/10 - Baked maps cost model size and need clean UV seams, but the model is 1.9 MB against a 12 MB budget, so there is room; a hurried bake could still ship tiling seams or baked-in shadows.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "bake and ship material detail for the Yusuf model". In demo/yusuf/source/yusuf_materials.py build procedural node graphs per family (noise, wave and voronoi for wool twill, silk weave, felt nap, leather grain, wood grain, brass patina, brushed steel, skin pores and the burn), and in demo/yusuf/source/yusuf_mesh.py add UV unwrapping for the generated meshes. Then in demo/yusuf/source/build.py run a Cycles bake of base colour, roughness, normal and ambient occlusion into images packed in the GLB before export, tune the Principled sheen so the crimson sash stays crimson, and re-export demo/yusuf/yusuf.glb. Stay within requirement 4's 12 MB model and 15 MB page budgets and keep scripts/demo-yusuf.test.mjs passing with npx vitest run --project server scripts/demo-yusuf.test.mjs. Compare front, profile and rear renders against agent-images/yusuf/*.png.


* Rebuild the figure's forms so they read as sculpted surfaces instead of intersecting primitives.

Existing Issue: The head, hands and costume are collections of separate spheres and tubes joined without merging - the close-up screenshot shows the cheek, brow and nose masses poking through one another with tube seams at the mustache, beard and cuffs, and the axe blade is a bent tube outline - while the plan forbids forms assembled from bare primitives, visible seams and intersecting parts, and the unused subsurf helper shows the smoothing pass was available and never used. Severity: 6/10

Existing Risk: 5/10 - Intersections and hard seams are exactly what the plan's close-up quality checks look for, and they also make any texture bake map badly across the discontinuities.

Proposal Risk: 3/10 - A merge pass can lose the small details and disturb weights, so it needs a before/after render and a weight check; weighting still happens after modifiers in the current build order, which limits the damage.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "merge the figure into continuous sculpted surfaces". In demo/yusuf/source/yusuf_mesh.py add a merge helper using boolean union or voxel remesh plus a subdivision pass (the file already defines an unused subsurf helper), and use it in demo/yusuf/source/yusuf_body.py for the head masses (skull, jaw, cheeks, brow, nose), the hands and the sleeve-to-cuff joins, and in demo/yusuf/source/yusuf_gear.py make the axe blade a solid shape rather than a tube outline. Keep the build order in demo/yusuf/source/build.py so weights are applied after modifiers, re-check the 12 MB budget, and compare front, profile and rear renders with the three Yusuf views.


* Match the figure's proportions and costume silhouette to the three Yusuf views the plan makes the fidelity authority.

Existing Issue: Compared with agent-images/yusuf/south-generated.png the shipped figure has a narrower torso and shoulders, longer thinner legs, small boots and a thin sash band instead of the doubled knot with hanging tails, and the kaşıklık is a thin rod rather than a wide brass holder, so the character is recognisable but his proportions are not the views'. Severity: 6/10

Existing Risk: 5/10 - The plan's acceptance for the whole modelling effort is that he reads as the same character from all three views, so these proportions leave the main fidelity promise unmet.

Proposal Risk: 3/10 - Adjusting profiles can overshoot into a squat figure and every change moves the rig and weights, so each pass needs the overlay comparison and an idle-loop recheck.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "align the figure's proportions with the three Yusuf views". demo/yusuf/source/build.py already renders orthographic front, right and rear stills in render(), so extend that to composite each render over agent-images/yusuf/south-generated.png, south-east-generated.png and south-west-generated.png, then adjust the kaftan and torso profile, shoulder fills, leg and boot volumes, börk profile, kaşıklık and sash knots in demo/yusuf/source/yusuf_body.py until the silhouettes line up. Rebuild, check that the idle loop still clears the staff and headdress, and record the pass-by-pass changes in the pull request.


* Put the boot soles, heels and buckles back on the boots instead of leaving them at the origin.

Existing Issue: apply_transforms_and_modifiers in demo/yusuf/source/build.py bakes each object's matrix into its mesh data but then replaces the mesh with an evaluated depsgraph copy captured before that bake, so every beveled part loses its placement: the exported GLB's boot-sole primitive is centred on x = 0 with a bottom at y = -0.025, and a brass buckle sits at the origin, while the boots themselves have no soles. Severity: 4/10

Existing Risk: 3/10 - The boots are missing their soles and heels and two small boxes sit under the figure's centre, which reads as a rendering glitch and hides the studded-boot detail the plan lists.

Proposal Risk: 1/10 - Refreshing the depsgraph or applying the modifiers through the operator fixes the placement deterministically; the rebuild changes the committed GLB, so it needs a re-export and a visual check.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "keep beveled parts at their placed positions in the Yusuf build". In demo/yusuf/source/build.py, after ob.data.transform(ob.matrix_world) and resetting the matrix, force bpy.context.view_layer.update() or call depsgraph.update() before ob.evaluated_get(depsgraph), or replace the manual evaluation with bpy.ops.object.modifier_apply on each object. Rebuild demo/yusuf/yusuf.glb and confirm in the GLB that the boot-sole, boot-heel and brass buckle accessors span the boot x positions rather than the origin. Check the front and rear renders and keep the rest of the model unchanged.


* Make the idle's eye lead actually move the eyes by weighting them to the eye bones the rig animates.

Existing Issue: yusuf_rig.animate keys eye.L and eye.R with a 0.09-radian lead rotation, but every eye-white, iris and glint vertex is weighted to head only (verified in the exported GLB's JOINTS_0 and WEIGHTS_0), so the promised eyes-leading-the-turn is invisible, and the neck bone the same animation keys has no weighted geometry either. Severity: 3/10

Existing Risk: 2/10 - A promised idle detail silently does nothing, so reviewers and future maintainers trust an animation that has no effect.

Proposal Risk: 1/10 - Re-weighting the eye meshes is small; the only care is choosing the bone axis so the existing quaternion swings the gaze horizontally rather than rolling it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "weight the eyes and neck to the bones the idle animates". In demo/yusuf/source/yusuf_body.py weight eye-white, eye-iris and eye-glint to eye.L and eye.R with the eye bone at the eye centre, and give the neck tube partial neck weights. In demo/yusuf/source/yusuf_rig.py confirm the keyed quaternion axis produces a horizontal glance on those bones, adjusting the axis or the bone roll if it rolls instead. Re-export demo/yusuf/yusuf.glb, verify the eye primitives' JOINTS_0 reference the eye joints, and inspect front and three-quarter close-ups at both glance extremes.


* Include the comparison stills, rear view, loop recording and rebuild hashes the plan requires, alongside the refinement story.

Existing Issue: The pull request ships six page screenshots but none of the front, profile and rear comparison renders against the three Yusuf views, no browser recording of the 20-second loop, no Blender version and build hash or rebuild SHA-256 results, and the description never describes the changes between refinement passes or the capture angle, head angle and animation phase, all of which requirement 31 and the plan's Verification section require. Severity: 4/10

Existing Risk: 3/10 - Reviewers cannot tell whether the likeness and rebuild claims were ever checked, and the scripts-as-source-of-truth promise stays unverified.

Proposal Risk: 1/10 - These are captures and recorded facts, so the only risk is that the recorded hash differs from the shipped GLB, which the rebuild itself would reveal.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "add the plan's required verification artifacts to the pull request". Run the documented Blender command to rebuild into temp/, record Blender 5.3.1's build hash, the export arguments and both SHA-256 values, render the front, right and rear comparison sheet over the three views, record a short browser loop, and add a Refinement section to the description covering the pass-by-pass changes and each comparison's capture angle, head angle and animation phase. Commit the stills and recording under product/screenshots/2670/ beside the existing ones, and do not change source code.


* Freeze the turntable while an inspection capture URL is active so its angle is actually repeatable.

Existing Issue: demo/yusuf/src/main.js applies the requested az, tilt and time and pauses the animation clip, but the Turntable keeps its normal speed, so the figure starts turning away from the requested angle on the first frame and a capture taken by tooling is already several degrees off, though the description calls these repeatable captures. Severity: 3/10

Existing Risk: 2/10 - The screenshots the plan uses for comparison cannot be reproduced from their URLs, and the close-up modes drift while framing.

Proposal Risk: 1/10 - Holding the turntable until the next drag or arrow press is a one-flag change; the only question is whether an arrow press should resume the ordinary turn, which the existing hold path already handles.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "hold the inspection view still until the visitor takes over". In demo/yusuf/src/main.js's inspection branch, stop the turntable, for example by setting turntable.speed = 0 and turntable.resumeAt = Infinity, or add a paused flag checked by Turntable.update in demo/yusuf/src/turntable.js, so the requested az holds. Let the existing drag and press hold path clear the pause when the visitor interacts, and leave readInspection's validation unchanged. Verify ?az=0&tilt=0&t=0, ?az=90&tilt=0&t=0, ?az=180&tilt=0&t=0 and ?az=0&tilt=0&t=0&close=face stay fixed, and that ?az=abc still opens the ordinary rotating view with working controls.


* End a held arrow's rotation when the WebGL context is lost or the page loses focus.

Existing Issue: demo/yusuf/src/main.js calls input.cancel() on webglcontextlost, but ViewInput.cancel() clears only the drag and tilt-key state while Turntable.arrow keeps its direction, and the frame loop calls turntable.update regardless of the input's enabled state, so the figure keeps turning behind the WebGL failure message and after restore until keyup, and a held arrow also survives the tab being hidden. Severity: 3/10

Existing Risk: 2/10 - The promised context-loss-ends-input behavior is not true, and the turntable can end up at an angle the visitor never chose.

Proposal Risk: 1/10 - Clearing the turntable's arrow state in cancel() is small; the only residual is that a still-held key will not resume turning until it is released and pressed again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "clear held turn input when the context is lost". In demo/yusuf/src/input.js make cancel() also clear the turntable's held direction and re-arm its resume delay, for example turntable.arrow = 0 followed by turntable.hold(this.now()), and in demo/yusuf/src/main.js either skip turntable.update while isEnabled() is false or also call cancel() from a visibilitychange or blur handler, so no held key keeps turning the figure while the failure message shows or after the tab returns. Keep keyup's release path working, and verify by losing the context during a held ArrowLeft and restoring it.


* Anchor each behavior example, screenshot caption and verification step in the description to the code path or test that proves it.

Existing Issue: The description's Behavior examples transcript, its six Screenshots captions and every Do/Expect line under How to verify state expected outcomes without naming the code path, line or test assertion that proves them, so a reviewer cannot check the claims against the branch. Severity: 2/10

Existing Risk: 2/10 - Several claims, such as knee-height tilt, never under the floor and 32-pixel framing, are already false, and with no anchors readers cannot tell which ones are verified.

Proposal Risk: 1/10 - Adding anchors is a description-only edit; the residual is that an anchor may point at code that later moves, which path-only references already accept.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "anchor the description's claims to code or tests". Edit each Behavior example, Screenshot caption and How to verify step to name its evidence, for example demo/yusuf/src/turntable.js for turn and resume timing, demo/yusuf/src/tilt.js for the tilt limits, demo/yusuf/src/framing.js for reframing, demo/yusuf/src/status.js for the exact messages, and scripts/demo-yusuf.test.mjs for the delivery and GLB checks; where no test exists, say the plan defers the check to manual browser verification. Do not change the claimed behavior or any source code - anchoring only.


* State in the description which image-generation tools were available, as the plan's reference requirement asks.

Existing Issue: The plan's generated-imagery requirement says the pull request reports which generation tools were available when no generated references or textures are used, and the description never says, and it carries no provenance note because no generated asset was committed. Severity: 2/10

Existing Risk: 2/10 - A reader cannot tell whether the all-Blender material set was a deliberate no-tools fallback or an unfinished generation pass.

Proposal Risk: 1/10 - One sentence in the description settles it; nothing in the build changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "report the available generation tools in the description". Add one sentence to the pull request description saying which image-generation tools, if any, were available for this build and that the three Yusuf views were therefore the whole reference set with all materials coming from Blender. If any generated asset was in fact used, commit it under demo/yusuf/reference/ with the plan's provenance note (generator, model, prompt, inputs, date, use and terms); otherwise no files change.


* Point the deliverable test's header comment at the plan's new location under product/plans/complete/.

Existing Issue: scripts/demo-yusuf.test.mjs cites product/plans/ready/three-js-janissary-soldier-demo.md, but this pull request moves that plan to product/plans/complete/, so the comment points at a path that no longer exists. Severity: 2/10

Existing Risk: 2/10 - A reader following the comment finds no plan and loses the requirements-to-test mapping the header exists to give.

Proposal Risk: 1/10 - Updating the path is exact and small; it can only go stale again if the plan moves, which is a known convention.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2670 "fix the deliverable test's plan path". In scripts/demo-yusuf.test.mjs replace the ready path in the header comment with product/plans/complete/three-js-janissary-soldier-demo.md. No test behavior changes, and npx vitest run --project server scripts/demo-yusuf.test.mjs stays green.
