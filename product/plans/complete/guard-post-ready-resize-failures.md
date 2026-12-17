# Guard the resize observer and show resize failures after the first frame

**Complexity: 3/10** — ~15 added lines in 1 file, 7 requirements, 4 test scenarios (p=4.55)

## Goal

`demo/janus/soldier.js` registers its `ResizeObserver` unguarded after the first draw, so a browser without `ResizeObserver` throws uncaught, and an exception raised inside the observer callback is uncaught too: `showWebGLFailure` refuses to write once the status slot reached `ready`, and `draw` has already hidden the slot. A visitor whose renderer fails on a later resize therefore sees a frozen canvas with no message. Detect the observer, fall back to a window resize listener, route a resize exception to the failure display, and let that display reappear after `ready` without overwriting a more specific message.

## Requirements

1. When `ResizeObserver` is not a function, the viewer still tracks the viewport: it registers a `resize` listener on `window` instead of constructing an observer, and startup does not throw.
2. An exception raised while handling a resize (in the observer callback or the window listener) is caught and routed to the failure display instead of escaping uncaught.
3. The WebGL failure display may transition the status slot from `ready` as well as from `loading`; it never overwrites `load-failed` or `webgl-failed`.
4. When a failure display is written, the status slot is made visible again (`hidden` is false), so a post-`ready` error is not left invisible.
5. A post-`ready` resize failure leaves the status slot visible with state `webgl-failed` and the exact WebGL failure sentence.
6. The startup resize keeps its current behavior: a failure there shows the WebGL sentence and stops before any observer or listener is registered.
7. The existing failure-path behavior is unchanged: the WebGL probe, the missing-`THREE` load failure, and the inline script-load helper still write only from the states they handle now.

## Design decisions

- Widen the existing `showWebGLFailure` guard from `state !== 'loading'` to `state !== 'loading' && state !== 'ready'`, and set `status.hidden = false` after the write. Reusing the one WebGL writer keeps `data-state` the single source of truth and matches the recorded proposal; a renderer that cannot be resized is a WebGL failure, so the existing sentence stays the only WebGL message.
- Leave `showLoadFailure` and the inline `viewerScriptFailed` helper on their loading-only guard. The recorded issue names `showWebGLFailure`, and the missing-`THREE` test already pins that a `ready` slot keeps its state through a load failure.
- Register through one guarded `handleResize` function: `try { resize(); } catch { showWebGLFailure(status); }`. Both the observer callback and the window fallback use it, so no registration path can throw uncaught.
- Feature-detect with `typeof ResizeObserver === 'function'` rather than a truthiness check, matching the proposal and tolerating a non-function binding.
- Keep the initial `try { resize(); } catch { showWebGLFailure(status); return; }` as it is: a first size failure must stop before registering anything that would keep failing.
- Keep `draw`'s `loading`-only transition to `ready`; once a failure is shown, a later successful draw must not hide the message.

## Preserved behavior

1. The WebGL probe failure still writes `webgl-failed` with the exact WebGL sentence and never constructs a renderer. `reports WebGL failure from the probe without constructing a renderer` pins it and must keep passing.
2. A missing `THREE` global still writes `load-failed` from `loading` only, and a slot already at `load-failed`, `webgl-failed`, or `ready` keeps its state and text. `reports a load failure when the Three.js global is missing` pins it and must keep passing.
3. The inline helper still writes `load-failed` from `loading` only and leaves a `ready` slot untouched. `reports a load failure only from the loading state` pins it and must keep passing.
4. The page still carries both exact failure sentences. `carries both exact failure sentences` pins it and must keep passing.
5. The app script still registers no pointer, mouse, wheel, key, or touch listener. `registers no camera controls or input listeners in the app script` pins it and must keep passing; a `resize` listener does not match it.

## Assumptions

1. The unguarded registration is the last statement of `startViewer`: `demo/janus/soldier.js:74` `new ResizeObserver(resize).observe(viewer);`.
2. The failure writer owns the state guard and the message: `demo/janus/soldier.js:2-6` `if (status.dataset.state !== 'loading') return;`.
3. The first frame hides the slot: `demo/janus/soldier.js:49-55` sets `status.dataset.state = 'ready'` and `status.hidden = true`.
4. The test harness already builds fake status slots and runs the script in `node:vm`: `scripts/demo-janus.test.mjs:88` `function createStatus()`.
5. The Vitest `server` project runs `scripts/**/*.test.mjs`: `vitest.config.ts:14` `'scripts/**/*.test.mjs'`.
6. The hidden attribute, not the stylesheet, decides visibility: `demo/janus/styles.css` `.status[hidden] { display: none; }`.

