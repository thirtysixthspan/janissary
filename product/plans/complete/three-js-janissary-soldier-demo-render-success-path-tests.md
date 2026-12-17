# Cover the renderer success path and the loading-to-ready transition with tests

**Complexity: 2/10** — test-only change: 0 production lines, 7 requirements, 3 test scenarios (p=3.56)

## Goal

`scripts/demo-janus.test.mjs` exercises the successful startup of `demo/janus/soldier.js` only indirectly: the existing resize tests reach the renderer, but their stubs discard the renderer options, the pixel ratio, the third `setSize` argument, and the camera aspect, so a regression in any of them would leave the suite green. Record those values in the existing `node:vm` harness and assert them, including the `loading` to `ready` transition that hides the status slot. This resolves the first recorded pull-request review item of #2647.

## Requirements

1. The success path constructs `THREE.WebGLRenderer` once with exactly `{ canvas: #viewer, antialias: true, alpha: true, powerPreference: 'high-performance' }`.
2. The renderer receives `setPixelRatio(Math.min(devicePixelRatio || 1, 2))`: the ratio is capped at 2 on a high-density display and falls back to 1 when `devicePixelRatio` is missing or zero.
3. The renderer receives `setSize(viewer.clientWidth, viewer.clientHeight, false)`.
4. After sizing, the camera aspect is `viewer.clientWidth / viewer.clientHeight`.
5. The first frame transitions the status slot from `loading` to `ready` and hides it.
6. When `ResizeObserver` is a function, it observes `#viewer`.
7. The existing failure-path tests stay unchanged and keep passing.

## Design decisions

- Extend the existing `createRenderHarness` rather than add a second harness: it already stubs the viewer dimensions, the WebGL probe, the renderer, the camera, and the observer, so the success path needs recording stubs, not a new context shape.
- Keep `sizes` as `[width, height]` pairs and record the third `setSize` argument in a separate `sizeUpdateStyles` array, so the existing `expect(harness.sizes).toEqual([[800, 600]])` assertions in the failure-path tests stay valid and unchanged.
- Record the `WebGLRenderer` constructor argument instead of matching the source text, so the test pins the observable contract and survives formatting changes.
- Add a `devicePixelRatio` harness option (default 1) so one case exercises the cap and another the fallback without duplicating the context builder.
- Assert exact values and the full options object, because the renderer contract is exact and a partial match would miss a dropped or renamed option.

## Preserved behavior

1. The failure-path resize tests still see one `[800, 600]` size entry and a `ready`, hidden status after startup. `observes the viewer and reports a resize failure after the first frame` pins it and must keep passing.
2. The window-listener fallback still registers one `resize` listener and reports its failures. `falls back to a window resize listener and reports its failures` pins it and must keep passing.
3. The WebGL probe failure still never constructs a renderer. `reports WebGL failure from the probe without constructing a renderer` pins it and must keep passing.
4. The page still carries both exact failure sentences. `carries both exact failure sentences` pins it and must keep passing.

## Assumptions

1. The harness already reaches the success path: `scripts/demo-janus.test.mjs:92-155` returns a probe canvas whose `getContext` is truthy, a viewer with `clientWidth: 800` and `clientHeight: 600`, and a `WebGLRenderer` that returns a stub renderer.
2. The stubs currently discard what the new test needs: `scripts/demo-janus.test.mjs:102` `setPixelRatio() {}` and `scripts/demo-janus.test.mjs:103-105` `setSize(width, height) { ... sizes.push([width, height]); }`.
3. The pixel ratio is capped at two: `demo/janus/soldier.js:44` `renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));`.
4. Sizing passes `false` and sets the aspect: `demo/janus/soldier.js:63-64` `renderer.setSize(width, height, false); camera.aspect = width / height;`.
5. The first frame is the only writer of the ready transition: `demo/janus/soldier.js:51-57` `draw` sets `status.dataset.state = 'ready'; status.hidden = true;` when the state is `loading`.
6. The observer is registered last: `demo/janus/soldier.js:84-88` `new ResizeObserver(handleResize).observe(viewer);`.
7. The Vitest `server` project runs `scripts/**/*.test.mjs`: `vitest.config.ts:14`.

## Existing functionality

1. `createRenderHarness` (`scripts/demo-janus.test.mjs:92-155`) already builds the complete success context and returns the status, viewer, observed targets, listeners, and recorded sizes; the fix adds recordings to it.
2. `createStatus()` (`scripts/demo-janus.test.mjs:88-90`) supplies the fake status slot that the ready-transition assertions read.
3. The existing resize tests (`scripts/demo-janus.test.mjs:327-361`) already call the harness with and without an observer, so the new assertions can reuse the same two configurations.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, extend `createRenderHarness`: capture the `WebGLRenderer` constructor argument, push `setPixelRatio` values into a `pixelRatios` array, push the third `setSize` argument into a `sizeUpdateStyles` array, return a named `camera` object whose `aspect` the script sets, give the context a `devicePixelRatio` from `options.devicePixelRatio ?? 1`, and return the new recordings. Run `$janissary/scripts/run.mjs check-diff`.
2. Add a `renderer startup` describe block: one case with the observer asserting the exact renderer options, `[1]` pixel ratio, `[[800, 600]]` sizes, `[false]` update styles, the camera aspect, `ready` with `hidden === true`, and `observed` equal to `[viewer]`; one case at `devicePixelRatio: 3` asserting the capped `[2]`; one case at `devicePixelRatio: 0` asserting the `[1]` fallback. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project via `vitest.config.ts:14`):
  - Renderer success path (requirements 1-6): runs the harness with a fake `ResizeObserver`; asserts the renderer options object, the pixel ratio, the `setSize` dimensions and `false`, the camera aspect, `data-state="ready"` with `hidden === true`, and that the observer observed `#viewer`.
  - Pixel ratio cap (requirement 2): the same harness with `devicePixelRatio: 3`; asserts `setPixelRatio` received `2`.
  - Pixel ratio fallback (requirement 2): the same harness with `devicePixelRatio: 0`; asserts `setPixelRatio` received `1`.
  - Preserved behavior (requirement 7): the existing failure-path tests stay unchanged and must pass.

## Out of scope

- Any production change to `demo/janus/soldier.js`, `demo/janus/index.html`, `demo/janus/styles.css`, or the vendored bundle; the success path already works and this item is test-only.
- The noscript fallback recorded as the second pull-request entry.
- Asserting render call arguments, animation frames, or camera framing.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes and `scripts/demo-janus.test.mjs` passes.
- Manual: run the extended suite against the current `soldier.js` and confirm it passes, then temporarily change one asserted value in `soldier.js` (for example the pixel-ratio cap from `2` to `3`) and confirm the new success-path test fails, then restore the file. A green suite with the mutation in place means the assertions are not exercising the recorded values.
