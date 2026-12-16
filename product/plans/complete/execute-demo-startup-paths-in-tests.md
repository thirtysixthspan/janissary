# Execute the demo startup paths in tests

**Complexity: 2/10** — 8 requirements and 4 startup scenarios with no production lines added (p=3.72).

## Goal

Pin the demo script's startup behavior by executing it against fake browser and viewer objects, so a later edit to the same script cannot silently change a failure message, skip renderer creation, or reorder the first-frame flag without a test failing. The existing substring checks cannot catch those regressions because they never run the script.

## Requirements

1. A case with no vendored viewer global shows the load-failure sentence `This demo could not load its 3D viewer.` and creates no renderer.
2. A case whose trial drawing-surface context is unavailable shows the WebGL sentence `This demo requires WebGL, which is unavailable in this browser.` and creates no renderer.
3. A case whose renderer construction throws shows the WebGL sentence, attempts renderer construction once, renders nothing, and does not mark the first frame rendered.
4. A successful case creates one renderer for the canvas element, sizes it from the fake window dimensions, renders exactly once, sets the first-frame rendered flag true, and hides the status element.
5. Each case runs the current demo script contents in a fresh script context with its own fakes, so state from one case cannot leak into another.
6. The existing structural assertions in the demo test file stay unchanged and keep passing.
7. A note beside the new cases states that real WebGL context creation still needs the manual browser check because the fakes cannot prove it.
8. The demo behavior spec gains a concise startup section describing the user-visible failure sentences and the successful-first-frame outcome pinned by these cases.

## Design decisions

- Extend `scripts/demo-janus.test.mjs` only; no production demo code changes, because the entry asks for behavioral tests of the existing startup paths.
- Build one small helper in the test file that creates a fresh script context per case from case options: whether the viewer global is present, the trial context outcome, and whether renderer construction throws.
- The fake document returns a status fake for the status selector, a canvas fake for the canvas selector, and a trial canvas from element creation whose context outcome the case controls.
- The fake window carries fixed inner width and height values so sizing assertions are exact.
- The fake viewer records renderer construction arguments, sizing calls, and render calls, and can throw from construction when the case asks.
- Keep the failure and success assertions to the sentences, construction/render counts, sizing, the first-frame flag, and status visibility named in the entry; do not assert incidental object shapes beyond what the script uses.

## Preserved behavior

1. The vendored bundle integrity check must keep passing, including its fingerprint-before-evaluation order, so a tampered bundle still fails first. Representative existing test: `evaluates the vendored bundle as THREE revision 187 with RoomEnvironment` in `scripts/demo-janus.test.mjs`.
2. The page-shell structural checks must keep passing, including relative classic scripts, the inline load-failure helper before both external scripts, and the exact title, accessible name, and loading line. Representative existing test: `loads only relative classic scripts and a relative stylesheet that exist on disk` in `scripts/demo-janus.test.mjs`.

## Assumptions

1. The demo script checks for the vendored global before any renderer work: `typeof THREE === 'undefined'` at `demo/janus/soldier.js:20`, followed by the load-failure sentence at `demo/janus/soldier.js:21`.
2. WebGL availability is decided by a trial canvas context: `trialCanvas.getContext('webgl2')` at `demo/janus/soldier.js:9`, with a catch returning false at `demo/janus/soldier.js:10`.
3. Renderer startup errors are caught and shown as the WebGL sentence: `new THREE.WebGLRenderer` at `demo/janus/soldier.js:36` inside the try whose catch shows the WebGL message at `demo/janus/soldier.js:42`.
4. A successful first frame sets the flag before hiding the status slot: `window.janusFirstFrameRendered = true` at `demo/janus/soldier.js:16`, called only after the try block at `demo/janus/soldier.js:47`.
5. The script sizes from the window and renders once on the startup path: `renderer.setSize(window.innerWidth, window.innerHeight, false)` at `demo/janus/soldier.js:37` and `renderer.render(scene, camera)` at `demo/janus/soldier.js:41`.
6. The test file already reads the script text once for all cases: `const SOLDIER_JS` at `scripts/demo-janus.test.mjs:9`.

## Existing functionality

1. The test file already evaluates a script in a fresh context with stubbed globals: `vm.createContext(sandbox)` at `scripts/demo-janus.test.mjs:97` and `runInContext` at `scripts/demo-janus.test.mjs:98`; the new helper follows the same pattern for the demo script.
2. The test file already compiles the demo script as a classic script: `new vm.Script(SOLDIER_JS)` at `scripts/demo-janus.test.mjs:77`; the new cases execute that compiled form instead of only compiling it.
3. The Vitest server project already includes script tests: `scripts/**/*.test.mjs` at `vitest.config.ts:14`, so no test configuration change is needed.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, add a helper that builds the fake document, fake window, and optional fake viewer for one case and runs the demo script in a fresh context, returning the fakes and recorded viewer calls for assertions. Add the four cases from the requirements as separate tests, with the manual-browser-check note beside them. Run `$janissary/scripts/run.mjs check-diff` — the task's `npm --silent run check:diff -- --quiet` equivalent for this change — and confirm the new and existing demo tests pass.
2. Update `product/specs/three-js-soldier-demo.md` with the startup section from requirement 8, in prose describing user-visible behavior only. Run `$janissary/scripts/run.mjs check-diff` again.

## Tests

- `scripts/demo-janus.test.mjs`: missing-global case (requirement 1), trial-context-null case (requirement 2), renderer-throws case (requirement 3), and successful first-frame case (requirement 4), each in a fresh context (requirement 5).
- Preserved behavior entries above name the existing tests that must keep passing (requirement 6).

## Out of scope

- Any change to `demo/janus/soldier.js`, `demo/janus/index.html`, or the vendored bundle.
- Proving real WebGL context creation, rendering quality, rotation, or resize in an automated test; those remain covered by the manual browser check noted beside the new cases.
- Changes under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page change, since no command, flag, or key binding changes.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for the changed test and spec files and the demo tests pass.
- Run `npm --silent run check:diff -- --quiet` as the development check after each implementation step.
- Manual check: read the new cases and confirm each failure sentence, the renderer counts, the sizing call, the first-frame flag, and the hidden status assertion match the requirements, and that the note about the manual browser check sits beside the new cases. A wrong failure sentence or a skipped first-frame flag in the script would make the corresponding new test fail, which is the visible failure this change guards against.