## Existing functionality

1. `showWebGLFailure` (`demo/janus/soldier.js:2-6`) already owns the guard and the WebGL sentence; the fix widens that guard rather than adding a second writer.
2. The `node:vm` harness in `scripts/demo-janus.test.mjs` already stubs `document.querySelector`, a probe canvas, and `THREE`; the new cases extend the same shape with a fake renderer, camera, viewer dimensions, and `ResizeObserver`.
3. `createStatus()` (`scripts/demo-janus.test.mjs:88-90`) supplies the fake status slot the new cases assert on.
4. `.status[hidden]` (`demo/janus/styles.css`) already removes the slot from view, so clearing `hidden` is enough to make a post-`ready` message visible.

## Implementation steps

1. In `demo/janus/soldier.js`, widen `showWebGLFailure`'s guard to accept `loading` or `ready` and set `status.hidden = false` with the state and text write. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `handleResize` beside `resize`, replace the bare `new ResizeObserver(resize).observe(viewer)` with a `typeof ResizeObserver === 'function'` branch that constructs `new ResizeObserver(handleResize).observe(viewer)`, and an `else` branch that calls `window.addEventListener('resize', handleResize)`. Run `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-janus.test.mjs`, add a `node:vm` case with a fake renderer whose `setSize` succeeds on the startup call and throws inside the observer callback, a fake camera, a viewer with `clientWidth`/`clientHeight`, and a fake `ResizeObserver` that records its callback and observed target: assert the observer observed `#viewer`, that invoking the callback does not throw, and that the status ends visible with `webgl-failed` and the exact WebGL sentence. Add a second case with no `ResizeObserver` and a recording `window.addEventListener`: assert startup does not throw, a `resize` listener was registered, and a throwing listener leaves the same visible failure. Run `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/janus-demo.md` so the failure section says a post-`ready` viewer failure makes the status line reappear with the WebGL sentence while the first failure message still wins. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **States.** The status slot keeps its centered muted text over the studio backdrop. It now can reappear after the first frame: if the renderer fails while resizing, the slot is unhidden and reads `This demo requires WebGL, which is unavailable in this browser.` instead of leaving a frozen canvas with no message.
2. **Accessibility.** The slot stays a polite live region (`role="status"`), so the reappearing failure is announced.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project via `vitest.config.ts:14`):
  - Post-ready observer failure (requirements 2-5): evaluates `soldier.js` in a `node:vm` context with a fake `ResizeObserver` that records its callback and observed target, a viewer with nonzero dimensions, a fake camera, and a renderer whose `setSize` succeeds once and then throws; asserts the observer observed `#viewer`, that the first frame left the slot `ready` and hidden, that invoking the callback does not throw, and that the slot ends `webgl-failed`, visible, with the exact WebGL sentence.
  - Missing observer fallback (requirements 1-2): the same context without `ResizeObserver` and with a recording `window.addEventListener`; asserts startup does not throw, the `resize` listener was registered, and invoking it after making `setSize` throw leaves the same visible failure.
  - Preserved behavior: the existing probe, missing-`THREE`, inline-helper, and exact-sentence tests stay unchanged and must pass.

## Out of scope

- The success-path assertions for renderer options, pixel ratio, size arguments, camera aspect, and the `ready` transition; they are a separate recorded pull-request entry.
- A distinct failure sentence for a runtime resize error; the recorded proposal reuses the WebGL display.
- Unhiding or rewording the load-failure path, the inline helper, `index.html`, `styles.css`, or the vendored bundle.
- Any animation loop, camera framing, or figure work.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for `demo/janus/soldier.js` and the extended test, and that `scripts/demo-janus.test.mjs` passes.
- Manual: open `file:///…/demo/janus/index.html` in a browser with the demo loaded, resize the window, and confirm the canvas keeps filling it with no console error. In DevTools, temporarily replace `ResizeObserver` with `undefined` before the script runs (or evaluate the script in a context without it) and confirm the page still sizes and no exception is logged. Temporarily make `renderer.setSize` throw after the first frame and confirm the status line reappears with the WebGL sentence instead of a silent frozen canvas.
