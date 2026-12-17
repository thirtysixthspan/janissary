<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Route a missing Three.js global to a visible failure instead of an endless loading line.

Existing Issue: When the vendor script loads without defining the `THREE` global, `startViewer` returns silently and the status slot stays on "Loading 3D viewer…" with no failure sentence. Severity: 3/10

Existing Risk: 2/10 - A damaged or intercepted vendor bundle looks like a permanent hang, so nobody knows the viewer never started.

Proposal Risk: 1/10 - Only an already-dead path changes its output, and the vendor-bundle test keeps the healthy path pinned.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "show a failure message when the Three.js global is missing". In demo/janus/soldier.js, the `typeof THREE === 'undefined'` guard in `startViewer` returns without touching the status slot; route it to the existing failure display instead (reuse `showWebGLFailure` or add a sibling writer with a sentence like "This demo could not load its 3D viewer."). Extend scripts/demo-janus.test.mjs with a `node:vm` case that stubs `document.querySelector` for `#viewer` and `#status` but provides no `THREE`, then asserts the status `dataset.state` left `loading` and `textContent` changed. The existing WebGL-probe and inline-helper tests must keep passing.


* Handle resize failures after the first frame and guard the ResizeObserver.

Existing Issue: `new ResizeObserver(resize).observe(viewer)` runs unguarded after the first draw, so a browser without ResizeObserver throws uncaught, and an exception inside the observer callback is uncaught too because `showWebGLFailure` refuses to write once the state is `ready`. Severity: 3/10

Existing Risk: 3/10 - A renderer failure after the loading line hides leaves a frozen canvas with no message, and a missing ResizeObserver silently stops the canvas from tracking the viewport.

Proposal Risk: 1/10 - The change adds a fallback and widens the existing failure writer; the healthy path is unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "handle resize failures after the first frame". In demo/janus/soldier.js, register the observer only when `typeof ResizeObserver === 'function'`, falling back to `window.addEventListener('resize', resize)`, and wrap the observer callback so an exception routes to the failure display. Let the failure writer transition from `ready` as well as `loading` (never overwriting `load-failed` or `webgl-failed`) and unhide the status slot, so a post-ready error is visible. Extend scripts/demo-janus.test.mjs with a vm case using a fake renderer, camera, viewer dimensions, and ResizeObserver: assert the observer observes `#viewer`, and that a throwing `setSize` inside the callback leaves the status visible with a failure state. The existing failure-path tests must keep passing.


* Cover the renderer success path and the loading-to-ready transition with tests.

Existing Issue: The added tests cover only the WebGL-failure branch and script compilation; nothing exercises the success path that constructs the renderer, sizes it, sets the camera aspect, hides the status slot, and registers the observer. Severity: 3/10

Existing Risk: 3/10 - A regression in the ready transition would hide the loading line without a working renderer, and the suite would stay green.

Proposal Risk: 1/10 - The case extends the vm harness already in the file and changes no production code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "test the renderer success path and ready transition". In scripts/demo-janus.test.mjs, add a `node:vm` case that stubs `document.querySelector` for `#viewer` (with `clientWidth` and `clientHeight`) and `#status`, a fake `THREE` whose `WebGLRenderer` records its options and returns settable stubs for `setPixelRatio`, `setSize`, and `render`, fake `Scene` and `PerspectiveCamera` constructors, a fake `ResizeObserver`, and `devicePixelRatio`. Assert the renderer options (`antialias`, `alpha`, `powerPreference`), the capped pixel ratio, `setSize` called with the viewer dimensions and `false`, the camera aspect, `data-state="ready"` with `hidden === true`, and that the observer observed `#viewer`. Keep the existing failure-path tests unchanged.


* Add a noscript fallback so the page does not claim to be loading forever without JavaScript.

Existing Issue: With scripting disabled neither the inline helper nor the external scripts run, so the status slot stays on "Loading 3D viewer…" and the empty canvas shows no explanation. Severity: 2/10

Existing Risk: 1/10 - A visitor with JavaScript off sees a stuck page instead of one sentence saying the demo needs it.

Proposal Risk: 1/10 - A static noscript block cannot affect the scripted path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "add a noscript fallback to the demo page". In demo/janus/index.html, add a `<noscript>` block that tells the visitor the 3D viewer needs JavaScript and carries a style rule hiding `#status` so the loading line is not left up. Add a structural assertion in scripts/demo-janus.test.mjs that the page has exactly one `<noscript>` block, that it contains the message, and that it hides the status slot. The existing page-shell tests must keep passing.
