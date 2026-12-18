<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the build's overlap check cover the sampled idle frames and the banner's breeze clearance, which the pull request description says the build-time check covered.

Existing Issue: The description says a build-time BVH check found no intersecting parts at rest or at seven sampled idle frames, and that the banner stays at least 3.7 cm from the figure and 0.77 m above the floor over a full cycle, but the committed build runs its overlap check once, at frame 0, and nothing in it measures the banner's clearance (the sweep helper written for that is never called). Severity: 4/10

Existing Risk: 4/10 - A later change to the pose, idle, or banner that pushes a glance into the collar or the cloth into an arm still rebuilds with "issues 0", and a verifier who trusts the description and How-to-verify step 18 takes that line as proof the whole cycle is clear.

Proposal Risk: 2/10 - The build then reports overlaps at the sampled frames and the banner's measured clearance, but times between samples stay unchecked, so a brief contact between them can still slip through.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "make the build's overlap check cover the sampled idle frames and the banner's breeze clearance that the description claims". In demo/janus/source/checks.py, have report run its overlap pass at rest and at the idle extremes that demo/janus/source/rig.py produces: the middle of the left and right glance holds in look, and the staff-rock extremes of staff_tilt at 2.5, 7.5, 12.5, and 17.5 seconds, converted to frames with rig.FPS. For each, call bpy.context.scene.frame_set, rebuild the trees through the evaluated depsgraph as _tree already does, and print that frame's overlapping pairs. Add a banner clearance pass: for times sampled across banner.PARAMS["period"], take banner.shape(t) from demo/janus/source/banner.py, map each (outward, up, normal) point to the Banner object's local axes (outward, normal, up) the way build_banner in demo/janus/source/gear.py does, transform it by the Banner object's matrix_world at the matching frame, and record the smallest distance to every other mesh's tree with BVHTree.find_nearest and the lowest height; print both, and either use banner.sweep_bounds there or delete it. Restore frame_set(0) before report returns, because demo/janus/source/build.py runs export.bake_occlusion next and that bake uses whatever pose the scene is left in. Keep a final total line ending in "issues N" so How-to-verify step 18 still reads. The checks only read the scene, so rebuilding with Blender 5.3.1 as step 18 describes must still produce a yusuf.glb byte-identical to the committed demo/janus/yusuf.glb; that comparison is the only guard for the frame restore, since the plan keeps the Blender scripts out of automated tests. Then update the description's "Clearance is designed in" bullet and step 18 to quote the new output.


* Handle lost release events in the page's input, so an interrupted drag or an arrow key released while Command is held no longer leaves Yusuf turning on his own with the automatic turn paused.

Existing Issue: The page's input controller ends a drag only on that pointer's pointerup or pointercancel and a held arrow only on its keyup, without checking pointer buttons, handling a lost pointer capture, or ending a drag on blur, so when a release never arrives the drag or key stays active. Severity: 3/10

Existing Risk: 4/10 - macOS browsers send no keyup for a key released while Command is down, so a visitor who holds Right Arrow and presses a Command shortcut (a screenshot, say) leaves him spinning at 90° a second, and a drag interrupted by a focus change before its release can keep turning and tilting him with every bare mouse move; either way the automatic turn stays paused until the visitor happens to repeat the input.

Proposal Risk: 1/10 - Input then resets when a release is lost or focus leaves the page, at worst ending a real drag early, which the visitor fixes by pressing again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "end drags and held arrow keys whose release events are lost in the demo's input controls". In demo/janus/js/controls.js, add a lostpointercapture listener on the canvas that ends the matching drag the way onPointerUp does; in onPointerMove, end a mouse drag instead of applying its delta when event.buttons is 0; make onBlur end any drag (removing the is-dragging class) as well as clearing held keys; and clear held on the Meta key's keyup, because macOS suppresses keyup for other keys while Command is down. Call touch() on each of these resets so the automatic turn eases back about 3 seconds later, as the plan's requirement 35 and the "Turning and tilting by hand" section of product/specs/janissary-demo.md describe. The plan excludes automated tests of the page's input code, so verify by hand with the page served as How to verify's setup describes: hold Right Arrow, press and release Command, release the arrow, and confirm he stops and the turn resumes; start a drag, switch to another app before releasing, come back, and confirm that moving the mouse without a button does nothing. How-to-verify steps 6, 7, 9, and 12 must still behave as written.


