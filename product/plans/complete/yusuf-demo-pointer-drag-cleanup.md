# End Yusuf demo pointer drags when pointer capture is unavailable

**Complexity: 2/10** — ~16 added production lines in 1 file, 4 requirements, and 5 test scenarios (p=4.31)

## Goal

Stop the Yusuf demo's visitor pointer drag from leaving the grab cursor and motion takeover stuck when `canvas.setPointerCapture` is missing or throws and the pointer is released outside the canvas. The drag should still start, movement outside the canvas should continue to turn and tilt the view, and releasing or cancelling the pointer should clear the drag state and end the takeover once. Keep the captured-pointer, keyboard, blur, visibility, and gate behavior unchanged, and cover the fallback and cleanup paths with automated tests and a functional spec.

## Requirements

1. When a primary pointer press starts a drag and `canvas.setPointerCapture` is unavailable or throws, the drag still starts, adds the `is-dragging` class, and begins the motion takeover as before, and temporary window-level `pointermove`, `pointerup`, and `pointercancel` listeners handle the active pointer until the drag ends. (Backlog summary and Proposal)
2. While an uncaptured drag is active, pointer moves delivered outside the canvas continue to turn and tilt the view at the existing 0.5° per horizontal pixel and 0.2° per vertical pixel for the active pointer only, and a `pointerup` or `pointercancel` delivered outside the canvas ends the drag, removes `is-dragging`, and ends the takeover exactly once. (Backlog Issue and Proposal)
3. Temporary window pointer listeners are removed when the drag ends in `stopDrag`, when input is cancelled in `cancelAll` (blur, a hidden visibility change, or a disabled input gate), and when controls are disposed; after disposal no window listeners added by controls remain. (Backlog Proposal)
4. Pointer capture is released only when it was actually acquired. The captured-pointer path keeps its canvas pointer listeners, adds no temporary window pointer listeners, releases capture once on normal drag end, and still ends the drag without releasing again on `lostpointercapture`. (Backlog Issue and Proposal)
5. Regression tests in `scripts/demo-yusuf.test.mjs` exercise a canvas whose `setPointerCapture` is absent or throws, dispatch pointermove and pointerup or pointercancel outside the canvas, and assert that turn and tilt apply, `is-dragging` is removed, `endTakeover` is called once, pointer capture is not released, and no window listeners remain after disposal. The tests also pin the unchanged captured-pointer and `lostpointercapture` paths, keyboard arrow input, blur and visibility cancellation, and status-gate hold/release behavior. (Backlog Proposal and Task Step 4)
6. A new functional spec records the uncaptured pointer drag behavior, cleanup paths, and unchanged captured-pointer, keyboard, blur, visibility, and gate behavior. (Task Step 5)

## Design decisions

- Keep the fix in `demo/yusuf/controls.js`, which owns drag state, capture acquisition and release, the grabbing class, and listener lifecycle. `demo/yusuf/motion.js`, `demo/yusuf/scene.js`, `demo/yusuf/main.js`, and `demo/yusuf/styles.css` need no changes because the takeover and teardown seams already exist.
- Track whether the temporary window pointer listeners are attached with one flag and add or remove the `pointermove`, `pointerup`, and `pointercancel` listeners together. Attach them in `onPointerDown` only when `captured` is false, and remove them in `stopDrag`; `cancelAll` already calls `stopDrag` and `dispose` already calls `cancelAll`, so every cleanup path removes them.
- Reuse the existing pointer handlers for the window listeners. They already filter by the active `drag.pointerId`, return on zero delta, and end the drag by clearing `drag`, so a pointer event that bubbles from the canvas to the window after updating once is harmless on the second call.
- Leave `capturePointer`, `releasePointer`, `onLostCapture`, the keyboard handlers, the gate handler, and the motion and camera seams unchanged. Keep the existing `releaseCapture && active.captured` condition so pointer capture is released only when capture succeeded.
- Add a new `Yusuf demo visitor controls` describe block to `scripts/demo-yusuf.test.mjs` that imports `demo/yusuf/controls.js` directly with `pathToFileURL` because the module has no imports, installs isolated window and document listener stubs that save and restore existing globals, and uses small fakes for the canvas, motion, camera rig, and status objects.
- Create `product/specs/yusuf-demo-visitor-controls.md` with behavior-only prose because no existing spec under `product/specs/` covers visitor controls.

## Preserved behavior

1. The Yusuf demo's static delivery graph and vendored Three.js resources remain unchanged. The existing test `loads only same-origin resources inside demo/yusuf and follows vendor helpers` in `scripts/demo-yusuf.test.mjs` pins the resource graph and vendor validation; the regression to guard against is adding an external reference or new module that breaks delivery validation.
2. The page title, canvas accessible name and description, status text, and assistive-technology live-region attributes remain unchanged. The existing tests `ships the exact title, accessible name, loading line, and failure sentences` and `exposes the status slot as a polite, atomic live region` in `scripts/demo-yusuf.test.mjs` pin them; the regression to guard against is altering markup or text while touching the controls.
3. Scene setup, animation loop, context restoration, studio environment refresh, and disposal remain unchanged. The existing tests `refreshes the studio environment and disposes each replaced target without duplicating studio children` and `refreshes the studio environment before restarting the loop after context restoration` in `scripts/demo-yusuf.test.mjs` pin the scene lifecycle; the regression to guard against is breaking the scene's `controls.dispose()` integration or the animation loop.

