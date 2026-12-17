<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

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
