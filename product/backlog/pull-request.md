<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle drag cleanup when pointer capture is unavailable so releasing outside the canvas cannot leave takeover active.

Existing Issue: In `demo/yusuf/controls.js`, when `canvas.setPointerCapture` is missing or throws, `capturePointer` returns false and the drag still starts, but pointermove, pointerup, and pointercancel are registered only on the canvas, so a pointer released outside the canvas never clears `drag`, the `is-dragging` class, or the motion takeover. Severity: 3/10

Existing Risk: 3/10 - On an environment where pointer capture fails, dragging off the canvas leaves the grab cursor stuck and the automatic turn paused until a window blur, visibility change, or a later click on the canvas.

Proposal Risk: 1/10 - Listening for the active drag on the window when capture was not acquired clears the state on a release outside the canvas while leaving the normal captured-pointer path unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "end visitor pointer drags when capture is unavailable". In `demo/yusuf/controls.js`, keep the canvas pointer listeners for the captured path, and when `capturePointer` returns false, attach temporary window-level pointermove, pointerup, and pointercancel listeners for the active pointer so movement and release outside the canvas still update and end the drag; remove those listeners in `stopDrag`, `cancelAll`, and `dispose`, and release pointer capture only when it was actually acquired. Add a controls test in `scripts/demo-yusuf.test.mjs` with a canvas whose `setPointerCapture` is absent that dispatches pointermove and pointerup outside the canvas and asserts the turn and tilt still apply, `is-dragging` is removed, `endTakeover` is called once, and no window listeners remain after dispose. Keep the existing captured-pointer, keyboard, blur, visibility, and gate behavior unchanged and verify with `npm run test:server -- scripts/demo-yusuf.test.mjs`.
