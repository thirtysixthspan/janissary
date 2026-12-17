# Assert the built figure and studio through the render harness

**Complexity: 2/10** — ~12 added lines in one test file, 4 requirements, 3 verification scenarios (p=4.08)

## Goal

The `demo/janus figure foundation` block in `scripts/demo-janus.test.mjs` pins the figure and studio by searching `SOLDIER_SOURCE` for marker words. That test passes when the words appear in comments, fails on a harmless rename, and proves nothing about the scene: a broken pivot hierarchy still passes it. It also repeats the `setSize(width, height, false)` call that the renderer-startup test already pins through `sizeUpdateStyles`. The render harness already executes the real Three.js bundle and the real soldier script, so its recorded scene, renderer, and camera can carry the same assertions at runtime instead.

## Requirements

1. `createRenderHarness`'s fake renderer records both the scene and the camera passed to `render(scene, camera)`, and the harness returns the recorded scene and camera plus the fake renderer.
2. Assertions on the recorded scene resolve every named pivot: `figureRoot`, `pelvisGroup`, `chestGroup`, `neckPivot`, `headPivot`, `shoulderPivotLeft`, `shoulderPivotRight`, `elbowPivotLeft`, `elbowPivotRight`, and `staffPivot`.
3. The fake renderer's `shadowMap.enabled` is `true` and its `type` is `THREE.PCFShadowMap`.
4. The recorded camera is a real perspective camera with `fov` 38 and `aspect` 800/600 after the first resize.
5. The single no-network token loop stays in the page-shell block, and the duplicate loop in the figure-foundation block is removed.

## Design decisions

- Assert `camera.isPerspectiveCamera` rather than `instanceof`: the camera is a real `THREE.PerspectiveCamera` constructed inside the `node:vm` context, so a cross-realm `instanceof` check against the harness's copied `THREE` object would not be reliable, while Three.js's own `isPerspectiveCamera` flag is set by the real class constructor.
- Read the shadow-map constants from `harness.THREE.PCFShadowMap` (the real bundle value) instead of a literal, so the assertion tracks the pinned Three.js revision.
- Keep the camera assertions in the same replaced test: the harness's returned camera is read after the script's first `resize()`, which is exactly the "after the first resize" state the requirement names.
- Leave the remaining `uses the current shadow map and no removed API` test alone; it guards a removed API by name, which is a different check from the marker list this fix replaces.

## Preserved behavior

1. Renderer startup still records one 800×600 size call with `updateStyle` false and hides the loading line. Representative test: `constructs the renderer, sizes it to the viewer, and hides the loading line`. Regression: returning the renderer or recording the camera changes the size bookkeeping.
2. Resize failure handling still reports the WebGL failure sentence after the first frame. Representative test: `observes the viewer and reports a resize failure after the first frame`. Regression: a harness change that stops calling `render` or throws in `draw`.
3. The kaftan back-detail test still reads `harness.scene` and finds its named meshes. Representative test: `lays the back seam and vent outside the skirt surface`. Regression: the recorded scene becomes null or a different object.
4. The page-shell no-network loop still checks every token. Representative test: `loads no image, font, or JSON at run time`. Regression: deleting the figure-foundation duplicate also deletes the only remaining loop.

## Assumptions

1. `scripts/demo-janus.test.mjs:131` `render(renderedScene) { scene = renderedScene; }` records only the scene today.
2. `scripts/demo-janus.test.mjs:147-150` wraps the real bundle class: `camera = new RealPerspectiveCamera(...args);`.
3. `scripts/demo-janus.test.mjs:825-829` is the marker test: `it('contains the figure and studio markers', ...)`.
4. `scripts/demo-janus.test.mjs:836-840` is the duplicate no-network loop: `it('loads no network or image resource', ...)`.
5. `demo/janus/soldier.js:480` names the root `figureRoot`, and lines 482-514 name the torso, head, and staff pivots; `demo/janus/soldier.js:411-418` names each arm's shoulder and elbow pivot.
6. `demo/janus/soldier.js:1011-1012` sets `renderer.shadowMap.enabled = true` and `renderer.shadowMap.type = THREE.PCFShadowMap`.
7. `demo/janus/soldier.js:1018` constructs `new THREE.PerspectiveCamera(38, 1, 0.1, 50)`, and the first `resize()` sets `camera.aspect = width / height` with an 800×600 viewer.

## Existing functionality

1. `scripts/demo-janus.test.mjs:106` `createRenderHarness` already evaluates the real vendor bundle and the real `SOLDIER_SOURCE` in one `node:vm` context, then returns what the script built; extend its return value instead of adding a second harness.
2. `scripts/demo-janus.test.mjs:845-846` already consumes the harness's recorded scene for a structural assertion (`const { scene, THREE } = harness;`), so recording the camera the same way is consistent.
3. `scripts/demo-janus.test.mjs:12-17` `loadGlobalBundle` gives each harness call a fresh bundle context, so the new assertions are isolated from other tests.

## Implementation steps

1. In `createRenderHarness`, change the fake renderer's `render` to accept `(renderedScene, renderedCamera)` and assign both to the tracked variables, and add the fake `renderer` to the harness's returned object. Run `$janissary/scripts/run.mjs check-diff`.
2. Replace `contains the figure and studio markers` with one harness-driven test: build the harness with `{ withObserver: true }`, loop the ten pivot names through `scene.getObjectByName`, assert `renderer.shadowMap.enabled` is `true` and `renderer.shadowMap.type` is `harness.THREE.PCFShadowMap`, then assert `camera.isPerspectiveCamera` is `true`, `camera.fov` is 38, and `camera.aspect` is `800 / 600`. Run `$janissary/scripts/run.mjs check-diff`.
3. Delete the now-duplicate `loads no network or image resource` test from the figure-foundation block, leaving the page-shell loop as the single owner. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs` (Vitest `server` project), run with `npx vitest run scripts/demo-janus.test.mjs`:
  - The replacement test resolves all ten pivots from the recorded scene (requirement 2); deleting a pivot's `name` assignment in `soldier.js` makes it fail where the marker test still passed.
  - The replacement test sees `shadowMap.enabled` true and `shadowMap.type` equal to the bundle's `PCFShadowMap` (requirement 3); setting `PCFSoftShadowMap` in the source makes it fail.
  - The replacement test sees a perspective camera with `fov` 38 and `aspect` 800/600 (requirement 4); a non-perspective fake or a stale aspect makes it fail.
  - The renderer startup, resize handling, and kaftan back-detail tests still pass (preserved behavior 1-3).
  - No test in the file asserts `SOLDIER_SOURCE` network tokens twice (requirement 5).

## Out of scope

- Any change to `demo/janus/soldier.js` or the demo's runtime behavior.
- Removing the `uses the current shadow map and no removed API` source check.
- Spec changes: this only changes test assertions, and `product/specs/janus-demo.md` already describes the rendered figure and studio; no user-visible behavior changes.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Run `npx vitest run scripts/demo-janus.test.mjs` with no filter: every test passes.
- Confirm `SOLDIER_SOURCE` marker lookups for the ten pivot names no longer exist in the test file, while `harness.scene.getObjectByName` does.