* Anchor the pull request description's behaviour examples, screenshot captions, and How-to-verify expectations to the code paths and test assertions that prove them.

Existing Issue: None of the description's five behaviour examples, three failure-path lines, five screenshot captions, or eighteen How-to-verify Expect lines names the module, function, or test assertion that produces it, so no claim in them can be checked against the code without re-deriving where it comes from. Severity: 3/10

Existing Risk: 3/10 - A later change to a constant such as the resume delay, the key turn rate, or the tilt limits leaves the description's steps silently wrong, and a reviewer has no pointer to the line that would show it.

Proposal Risk: 1/10 - Anchors can still go stale when code moves, but each claim then names where to look, so a mismatch is found by reading one function.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "anchor the description's behaviour examples, screenshots, and How-to-verify steps to code and tests". Edit only the pull request body. Give each behaviour example and Expect line the code path that produces it: the title, canvas name, and canvas description to demo/janus/index.html and the scripts/demo-janus.test.mjs test "titles the tab and names the canvas"; the loading line and its removal to the status element in demo/janus/index.html and the onReady callback in demo/janus/js/boot.js; the WebGL and load-failure lines to hasWebGL2, the file: protocol check, and the import catch in boot.js, to the createStage and loadFigure catches in start in demo/janus/js/main.js, and to the test "carries the loading line and both failure messages exactly"; the 20-second turn and its direction to PERIOD and TURN_RATE in main.js; breathing, glances, eye lead, and staff rock to breath, look, eye_offset, and staff_tilt in demo/janus/source/rig.py; the breeze to createShape in demo/janus/js/banner.js; the key turn rate, the single-press nudge, the drag scale, and the 3-second resume to the constants and update in demo/janus/js/controls.js; the tilt limits and reframing to KNEE_HEIGHT, MAX_TILT, clampTilt, and apply in demo/janus/js/framing.js and the ResizeObserver in main.js; the return from a background tab to the THREE.Timer connect call and MAX_STEP in main.js; same-origin loading and the size budget to the "demo/janus static delivery" and "the model" tests; and the rebuild step to main in demo/janus/source/build.py and report in demo/janus/source/checks.py. For each screenshot, name the authoring URL parameters from demo/janus/js/authoring.js (yaw, t, tilt, zoom, focus) or the failure it was captured from. Name functions and constants, not line numbers. There are no code changes, so no test is affected.


* Describe the new demo area in the repository guide's project structure, as the architecture principles require when a change adds a top-level area.

Existing Issue: The pull request adds a top-level demo/ directory holding a static page, a vendored third-party library, Blender build scripts, and a built binary model, with ESLint rules of its own, but the "Project structure" list in AGENTS.md, which ai/guidelines/architecture-principles.md says to update in the same change as the architecture, doesn't mention it. Severity: 3/10

Existing Risk: 3/10 - Agents orienting from AGENTS.md meet demo/ with no word that vendor/ is unmodified upstream code, that source/ is Blender Python run outside the Node toolchain, or that yusuf.glb is a build output, and may edit the vendored files, try to lint or restyle the Python, or hand-patch the model.

Proposal Risk: 1/10 - The new line can go stale like any other in the list, but it stops agents from guessing what the tree is.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "add the demo/ tree to the AGENTS.md project structure". In the "Project structure" list in AGENTS.md, add one bullet for demo/ in the list's existing style: demo/janus/ is a standalone Three.js page served as static files (see product/specs/janissary-demo.md); demo/janus/vendor/ holds Three.js vendored unchanged from npm, is never edited, and is ignored by ESLint; demo/janus/source/ holds the Blender Python scripts that rebuild demo/janus/yusuf.glb headlessly and are neither linted nor run by check-diff or CI; and yusuf.glb is a build output that is regenerated, never edited. Keep CLAUDE.md as its one-line @AGENTS.md include. There are no code changes, and scripts/demo-janus.test.mjs is unaffected.