## Assumptions

1. `demo/yusuf/controls.js:68-76` defines `capturePointer`, which returns `false` when `canvas.setPointerCapture` is not a function or throws, and `demo/yusuf/controls.js:78-91` records `captured` on `drag` while still starting the drag when it is false. The canvas pointer listeners at `demo/yusuf/controls.js:163-167` are the only pointer listeners, so pointer events outside the canvas never reach them.
2. `demo/yusuf/controls.js:53-60` `stopDrag` unguards `if (drag === null) return;`, clears `drag`, calls `releasePointer` only when `releaseCapture && active.captured`, removes `canvas.classList`'s `GRABBING_CLASS`, and calls `syncInputActive()`. `demo/yusuf/controls.js:62-66` `cancelAll` calls `stopDrag()` and clears `held`, and `demo/yusuf/controls.js:173-185` `dispose` removes all registered listeners and calls `cancelAll()`.
3. `demo/yusuf/controls.js:93-113` has `onPointerMove`, `onPointerUp`, and `onLostCapture` handlers that ignore other pointer IDs, ignore zero movement, and end the drag through `stopDrag`; `demo/yusuf/controls.js:36-42` `syncInputActive` calls `motion.beginTakeover()` and `motion.endTakeover()` only when input activity changes.
4. `demo/yusuf/controls.js:15` `createControls({ canvas, status, motion, cameraRig })` has no import statements and only uses the supplied objects plus the browser globals `addEventListener`, `removeEventListener`, and `document`, so a test can import it directly and stub those globals.
5. `demo/yusuf/motion.js:98-130` defines `beginTakeover`, `endTakeover`, `turnBy`, and `setGateHeld`, and `demo/yusuf/scene.js:110-121` calls `controls.dispose()` during scene disposal, so the controls module is the only place where pointer listener cleanup is missing.
6. `scripts/demo-yusuf.test.mjs:1-5` already imports `path`, `pathToFileURL`, and `describe`, `expect`, `it`; `scripts/demo-yusuf.test.mjs:15` defines `DEMO_DIR`; `scripts/demo-yusuf.test.mjs:82-85` cleans the shared fixture after each test; `scripts/demo-yusuf.test.mjs:4040-4150` shows the existing scratch-module test pattern. No existing test references `createControls` or `pointerdown`.
7. `scripts/diff-checks.mjs:44-58` selects lint for lintable changed files and server tests for changed `scripts/` files; `vitest.config.ts:14` includes `scripts/**/*.test.mjs` in the server project; `package.json:38` defines `test:server`; `eslint.config.mjs:62` enforces the 200-code-line limit, `eslint.config.mjs:121-122` exempts `scripts/**/*.mjs` from that limit, and `eslint.config.mjs:202-207` grants browser globals to `demo/yusuf/**/*.js`. `demo/yusuf/controls.js` has 167 nonblank lines, so the small listener addition stays within the limit.
8. No existing spec under `product/specs/` covers Yusuf visitor controls or motion; the existing `yusuf-demo-*.md` specs cover static delivery, status, capture, model validation, and other subplans, so this fix creates `product/specs/yusuf-demo-visitor-controls.md`.
9. `product/backlog/pull-request.md:5-13` contains the single recorded entry for this fix, so removing it must restore the exact master comment-and-heading skeleton present in `git show master:product/backlog/pull-request.md`.

## Existing functionality

