<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Put the kaftan's back centre seam and vent on the skirt's outer surface so the vent and the lower seam actually show.

Existing Issue: The back seam loft (z -0.13 at the hem to -0.15 at mid) and the vent box at [0, 0.382, -0.135] sit inside the closed skirt loft, whose back surface reaches about z -0.24 near the hem and -0.26 at the vent's height, so the vent is fully buried and the seam runs inside the skirt at the bottom and floats several centimetres behind it at mid height. Severity: 4/10

Existing Risk: 4/10 - The spec added in this commit says the kaftan has a back centre seam and vent, and the later uniform subplan explicitly leaves the vent and its edges to this foundation, so the finished demo silently lacks the back detail and a later author builds on a surface that is not where it claims to be.

Proposal Risk: 1/10 - Deriving the pieces' z from the same profile the skirt uses places them on the surface; the remaining judgment is only the inset depth, and nothing else in the figure moves.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "put the kaftan back seam and vent on the skirt surface". In demo/janus/soldier.js's buildFigure, the skirt loft is centred on a spine from z 0 at skirtTop through z 0.012 at mid to z 0.006 at the hem, with halfDepth from profileAt('kaftanSkirt', height). Rebuild backSeam's control points and the vent box's position so their z at each height equals the skirt's spine z minus the sampled halfDepth plus a small outward epsilon (the vent about 0.006 proud, the seam about 0.003), keeping the seam's y span, the vent's 0.035 x 0.13 size, and the sash rings untouched; if the vent must sit on the flared hem, tilt it to match the skirt's back slope rather than widening it. Verify by extending the render harness in scripts/demo-janus.test.mjs to expose the built figure, then asserting for the vent and each seam vertex that its z is at or behind the skirt's outermost back vertex at the same height; the existing figure-foundation tests must keep passing.


* Give each test in the new figure-foundation block its own evaluated soldier context instead of sharing one across tests.

Existing Issue: The describe block creates one vm context and only its first test evaluates SOLDIER_SOURCE into it, while the profile and arm-rig tests then read context.REFERENCE_PROFILES and context.ARM_RIG, so they throw whenever they run without that first test - a -t filter, a shuffled order, or a skipped first test. Severity: 3/10

Existing Risk: 3/10 - A developer who filters to one of those tests sees a failure pointing at their own change rather than at hidden setup, and the block cannot be reordered or split safely.

Proposal Risk: 1/10 - Moving the evaluation into a beforeAll or a per-test helper changes no assertion and removes the hidden coupling.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "remove the order dependence between the figure-foundation tests". In scripts/demo-janus.test.mjs, replace the describe-level `const context = vm.createContext({})` with either a `beforeAll` that evaluates the soldier source once into a shared context, or a small helper such as `soldierGlobals()` that creates and evaluates a fresh context, called at the top of each test needing REFERENCE_PROFILES or ARM_RIG. Keep the evaluation-without-document assertion as its own test. Confirm each test passes alone with a `-t` filter and the whole file still passes.


* Assert the built figure and studio through the render harness instead of pinning source-text markers.

Existing Issue: The new marker test only checks that SOLDIER_SOURCE contains strings such as loftGeometry, figureRoot, Box3, ResizeObserver and PCFShadowMap, so it passes when those words appear in comments and fails on a rename while proving nothing about the scene; it also re-checks the setSize call that the renderer-startup test already pins through sizeUpdateStyles. Severity: 3/10

Existing Risk: 3/10 - The test gives a 900-line geometry commit the appearance of runtime coverage without executing the figure, so a real break in the pivot hierarchy passes it and a harmless rename turns it red.

Proposal Risk: 1/10 - The harness already runs the real bundle and the real soldier script, so capturing what it built adds assertions without new infrastructure.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "assert the figure and studio through the render harness, not source markers". In scripts/demo-janus.test.mjs, make the fake renderer's render(scene, camera) record the scene and camera, return them from createRenderHarness, and replace the marker test with assertions on the recorded scene: getObjectByName resolves figureRoot, pelvisGroup, chestGroup, neckPivot, headPivot, shoulderPivotLeft and shoulderPivotRight, elbowPivotLeft and elbowPivotRight, and staffPivot; renderer.shadowMap.enabled is true and its type is THREE.PCFShadowMap; the camera is a real PerspectiveCamera with fov 38 and aspect 800/600 after the first resize. Keep the single no-network token loop that already exists in the page-shell block and drop the duplicate from the new block.


* Report a failure while building the figure or studio instead of leaving the loading line up.

Existing Issue: startViewer wraps only renderer construction and resize in try/catch, so a throw from createMaterialSet, buildFigure, computeFrameBox or buildStudio - for example a null 2d context in contactShadowTexture - escapes the script and leaves the status slot reading "Loading 3D viewer…" with only a console error. Severity: 3/10

Existing Risk: 3/10 - A browser-specific throw or a future edit to the geometry helpers turns into a stuck loading page, the exact failure the status state machine exists to prevent.

Proposal Risk: 1/10 - One try/catch around the construction with the existing showWebGLFailure call changes nothing on the success path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "report a scene-construction failure instead of hanging on loading". In demo/janus/soldier.js startViewer, wrap the block from `var scene = new THREE.Scene()` through `buildStudio(THREE, scene, frameBox)` (including createMaterialSet, buildFigure and computeFrameBox) in try/catch and call showWebGLFailure(status) with an early return in the catch, matching the renderer and resize handlers; leave draw()'s ready transition unchanged. Verify in scripts/demo-janus.test.mjs with the render harness: add an option that makes scene construction throw (for example a document.createElement whose 2d context is null) and assert the status ends webgl-failed with the WebGL sentence and hidden false, while the existing success-path harness tests keep passing.
