<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Report a failure while building the figure or studio instead of leaving the loading line up.

Existing Issue: startViewer wraps only renderer construction and resize in try/catch, so a throw from createMaterialSet, buildFigure, computeFrameBox or buildStudio - for example a null 2d context in contactShadowTexture - escapes the script and leaves the status slot reading "Loading 3D viewer…" with only a console error. Severity: 3/10

Existing Risk: 3/10 - A browser-specific throw or a future edit to the geometry helpers turns into a stuck loading page, the exact failure the status state machine exists to prevent.

Proposal Risk: 1/10 - One try/catch around the construction with the existing showWebGLFailure call changes nothing on the success path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "report a scene-construction failure instead of hanging on loading". In demo/janus/soldier.js startViewer, wrap the block from `var scene = new THREE.Scene()` through `buildStudio(THREE, scene, frameBox)` (including createMaterialSet, buildFigure and computeFrameBox) in try/catch and call showWebGLFailure(status) with an early return in the catch, matching the renderer and resize handlers; leave draw()'s ready transition unchanged. Verify in scripts/demo-janus.test.mjs with the render harness: add an option that makes scene construction throw (for example a document.createElement whose 2d context is null) and assert the status ends webgl-failed with the WebGL sentence and hidden false, while the existing success-path harness tests keep passing.