* Remove the Blender build scripts' unused helpers and constants, and correct the docstrings that still describe abandoned modelling and texture approaches.

Existing Issue: The committed Blender sources carry over twenty functions and constants that no build path reaches, left from approaches the refinement passes dropped, beside docstrings that describe those approaches rather than the code: meshkit.py says surfaces are built as metaball unions voxel-remeshed into one skin, texkit.py says colours are converted to linear when stored while texkit.image writes sRGB values into an sRGB byte image, and build.py's usage line omits the --no-export flag its parser accepts. Severity: 3/10

Existing Risk: 3/10 - The scripts are the model's source of truth and are reviewed as text, so a maintainer who follows the docstrings or reuses the never-run metaball, sweep, or intersect helpers builds on code no build has exercised, and dead constants such as KNEE, HIP, and CROWN look like live proportions that changing would move.

Proposal Risk: 1/10 - Deleting unreachable code can't change the build output, and a byte-identical rebuild proves it, though a helper someone was calling by hand from a Blender session would be gone.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "remove unused helpers and correct stale docstrings in the demo's Blender scripts". Delete ring_grid, parallel_frames, sweep, resample, metaball_union, remesh, look_rotation, set_vertices, and assign_material from demo/janus/source/meshkit.py; CROWN, CHIN, HEAD_CENTRE, NECK_BASE, FINIAL_BASE, KNEE, HIP, FOREARM_RISE, forearm_direction, and basis_matrix from demo/janus/source/pose.py, keeping the module docstring's prose on proportions; fringe from demo/janus/source/texkit.py, since the banner's fringe is drawn by _fringe in demo/janus/source/banner_art.py; Volume.intersect and Volume.displace from demo/janus/source/sdf.py; and tile from demo/janus/source/materials.py; then drop any mathutils import that only the deleted code used. Before each deletion, confirm with git grep across demo/janus/source/ that nothing calls it by any name. Rewrite the meshkit.py docstring to say its helpers build quad grids (lofts and lathes) and plain meshes while organic forms come from sdf.py; rewrite the texkit.py docstring to say colours are authored and stored as sRGB byte images, with srgb_to_linear used only for shader inputs such as sheen tints; and add --no-export to the usage line in demo/janus/source/build.py. Leave banner.sweep_bounds to the work that decides whether the build checks use it. Rebuild with Blender 5.3.1 as How-to-verify step 18 describes and confirm the rebuilt yusuf.glb is byte-identical to the committed demo/janus/yusuf.glb; the plan keeps these scripts out of automated tests, so that comparison is the regression check, and scripts/demo-janus.test.mjs is unaffected.


* Correct the new demo spec's cursor statement and document the page's URL-only authoring modes, so the spec describes what the page does.

Existing Issue: The new spec says the pointer shows a grab cursor over the figure, while the grab cursor and dragging cover the whole full-window canvas, and it never mentions the yaw, t, tilt, zoom, and focus URL parameters that hold the turntable and ignore turning input, freeze the idle and breeze, set the starting tilt, or move the camera in, although the specs are the authority when behaviour is ambiguous. Severity: 2/10

Existing Risk: 3/10 - A later change made to match the spec could narrow dragging or the cursor to the figure's silhouette, and someone who opens a shared link carrying ?yaw= or ?t= meets a page that won't turn or move, with nothing in the spec to explain it.

Proposal Risk: 1/10 - The spec then states behaviour the page already has, so it drifts again only if the page changes without it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "correct the cursor scope and document the authoring URL parameters in the Janissary demo spec". In product/specs/janissary-demo.md, change "a grab cursor over the figure" to say the cursor shows grab anywhere over the page and grabbing while dragging, and that a drag can start anywhere, matching the #stage rules in demo/janus/style.css and the canvas listeners in demo/janus/js/controls.js. Add a short section on authoring stills, reachable only by typing the URL and never linked or named on the page: yaw (degrees; holds the turntable at that angle and ignores turning input), t (seconds; freezes the idle and the breeze at that time), tilt (degrees; sets the starting camera elevation within the usual limits), and zoom with focus (moves the camera toward a height on the axis for close-ups), with missing or invalid values giving the normal page, as readAuthoring in demo/janus/js/authoring.js and start in demo/janus/js/main.js implement them. Leave the rest of the spec unchanged. There are no code changes, so no test is affected.


