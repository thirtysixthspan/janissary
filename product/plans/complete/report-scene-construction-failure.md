# Report a scene-construction failure instead of leaving the loading line up

**Complexity: 2/10** — ~16 added lines in 1 production file, 5 requirements, 1 new test scenario (p=4.01)

## Goal

`startViewer` in `demo/janus/soldier.js` wraps only renderer construction and resizing in `try`/`catch`. The scene, material set, figure, camera, frame box, and studio are built unguarded, so a throw from any of them — for example a browser returning a null 2d context in `contactShadowTexture` — escapes the script and leaves the status slot reading `Loading 3D viewer…` with only a console error. Wrap that construction in the same guard the renderer and resize paths already use and route a failure to `showWebGLFailure`, so a viewer that cannot be built says so instead of hanging on loading.

## Requirements

1. A throw while constructing the scene, material set, figure, camera, frame box, or studio is caught inside `startViewer` and routed to the existing WebGL failure display; it never escapes the script.
2. After that failure the status slot has state `webgl-failed`, the exact sentence `This demo requires WebGL, which is unavailable in this browser.`, and is visible (`hidden` false).
3. A construction failure stops startup: no first resize runs, and no resize observer or window resize listener is registered.
4. The success path is unchanged: a successful construction, first resize, and draw still move the slot from `loading` to `ready` and hide it.
5. The first failure message still wins: a construction failure never overwrites a slot already at `load-failed` or `webgl-failed`, and `draw`'s ready transition stays as it is.

## Design decisions

- Wrap exactly the block from `var scene = new THREE.Scene();` through `buildStudio(THREE, scene, frameBox);` in `try`, with `catch { showWebGLFailure(status); return; }`, matching the renderer and resize handlers already beside it.
- Reuse `showWebGLFailure` rather than adding a second writer: it already owns the state guard (`loading` or `ready`), the WebGL sentence, and clearing `hidden`, so `data-state` stays the single source of truth.
- Keep the block's `var` declarations inside the `try`: `var` is function-scoped, so `scene`, `camera`, and `frameBox` are still visible to the `draw` and `resize` closures that follow, exactly as today.
- Leave `draw()`'s `loading`-only transition to `ready` untouched; once a construction failure is shown there is nothing left to draw.
- Reproduce the failure in the render harness by making the fake canvas return a null 2d context when an option asks for it. That is a real construction failure inside `buildStudio`, not a mock of the guard being tested.

## Preserved behavior

1. The WebGL probe failure still writes `webgl-failed` with the exact sentence and never constructs a renderer. `reports WebGL failure from the probe without constructing a renderer` pins it and must keep passing.
2. A missing `THREE` global still writes `load-failed` from `loading` only. `reports a load failure when the Three.js global is missing` pins it and must keep passing.
3. The inline script-load helper still writes `load-failed` from `loading` only and leaves a `ready` slot untouched. `reports a load failure only from the loading state` pins it and must keep passing.
4. The success path still constructs the renderer with the recorded options, sizes it to the viewer, and hides the loading line. `constructs the renderer, sizes it to the viewer, and hides the loading line` pins it and must keep passing.
5. A post-`ready` resize failure is still shown with the WebGL sentence and an unhidden slot. `observes the viewer and reports a resize failure after the first frame` pins it and must keep passing.
6. The figure and studio still build through the harness on the success path. `builds the figure and studio through the render harness` pins it and must keep passing.

## Assumptions

1. The unguarded construction is the block at `demo/janus/soldier.js:1014-1020`, from `var scene = new THREE.Scene();` to `buildStudio(THREE, scene, frameBox);`.
2. The contact shadow reads the 2d context whose failure the issue names: `demo/janus/soldier.js:887-888` `var context = canvas.getContext('2d');` then `context.createRadialGradient(...)`.
3. The failure writer owns the guard, sentence, and visibility: `demo/janus/soldier.js:334-340` `if (state !== 'loading' && state !== 'ready') return;` and `status.hidden = false;`.
4. The harness's fake canvas supplies the 2d context the new option will null out: `scripts/demo-janus.test.mjs:99-104` `function createCanvasElement()`.
5. The harness runs `soldier.js` in `node:vm` with fake document, status, and THREE: `scripts/demo-janus.test.mjs:106` `function createRenderHarness(options = {})`.
6. The Vitest `server` project runs `scripts/**/*.test.mjs`: `vitest.config.ts`.

## Existing functionality

1. `showWebGLFailure` (`demo/janus/soldier.js:334-340`) already owns the guard, the WebGL sentence, and the `hidden` write; the fix calls it rather than adding a writer.
2. The renderer guard (`demo/janus/soldier.js:997-1008`) and the resize guards (`demo/janus/soldier.js:1042-1055`) already establish the `try`/`catch` plus `showWebGLFailure(status)` shape to copy.
3. `createRenderHarness` (`scripts/demo-janus.test.mjs:106-196`) already stubs `document.querySelector`, `document.createElement`, the viewer, the status slot, and `THREE`; the new option only changes what the fake canvas returns for `'2d'`.
4. `createStatus()` (`scripts/demo-janus.test.mjs:95-97`) supplies the fake status slot the new case asserts on.

## Implementation steps

1. In `demo/janus/soldier.js`, wrap the construction block (`new THREE.Scene()` through `buildStudio(THREE, scene, frameBox)`) in `try`, and in `catch` call `showWebGLFailure(status)` and return. Run `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-janus.test.mjs`, let `createCanvasElement` take an option that makes `getContext('2d')` return null while `getContext('webgl2')` still returns a context, thread the option from `createRenderHarness`'s `document.createElement`, and add a case under `renderer startup`: with the observer enabled and the option set, assert the script does not throw, the status is `webgl-failed` with the exact WebGL sentence and `hidden` false, and no size call or observed target happened. Run `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/janus-demo.md`'s failure section so the WebGL sentence also covers a failure while building the scene or studio, and the loading line never stays up. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **States.** The status slot keeps its centered muted text over the backdrop. A construction failure now replaces `Loading 3D viewer…` with `This demo requires WebGL, which is unavailable in this browser.` instead of leaving the loading line up forever over an empty canvas.
2. **Accessibility.** The slot stays a polite live region (`role="status"`), so the failure sentence is announced.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project via `vitest.config.ts`):
  - Scene construction failure (requirements 1-3): runs `soldier.js` through `createRenderHarness({ withObserver: true, failSceneConstruction: true })`, where the fake canvas returns null from `getContext('2d')` so `contactShadowTexture` throws inside `buildStudio`; asserts the harness did not throw, the status is `webgl-failed` with the exact WebGL sentence and `hidden` false, and no resize size call or observed target was recorded.
  - Preserved behavior: the existing renderer startup, pixel ratio, resize handling, probe, missing-`THREE`, inline-helper, and figure/studio harness tests stay unchanged and must pass.

## Out of scope

- A distinct failure sentence for a construction error; the recorded proposal reuses the WebGL display.
- Any change to `draw()`'s ready transition, `index.html`, `styles.css`, or the vendored bundle.
- Refactoring the geometry, material, or studio helpers themselves.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for `demo/janus/soldier.js` and `scripts/demo-janus.test.mjs`, and that the demo test file passes.
- Manual: open `file:///…/demo/janus/index.html` in a browser, temporarily override `HTMLCanvasElement.prototype.getContext` to return null for `'2d'`, reload, and confirm the status line reads the WebGL sentence instead of staying on `Loading 3D viewer…`; restore the override and confirm the demo still reaches its normal frame.
