# Report startup failures honestly and keep the demo resizable without ResizeObserver

**Complexity: 3/10** — ~35 added lines in one file across 6 requirements (p=4.44)

## Goal

The soldier demo's startup wraps every step in one `try` with a bare `catch` that always claims WebGL is unavailable. A failure in texture generation, figure construction, the PMREM environment, the floor, the lights, the camera, the timer, or `new ResizeObserver` is therefore misreported as a WebGL problem, and once the first frame has hidden the status slot that wrong message is written into a hidden element while resize handling is silently lost. This change splits the guard so each failure is blamed honestly, logs the real error, and gives the resize path a fallback when the browser has no `ResizeObserver`.

## Requirements

1. Renderer construction failure keeps the exact WebGL sentence `This demo requires WebGL, which is unavailable in this browser.` (recorded entry: "keep the WebGL sentence only for the two failures it describes - renderer construction and the synchronous first render").
2. A synchronous first-render failure keeps the same WebGL sentence (recorded entry, same clause).
3. Any other startup failure - scene, PMREM environment, materials, figure, floor, lighting, camera, timer - shows `This demo could not load its 3D viewer.` instead of the WebGL sentence (recorded entry: "any other setup failure shows `This demo could not load its 3D viewer.` instead of claiming WebGL is unavailable").
4. Each startup failure is logged with `console.error(error)` using the bound error (recorded entry: "bind the error in the startup `catch`, log it with `console.error(error)`").
5. When `typeof ResizeObserver === 'function'`, the canvas is observed exactly as today (recorded entry: "observe the canvas with `ResizeObserver` when `typeof ResizeObserver === 'function'`").
6. When `ResizeObserver` is unavailable, a `window` `resize` listener performs the same sizing (`setSize(width, height, false)`) and `frameCamera` work, so the figure still reframes instead of staying cropped (recorded entry: "otherwise attach a `window` `resize` listener that runs the same sizing and `frameCamera` work, so a missing observer no longer leaves the figure cropped").
7. The resize setup lives in its own block after `completeFirstFrame` (recorded entry: "Guard the resize setup in its own block after `completeFirstFrame`").
8. The existing success, trial-context, throwing-probe, and renderer-throws startup tests keep passing unchanged (recorded entry: "The existing success, trial-context, throwing-probe, and renderer-throws tests must keep passing unchanged").

## Design decisions

- Split the single startup `try` into ordered guarded stages: renderer setup, scene setup, and the synchronous first render. The renderer and first-render stages share the WebGL sentence; the scene stage shows the load-failure sentence. This maps blame directly to the stage that failed without a mutable stage variable.
- Keep `completeFirstFrame` immediately after the successful first render and before `setAnimationLoop`, preserving the pinned order (flag set before the slot hides, loop started after both).
- Drop the redundant second `completeFirstFrame` after the old `try`, which the spec's "no later frame re-hides the slot or re-sets the flag" already forbids.
- Hoist `canvas`, width/height, `renderer`, `scene`, `camera`, `figureSize`, and `animate` to the enclosing scope so the post-startup resize block can reuse them.
- Extract the shared resize work into one `resize` callback used by both the observer and the window listener, so the two paths cannot drift.
- Do not write a failure sentence into the already-hidden status slot from the resize block; the fallback exists precisely so the missing observer is not a failure.

## Preserved behavior

1. Success path: one renderer for the canvas with `alpha`, `antialias`, `high-performance`, one synchronous render, first-frame flag set, status hidden, animation loop started after the first frame. Existing test: `renders once, sets the first-frame flag, and hides the status on success` in `scripts/demo-janus.test.mjs`.
2. Missing vendored global shows the load-failure sentence and creates no renderer. Existing test: `shows the load-failure sentence and creates no renderer when the vendored global is missing`.
3. A null trial context and a throwing trial context each show the WebGL sentence with no renderer and no first-frame flag. Existing tests: `shows the WebGL sentence and creates no renderer when the trial context is unavailable` and `shows the WebGL sentence and creates no renderer when the trial context creation throws`.
4. A throwing renderer construction shows the WebGL sentence after one attempt, renders nothing, and leaves the slot visible. Existing test: `shows the WebGL sentence when renderer creation throws`.
5. `ResizeObserver` reframing keeps the figure uncropped in narrow portrait. Existing test: `reframes through ResizeObserver on resize and keeps the figure uncropped in narrow portrait`.

## Assumptions