* Correct the pull request description's claim that the build and page copies of the banner breeze can't drift.

Existing Issue: The description says the breeze formulas in the build and the page can't drift because the parameters travel in the banner node's glTF extras, but the formula is written twice, in Python and JavaScript, and the gust factor, the small ripple's phase, and the drape term's frequencies, wavelength, and phase are literals in both copies rather than exported parameters. Severity: 2/10

Existing Risk: 2/10 - A maintainer who trusts the claim retunes one of those literals, or the formula, in only one file, and the page then animates different cloth from the rest shape the build exported and the description's clearance figures were measured on.

Proposal Risk: 1/10 - The description then says which parts are shared and which must be kept in step by hand, as the build module's own docstring already does.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "correct the description's claim that the banner breeze copies can't drift". Edit only the pull request body: in the "The banner is simulated in the page, not baked" bullet, replace "so the two can't drift" with a sentence saying the parameters travel in the extras, while the formula and a few of its constants (the gust factor, the small ripple's phase, and the drape term) are written in both demo/janus/source/banner.py and createShape in demo/janus/js/banner.js and must be changed together, as banner.py's module docstring says. Don't move those constants into the exported parameters as part of this work: that changes the model's extras, so yusuf.glb would have to be rebuilt and committed again, adding another full-size copy of the binary to history, which the plan's size-budget decision asks to avoid outside a final model. There are no code changes, so no test is affected.


* Correct the pull request description's How-to-verify step 18, whose expected final log line the build never prints last.

Existing Issue: Step 18 says the rebuild log ends with "wrote …/temp/yusuf.glb", but main in build.py prints "done in …s" after export.write_glb prints the wrote line, so the wrote line is never the build's last line. Severity: 2/10

Existing Risk: 2/10 - A verifier who follows the step literally sees a different last line and either reports a false failure or learns to skim the step's other expectations, such as "issues 0" and the byte-identical comparison.

Proposal Risk: 1/10 - The step then matches the script's output, and Blender's own shutdown lines after it are the only thing left to mention.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "correct How-to-verify step 18's expected final log line". Edit only the pull request body: in step 18's Expect line, replace "ends with `wrote …/temp/yusuf.glb`" with a statement that the log shows `wrote …/temp/yusuf.glb` followed by `done in …s`, which write_glb in demo/janus/source/export.py and main in demo/janus/source/build.py print in that order. If report in demo/janus/source/checks.py prints different lines by the time this runs, quote its current output in the same step. There are no code changes, so no test is affected.


* Handle a browser with JavaScript disabled by showing the load-failure line instead of leaving the page on its loading message forever.

Existing Issue: The loading line is static HTML that only the bootstrap script replaces and the page has no noscript fallback, so with JavaScript disabled it shows "Loading 3D viewer…" indefinitely, although boot.js's own comment says every failure ends on a readable message and the plan routes any failure to load the application code to the load-failure line. Severity: 2/10

Existing Risk: 2/10 - A visitor or embedded view with scripts blocked waits on a loading message that will never change, instead of being told the viewer can't load.

Proposal Risk: 1/10 - Script-blocked visitors then see the same load-failure line as every other failure, though a browser too old to parse the bootstrap still stops on the loading line.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2652 "show the load-failure message when JavaScript is disabled". In demo/janus/index.html, add a noscript element in the head holding a style rule that hides #status, and a noscript element in the body beside #status holding a paragraph with the classes status and is-error and the exact text "This demo could not load its 3D viewer.", so the styled backdrop shows that line and nothing else; leave demo/janus/js/boot.js unchanged, since it only runs with scripts on. In scripts/demo-janus.test.mjs, keep the "carries the loading line and both failure messages exactly" test passing and add an assertion in the "page text" block that a noscript element carries the load-failure sentence. Verify by disabling JavaScript for the served page in a desktop browser and confirming that only that line shows over the backdrop, then re-enabling it and confirming How-to-verify step 1 is unchanged.
