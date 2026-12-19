<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's stale test line references by naming the current tests and describe blocks instead of obsolete line ranges.

Existing Issue: The pull request description still cites many test-file line numbers that no longer point at the tests they describe after later commits inserted new tests, so the verification citations for the model, GLB validator, static delivery and extensions, vendored Three.js pin, page text, edge-case suite, and closing test list land in unrelated helpers or other tests. Severity: 4/10

Existing Risk: 4/10 - A reviewer or follow-up agent following the cited lines inspects unrelated test helpers, cannot confirm the claimed coverage, and may distrust or miss the real regression pins.

Proposal Risk: 1/10 - The description matches the test file again; only future line shifts recur unless the citations are converted to stable test titles.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "replace stale test line references in the pull request description". Rewrite the pull request body's scripts/demo-yusuf.test.mjs numeric citations in place, leaving every unrelated sentence, paragraph, title, and code or test file byte-for-byte unchanged. Replace each stale line range in the Setup, How to verify, Edge cases item 12, and closing Blender-verification paragraph with the stable test title or describe-block name that delivers the claim: the model deliverable tests (ships one GLB and keeps the model, page-loadable files, and source tree within budget; ships a valid glTF 2.0 binary with embedded resources; rejects a scratch copy whose BIN chunk length runs past the declared length; rejects a scratch copy with damaged embedded image data; weights the trouser legs to the owning bone across the hip, knee, and ankle; centers each sleeve blend band on the elbow joint), the Yusuf demo GLB validator describe block, the Yusuf demo static delivery describe block, the Yusuf demo vendored Three.js describe block including pins three@0.187.0 with recorded registry metadata and exact vendored digests, and the Yusuf demo page text and accessibility describe block. Re-read the current description with gh pr view 2655 --json body and confirm every scripts/demo-yusuf.test.mjs reference names an existing test or describe block and no stale numeric test range remains; keep the description edit on the work-pull-request-issue route and do not edit source or test files.


* Point the pull request description's screenshot links at the refreshed current captures instead of the pre-vignette-fix images.

Existing Issue: The Screenshots section embeds all five production captures from commit 525dded4b, which predate the vignette fix and show the old dimmed figure extremities rather than the refreshed 1280 by 800 images committed at the current branch head. Severity: 3/10

Existing Risk: 3/10 - Reviewers see outdated screenshots that contradict the corner-only vignette promise and cannot visually confirm the shipped page look from the description.

Proposal Risk: 1/10 - The description displays the current captures; the images must be re-pinned only if they are recaptured again later.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "update the description's screenshot links to the refreshed captures". Update the five image links in the pull request body's Screenshots section (product/screenshots/2655/default-view.png, product/screenshots/2655/front-view.png, product/screenshots/2655/profile-view.png, product/screenshots/2655/rear-view.png, and product/screenshots/2655/visitor-drag.png) from the stale commit-pinned blob URLs at 525dded4b to the current branch head's blobs or a branch-relative URL that resolves to the pull request head, keeping every caption, anchor, and unrelated paragraph unchanged. Confirm each target exists at the pushed head and opens the refreshed 1280 by 800 capture, and leave the screenshot files and code untouched.


* Correct the delivered plan's armature bone count to match the 26-bone skeleton the model actually ships with.

Existing Issue: The canonical plan's sculpted-geometry design decision describes a 23-bone armature that also includes three chained banner bones, while the rig script defines 26 bones and the committed model's single skin has 26 joints. Severity: 2/10

Existing Risk: 2/10 - A reader or future repair trusting the plan's bone count thinks the armature is incomplete or miscounts the banner chain, and the canonical plan disagrees with the shipped model.

Proposal Risk: 1/10 - The plan matches the rig and model; only future rig changes could stale the count again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "correct the plan's 23-bone armature count". Edit the sculpted-geometry, joint-centered skinning, and compact-skeleton design decision in product/plans/complete/three-js-janissary-soldier-demo.md to state the delivered skeleton accurately: 26 bones in total, the 23 root, pelvis, spine, chest, neck, head, eye, shoulder, arm, leg, and staff control bones plus the three chained banner_1, banner_2, and banner_3 bones. Verify the count against bone_definitions in demo/yusuf/source/rig.py and the single skin's 26 joints in demo/yusuf/yusuf.glb, and leave every other plan sentence, code file, spec, test, and model byte untouched.