1. `demo/yusuf/controls.js:44-51` already has a guarded `releasePointer` that checks for `canvas.releasePointerCapture` and swallows errors; reuse it for the captured path without changing its guard.
2. `demo/yusuf/controls.js:162-171` and `demo/yusuf/controls.js:173-185` already register and remove listeners with `addEventListener` and `removeEventListener`; extend that same listener bookkeeping for the temporary window pointer listeners.
3. `demo/yusuf/controls.js:36-42` already notifies the motion seam with `motion.beginTakeover()` and `motion.endTakeover()` through `syncInputActive`; reuse it so ending an uncaptured drag ends takeover exactly once.
4. `scripts/demo-yusuf.test.mjs` already owns the Yusuf demo's Vitest server suite, fixture cleanup, and scratch-module import style; add the new controls tests and local stubs there rather than creating a separate test file.
5. `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the verification commands already used by this branch's fixes for demo-only and test-script changes.

## Implementation steps

1. In `demo/yusuf/controls.js`, add a flag and small helpers for the temporary window-level `pointermove`, `pointerup`, and `pointercancel` listeners. In `onPointerDown`, attach them when `captured` is false; in `stopDrag`, remove them before finishing drag cleanup; leave the existing canvas listeners, keyboard/blur/visibility/gate handlers, and `releaseCapture && active.captured` release condition unchanged so `cancelAll` and `dispose` clean up through `stopDrag`. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm lint passes.
2. In `scripts/demo-yusuf.test.mjs`, add a `Yusuf demo visitor controls` describe block and isolated DOM/event helpers that save and restore touched globals. Use recorded window and document listener registries, a fake canvas with classList, add/removeEventListener, and optional throwing or working pointer capture methods, and fake motion, cameraRig, and status objects. Cover an absent `setPointerCapture`, a throwing `setPointerCapture`, window-delivered pointermove and pointerup or pointercancel, the unchanged captured-pointer, lostpointercapture, keyboard, blur, visibility, and gate paths, and removal of all window listeners after dispose. Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs`, confirming every existing and new test passes; the fallback assertions would fail against the unfixed canvas-only listener registration because window pointer events would never reach the drag handlers.
3. Create `product/specs/yusuf-demo-visitor-controls.md` with behavior-only sections describing pointer drag fallback when capture is unavailable, cleanup on release, cancellation, and disposal, release only when capture was acquired, and unchanged captured-pointer, keyboard, blur, visibility, and gate behavior. Run `$janissary/scripts/run.mjs check-diff`.
4. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md` restoring the exact master comment-and-heading skeleton because no entries remain, inspect the diff, and commit with `$janissary/scripts/run.mjs pr-commit`. Push to `demo/yusuf-bayraktar-threejs` per Step 8 with the bounded pull-rebase-and-push retry, and confirm PR #2655 remains open with its head matching `HEAD`.

## Tests

- `scripts/demo-yusuf.test.mjs`, new `Yusuf demo visitor controls` describe block:
  - Missing `setPointerCapture`: a canvas pointerdown starts the drag and takeover; a window pointermove delivered outside the canvas applies 0.5° per horizontal pixel to turning and 0.2° per vertical pixel to tilt; a window pointerup removes `is-dragging`, calls `endTakeover` once, removes the temporary window listeners, and does not call `releasePointerCapture`; `dispose` leaves no window listeners (requirements 1–4).
  - Throwing `setPointerCapture`: a capture attempt that throws still starts the drag and attaches window listeners; window pointermove and pointercancel apply movement and end the drag once, remove the temporary listeners, and do not call `releasePointerCapture` (requirements 1–4).
  - Captured-pointer path: a working `setPointerCapture` adds no temporary window pointer listeners; canvas pointermove and pointerup apply movement, release capture once, clear `is-dragging`, and end takeover once; `lostpointercapture` ends the drag without calling release again (requirements 4 and 5).
  - Cancellation and keyboard paths: an uncaptured drag is ended by window blur, a hidden visibility change, a disabled status gate, and `dispose`, with cleanup removing the temporary window pointer listeners, clearing `is-dragging`, and calling `endTakeover` once each time; after `dispose` no window listeners remain; a plain arrow key press and release still turns and ends takeover (requirements 3 and 5).
- Keep every existing test in `scripts/demo-yusuf.test.mjs` passing unchanged, including static delivery, page text and live region, model validation, vendor pin, and scene lifecycle tests (preserved behavior 1–3).
- Before the fix, window pointer events never reach the canvas-only listeners, so the fallback tests fail on turn/tilt, `is-dragging`, `endTakeover`, and window-listener cleanup assertions; after the fix all new and existing tests pass.
- Read `product/specs/yusuf-demo-visitor-controls.md` and confirm it describes the behavior without code, file paths, or implementation details (requirement 6).

## Out of scope

- Changing keyboard turn or tilt rates, minimum steps, modifier filtering, tilt bounds, camera framing, motion resume timing, capture URL parsing, status text or markup, or cursor styles.
- Changing captured-pointer drag behavior beyond keeping it unchanged.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Changing `demo/yusuf/yusuf.glb`, Blender source, vendored Three.js files, `package.json`, `package-lock.json`, `src/`, or `web/`.
- Resolving any other backlog entry or changing the pull request title or description.
- Adding automated browser or WebGL tests beyond the Node controls tests in `scripts/demo-yusuf.test.mjs`.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) after each implementation step and confirm lint and selected checks pass.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm all existing tests and the new controls tests pass. Confirm the fallback tests fail against the old canvas-only listener behavior because pointer events dispatched on the window never reach the canvas handlers.
- Inspect `git diff` and `git status` to confirm only `demo/yusuf/controls.js`, `scripts/demo-yusuf.test.mjs`, `product/specs/yusuf-demo-visitor-controls.md`, the plan under `product/plans/complete/`, and the drained `product/backlog/pull-request.md` changed.
- Manual browser check: serve `demo/yusuf/` from a loopback static server kept out of the repository, remove or disable `setPointerCapture` on the canvas in the browser, press on the canvas and move outside it, then release outside the canvas; confirm turning and tilting continue while moving, `is-dragging` clears on release, the grab cursor returns, and the automatic turn resumes after the normal wait. Record the browser and any limitation honestly if pointer-capture removal cannot be simulated.
- Read `product/specs/yusuf-demo-visitor-controls.md` and confirm it describes the uncaptured drag fallback and unchanged behavior in behavior-only prose.