1. `demo/janus/soldier.js:2095` - `try {` opens the single startup guard whose bare `catch` at `demo/janus/soldier.js:2164` is the misreporting source.
2. `demo/janus/soldier.js:2157` - `new ResizeObserver(() => {` sits inside that guard, so its absence is currently fatal to resize handling.
3. `scripts/demo-janus.test.mjs:31` - `function runSoldierScript({ hasThree = true, trialContext = {}, trialContextThrows = false, rendererThrows = false } = {})` is the single fake-sandbox factory every runtime test goes through, so extending it once serves all new cases.
4. `scripts/demo-janus.test.mjs:418` - `class FakePMREMGenerator` already fakes `fromScene`, the non-renderer THREE call the new failure test can throw from.
5. `scripts/demo-janus.test.mjs:472` - `const sandbox = { document: documentFake, window: windowFake, ResizeObserver: FakeResizeObserver };` always provides an observer and no console, so both need to become configurable.

## Existing functionality

1. `demo/janus/soldier.js:6` - `webglAvailable()` already probes WebGL on a throwaway canvas and catches a throwing probe, so the pre-renderer availability check stays as is.
2. `demo/janus/soldier.js:15` - `completeFirstFrame(statusSlot)` already owns setting `window.janusFirstFrameRendered` and hiding the slot; reuse it rather than duplicating.
3. `demo/janus/soldier.js:2065` - `frameCamera(camera, figureSize, aspect)` already recomputes framing from an aspect; the resize fallback calls it exactly like the observer callback does.
4. `scripts/demo-janus.test.mjs:436` - `class FakeResizeObserver` records observers and observations, so the fallback test can assert zero observers while the existing test still asserts one.

## Implementation steps

1. In `demo/janus/soldier.js`, replace the single startup `try`/`catch` with three guarded stages after the `statusSlot` lookup. Stage one declares `canvas`, `width`, `height`, and `renderer` outside the block, creates the renderer, and applies its pixel ratio, size, color space, tone mapping, and shadow settings; its `catch (error)` logs with `console.error(error)` and shows the WebGL sentence. Run `$janissary/scripts/run.mjs check-diff`.
2. Stage two builds the scene: PMREM environment, materials, figure and bounds, turntable floor, studio lighting, camera and initial framing, timer, and the `animate` callback; its `catch (error)` logs and shows the load-failure sentence. Stage three wraps only the synchronous `renderer.render(scene, camera)`, logs and shows the WebGL sentence on failure, then `completeFirstFrame(statusSlot)` runs and `renderer.setAnimationLoop(animate)` starts. Remove the now-redundant trailing `completeFirstFrame`. Run `$janissary/scripts/run.mjs check-diff`.
3. After that, define one `resize` callback that re-reads `canvas.clientWidth || window.innerWidth` and `canvas.clientHeight || window.innerHeight`, calls `renderer.setSize(width, height, false)`, and calls `frameCamera(camera, figureSize, width / height)`. Register it with `new ResizeObserver(resize).observe(canvas)` when `typeof ResizeObserver === 'function'`, otherwise with `window.addEventListener('resize', resize)`. Run `$janissary/scripts/run.mjs check-diff`.
4. In `scripts/demo-janus.test.mjs`, extend `runSoldierScript` with `pmremThrows` and `hasResizeObserver` options, a recording `console.error`, a `windowFake.addEventListener` that records resize listeners, and a sandbox that omits `ResizeObserver` when asked; return the recorded console errors and window resize listeners. Run `$janissary/scripts/run.mjs check-diff`.
5. Add a startup-path test that throws from `FakePMREMGenerator.fromScene` and asserts the load-failure sentence (not the WebGL one), no render, no first-frame flag, the slot still visible, and one logged error carrying the thrown message. Add a studio test that omits `ResizeObserver`, invokes the recorded window resize listener after narrowing the window, and asserts a recorded `setSize` call plus a reframed camera with a larger portrait distance. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `scripts/demo-janus.test.mjs`:

- Startup path (requirements 1-4, 8): `runSoldierScript({ pmremThrows: true })` shows `This demo could not load its 3D viewer.`, never the WebGL sentence, records zero render calls, leaves `window.janusFirstFrameRendered` unset and the status slot visible, and records one `console.error` whose error message is the thrown one. The existing renderer-throws test continues to pin the WebGL sentence for renderer construction.
- Studio resize (requirements 5-7): `runSoldierScript({ hasResizeObserver: false })` records no resize observer and one window resize listener; resizing the fake window to 200×800 through that listener records `[200, 800, false]` as the last `setSize` call, sets the camera aspect to 0.25, and moves the camera farther out than the landscape distance. The existing observer test continues to pin the observer path.

## Out of scope

- Real WebGL rendering, which still needs the manual browser check.
- Any change to the WebGL availability probe or to the vendored library.
- Any change to user or developer documentation under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a browser opened on `demo/janus/index.html` from disk with WebGL available, confirm the soldier still renders, rotates, and reframes when the window resizes. With WebGL disabled, confirm the centered text still reads exactly `This demo requires WebGL, which is unavailable in this browser.` In a browser console context without `ResizeObserver` (or by deleting it before the script runs), confirm resizing the window still reframes the figure; a visibly cropped figure that never re-centers would show the fix is incomplete.