* Correct the motion and visitor-control specs' timing-unit wording to match the 0.15-second eye lead and 18-degrees-per-second automatic turn.

Existing Issue: The motion spec says the eyes lead the head by about a fifteenth of a second while the animation uses 0.15 seconds, and the visitor-controls spec calls the automatic pace an eighteenth of a turn per second while 18 degrees per second is one twentieth of a turn per second. Severity: 2/10

Existing Risk: 2/10 - Anyone tuning or testing the eye lead or resume pace from the specs uses values off by more than a factor of two and misreads the documented contract.

Proposal Risk: 1/10 - The specs state the implemented quantities again; future timing changes still require prose updates.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "correct the Yusuf demo timing-unit wording in the specs". In product/specs/yusuf-demo-motion.md change the eyes-leading phrase to about 0.15 seconds, and in product/specs/yusuf-demo-visitor-controls.md change eighteenth of a turn per second to 18 degrees per second or one twentieth of a turn per second in the takeover and resume paragraph, matching LOOK_LEAD in demo/yusuf/source/animate.py and TURN_RATE in demo/yusuf/motion.js. Leave all other spec prose, code, plans, tests, and the pull request description unchanged.


* Cover the untested capture URL parser and capture-state application with behavioral tests.

Existing Issue: The capture URL parser and yaw helper implement the entire hidden URL grammar, range checks, duplicate and unknown-key rejection, area and angle exclusion, defaults, and yaw selection, and the capture application path in the scene module maps a valid request into motion, camera, and head state, but the test suite exercises the parser only through two valid head-only parseCapture calls in the head-override tests and never tests rejection, defaults, area, angle, time, yaw selection, or capture state application. Severity: 5/10

Existing Risk: 5/10 - A regression in the capture grammar or state application can silently accept an invalid request, reject a documented valid view, or apply a partial freeze, and only manual URL checks stand in the way.

Proposal Risk: 2/10 - Table-driven unit and scene-stub tests pin the documented contract; the parser itself already matches the spec by inspection and should need no production change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add capture URL parser and capture application tests". Add a Yusuf demo capture URLs describe block in scripts/demo-yusuf.test.mjs that imports parseCapture and requestedYaw from demo/yusuf/capture.js and covers valid examples for every accepted area (front, profile, rear, closeup-face, closeup-hand, closeup-banner), angle with leading plus, negative, fractional, and wrapped values, head at -60, 0, and 60, time at 0 and just below 20, and omitted parameters producing the specified defaults and frozen object; requestedYaw returning the area yaw map (0, 90, 180, and 0 for close-ups), the explicit angle, and the default 25-degree yaw; and atomic rejection (null) for bare or empty query, empty values, whitespace padding, exponent notation, leading or trailing decimal points, trailing text, non-finite numbers, malformed percent encoding, unknown or wrong-case keys, repeated keys including encoded repeats, invalid areas, area with angle, and out-of-range head or time. Add a scene-level test using the existing page-module scratch and scene-stub harness, extending createSceneModelFixture with a head node when testing head override, to pass a parsed capture to scene.setModel and assert the displayed yaw mapping, animation phase override, pause and capture suppression, selected area, and head override are applied and an invalid request applies none of them. Keep all existing tests and production files unchanged unless a test exposes a real defect.


* Add deterministic tests for the motion controller's takeover wait, resume ramp, capture hold, and gate hold.

Existing Issue: The motion controller implements paused and resumed auto-turn state, hidden-time exclusion, context-clock suspension, capture phase and angle freezing, the three-second takeover wait, the 1.5-second smoothstep resume ramp, and gate-held pause and resume, but the test suite only checks first-frame and context-restore elapsed and angle through scene stubs and uses a fake motion object for all visitor-control tests, leaving the timing and state transitions untested. Severity: 5/10

Existing Risk: 5/10 - A regression in resume delay, ramp rate, phase freezing, or gate handling would ship silently and break the automatic-turn takeover contract.

Proposal Risk: 2/10 - Deterministic tests with controllable timestamps pin the timing; current production code appears correct by inspection.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add motion takeover and timing tests". Add deterministic tests for demo/yusuf/motion.js to scripts/demo-yusuf.test.mjs, either through the existing scratch-module loader with a controllable Timer and animation-mixer stub or by copying the module against the stub Three.js. Drive update(timestamp) with explicit timestamp steps and assert that the first frame sets elapsed 0 at rest and 18 degrees per second turn thereafter at full speed; beginTakeover stops automatic advance immediately and endTakeover waits exactly 3.0 foreground seconds before starting the smoothstep ramp that reaches 18 degrees per second after 1.5 seconds from the current angle without resetting elapsed or animation phase; a fresh beginTakeover during the wait cancels the pending resume; hidden or suspended clock time does not advance elapsed, delay, or ramp and the first restored frame skips the gap; setGateHeld(true) and setGateHeld(false) hold and resume through the same wait and ramp; pause, resume, setAngle, setAnimationPhase, and setCaptureSuppression affect only the advertised turn and phase state; and dispose stops the timer and mixer actions. Keep the existing scene lifecycle and controls tests unchanged, and change production code only if a test reveals a defect.


* Add visitor-control tests for all four arrow keys, held-key movement, modifiers, repeats, and cancellation paths.

Existing Issue: The visitor-controls tests exercise pointer drags thoroughly but cover keyboard input only with a single ArrowRight press and release; no test checks ArrowLeft, ArrowUp, and ArrowDown signs, held-key movement at 90 and 45 degrees per second with minimum steps, modified arrow rejection, ignored keys, repeat keydown filtering, blur, visibility, or gate cancellation of a held key, or fresh keydown resumption. Severity: 4/10

Existing Risk: 4/10 - A sign inversion, wrong rate, modifier or repeat leak, or cancellation bug in keyboard control state can go unnoticed until manual browser testing.

Proposal Risk: 1/10 - Deterministic fake-dependency tests cover each documented keyboard rule without touching production code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add keyboard visitor-control behavior tests". Extend the Yusuf demo visitor controls tests in scripts/demo-yusuf.test.mjs using createControlsTestEnvironment, createControlsCanvasDouble, and the fake motion, camera, and status doubles. Cover each arrow key: ArrowRight and ArrowLeft turn with opposite signs, ArrowUp and ArrowDown tilt with opposite signs, a single quick press applies the 4-degree turn and 2-degree tilt minimums on keyup, and held keys advance from motion.getElapsed over multiple update calls at 90 and 45 degrees per second. Cover ignored input: letters, Space, Tab, and modified arrows return without preventDefault, movement, or takeover; repeat keydown events do not add movement or reset state; other keyup events do nothing. Cover cancellation: blur, a hidden visibilitychange, and a disabled input gate clear held keys without adding a final step, end takeover once, and require a fresh non-repeat keydown before movement resumes; disposal removes every window and document listener. Keep existing pointer tests and production files unchanged unless a test exposes a defect.


* Add behavioral tests for the page status controller, model loader error paths, and startup failure handling.

Existing Issue: The page text tests only inspect source strings and the studio lifecycle tests use a fake status object, so the status controller transitions and input gating, the model loader's success and failure rejection including LoadingManager.onError, the startup failure path, and the classic pre-module watchdog have no behavioral tests. Severity: 4/10

Existing Risk: 4/10 - A broken status message or hide transition, stuck input gate, or lost load rejection would pass the suite because only manual browser checks exercise these paths.

Proposal Risk: 2/10 - Node tests with DOM and loader stubs pin each transition and error path; production code is likely correct by inspection.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add status controller, model loader, and startup failure tests". Add Node-level tests to scripts/demo-yusuf.test.mjs using the existing DOM-stub and scratch-module patterns. For demo/yusuf/status.js, create a slot object with initial loading text and both failure data attributes and assert createStatusController restores and keeps the slot visible with loading text, showWebglUnavailable, showLoadFailure, and showContextLost write the exact dataset sentence, unhide the slot, disable input, and notify listeners once on state changes, showRunning hides and clears the slot and enables input, repeated same-state calls do not re-notify, and unsubscribe stops notifications. For demo/yusuf/viewer.js, load a scratch copy against a stub three module and stub GLTFLoader to assert loadModel resolves on success, rejects on loader error, rejects when LoadingManager.onError fires for an embedded texture or missing item, and settles once. For the startup path, exercise demo/yusuf/main.js and the index.html classic watchdog with stubbed document, window, location, and module stubs to assert file:// and pre-boot errors display the load-failure sentence, the boot event disarms the watchdog, and synchronous post-boot capture, scene, or model failures reach the load-failure state with input disabled. Keep existing success-path behavior unchanged.
