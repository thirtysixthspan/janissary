# Announce Yusuf demo status changes to assistive technology

**Complexity: 2/10** — ~1 added line across 1 production file, 4 requirements, and 2 test scenarios (p=3.57)

## Goal

Expose the Yusuf demo's existing status slot as a polite, atomic live region so screen-reader users hear when the viewer is loading, fails to obtain WebGL, loses its drawing context, fails to load, or becomes ready instead of silently missing the status and failure messages. Keep the visible status text, data attributes, hidden transitions, inline boot watchdog, state controller, and input gate unchanged.

## Requirements

1. The status slot in `demo/yusuf/index.html` carries `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` so assistive technology announces the whole status sentence when its text changes for the loading, WebGL-unavailable, context-loss, load-failure, and running transitions. This comes from the review finding "Announce loading and failure status changes to assistive technology." and its proposal to "add role=\"status\" and aria-live=\"polite\" (with aria-atomic=\"true\" if desired) to the #status slot".
2. The status slot keeps its existing `id`, class, `data-webgl-failure` and `data-load-failure` attributes, initial `Loading 3D viewer…` text, hidden transitions, and inline boot watchdog unchanged; the visual status behavior does not change. This comes from the proposal "keeping its data attributes, initial loading text, hidden transitions, and inline boot watchdog unchanged" and "existing visual status behavior must not change".
3. The page text and accessibility tests in `scripts/demo-yusuf.test.mjs` select the status element and assert its live-region attributes while the existing exact title, accessible name, loading line, failure sentence, and control/tabindex assertions keep passing and the exact loading and failure text counts are preserved. This comes from the proposal "Extend the page text and accessibility test in scripts/demo-yusuf.test.mjs to select the status element and assert both attributes while preserving the exact loading and failure text counts."
4. A functional spec records that the Yusuf demo status slot's loading, failure, context-loss, and running updates are announced to assistive technology as polite, atomic status messages without changing the visible status behavior.

## Design decisions

- Add `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` to the one static `#status` div in `demo/yusuf/index.html` rather than creating a separate live-region element. The slot exists from initial parse and `demo/yusuf/status.js` and the inline boot watchdog both mutate its `textContent` and `hidden` properties on the same node, so the live-region semantics stay attached through every state transition and each sentence is announced whole.
- Keep the polite live-region behaviour and explicit atomic announcement from the review proposal; use `role="status"` with `aria-live="polite"` and `aria-atomic="true"` so the finding's missing live-region role and `aria-live` attribute are both present and the whole replacement sentence is announced.
- Leave `demo/yusuf/status.js`, `demo/yusuf/styles.css`, `demo/yusuf/main.js`, `demo/yusuf/scene.js`, `demo/yusuf/viewer.js`, and the inline boot watchdog unchanged; the accessibility semantics belong on the static slot attributes and require no script or style changes.
- Add a focused test case in the existing `Yusuf demo page text and accessibility` describe block in `scripts/demo-yusuf.test.mjs` that selects the `#status` element from `demo/yusuf/index.html` and asserts `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` through the existing `htmlAttribute` helper, leaving the existing exact-text test and its occurrence-count assertions unchanged.
- Create `product/specs/yusuf-demo-status-announcements.md` with behavior-only prose describing the screen-reader announcements and unchanged visible states, without code, file paths, or implementation details.

## Preserved behavior

1. The exact document title `Janissary`, canvas accessible name and description, single `Loading 3D viewer…` line with the single ellipsis character, and one occurrence each of the WebGL-unavailable and load-failure sentences remain unchanged; the existing test `ships the exact title, accessible name, loading line, and failure sentences` in `scripts/demo-yusuf.test.mjs` pins them, and adding text, duplicating a sentence, replacing `…` with three periods, adding focusable controls, or adding `tabindex` must fail.
2. The status controller continues to read the loading, WebGL-failure, and load-failure strings from the slot's data attributes, exposes `isInputEnabled` and `onInputEnabledChange`, and contains no embedded status literals; the existing test `ships the exact title, accessible name, loading line, and failure sentences` pins those status source checks, and moving the strings into `status.js` or breaking the input-gate API must fail.
3. The page continues to load only same-origin resources inside `demo/yusuf/` with its vendored Three.js import map and script ordering intact; the existing tests `loads only same-origin resources inside demo/yusuf and follows vendor helpers` and `fails delivery for an external runtime target in a scratch copy` pin it, and adding an external target or breaking the import-map order must fail.

## Assumptions

1. The current status slot at `demo/yusuf/index.html:20` is `<div id="status" class="status" data-webgl-failure="This demo requires WebGL, which is unavailable in this browser." data-load-failure="This demo could not load its 3D viewer.">Loading 3D viewer…</div>` with no `role`, `aria-live`, or `aria-atomic` attribute.
2. `demo/yusuf/status.js:15-19` updates the slot with `slot.hidden = false; slot.textContent = message; setInputEnabled(false);`, and `showRunning` at `demo/yusuf/status.js:47-51` sets `slot.hidden = true; slot.textContent = ''; setInputEnabled(true);`, so both failure transitions and the running transition mutate the same static node that carries the live-region attributes.
3. The inline boot watchdog at `demo/yusuf/index.html:21-66` obtains the slot with `document.getElementById('status')`, writes `slot.textContent = slot.getAttribute('data-load-failure')`, and sets `slot.hidden = false` on failure, preserving the same static node and its attributes.
4. `scripts/demo-yusuf.test.mjs:409-413` already defines `htmlAttribute(attributes, name)` to parse double-quoted, single-quoted, and unquoted attribute values, so the new accessibility test can reuse it without adding another parser.
5. `scripts/demo-yusuf.test.mjs:1358-1385` already contains the `Yusuf demo page text and accessibility` describe block and the exact-text test that must keep its current assertions and string occurrence counts.
6. No existing spec under `product/specs/` covers the Yusuf demo page status shell or its assistive-technology announcements; `product/specs/yusuf-demo-model-validation.md` and the other `yusuf-*.md` specs cover model and source behavior only, so this fix creates a new spec for the status announcements.
7. `scripts/diff-checks.mjs:52` and `scripts/diff-checks.mjs:58` select server tests when changed files start with `scripts/`, and `vitest.config.ts:14` includes `scripts/**/*.test.mjs` in the server project, so `npm --silent run check:diff -- --quiet` and a direct `npm run test:server -- scripts/demo-yusuf.test.mjs` both run the changed test file.

## Existing functionality

1. The single `#status` element at `demo/yusuf/index.html:20` already carries the data attributes and initial loading text and is updated in place by the status controller and inline watchdog; extend that element's attributes in place.
2. `createStatusController` at `demo/yusuf/status.js:1-54` already routes loading, WebGL-unavailable, context-loss, load-failure, and running transitions through `slot.textContent` and `slot.hidden`; reuse it unchanged.
3. `htmlAttribute` at `scripts/demo-yusuf.test.mjs:409-413` and the `Yusuf demo page text and accessibility` tests at `scripts/demo-yusuf.test.mjs:1358-1385` already inspect `demo/yusuf/index.html` markup and status source; reuse the helper and describe block for the new assertions.
4. `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification commands used by the demo test file and its prior fix plans.

## Implementation steps

1. In `demo/yusuf/index.html`, add `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` to the existing `#status` element while leaving its `id`, class, data attributes, initial `Loading 3D viewer…` text, surrounding markup, styles, state controller, and inline boot watchdog unchanged. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and confirm lint passes.
2. In `scripts/demo-yusuf.test.mjs`, add a test in the `Yusuf demo page text and accessibility` describe block that selects the `#status` element from `demo/yusuf/index.html` and asserts `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` with `htmlAttribute`, leaving the existing exact-text test and all existing occurrence-count assertions unchanged. Run `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs`, confirming lint and all existing and new tests pass.
3. Create `product/specs/yusuf-demo-status-announcements.md` describing the status slot's polite, atomic screen-reader announcements for loading, WebGL-unavailable, context-loss, load-failure, and running states while keeping the visible status behavior unchanged. Run `npm --silent run check:diff -- --quiet`.
4. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, and remove the resolved first entry from `product/backlog/pull-request.md` while leaving the remaining entries byte-for-byte unchanged. Verify the diff, commit, and push to the PR branch.

## UI design

1. **Status messages.** The existing centered, muted status slot remains visually unchanged in placement, typography, maximum width, layout, hidden state, and pointer behavior. It shows the initial `Loading 3D viewer…` line while loading, the existing WebGL-unavailable sentence for WebGL or context-loss failures, the existing load-failure sentence for load failures, and clears and hides itself when the first successful draw reaches running.
2. **Accessibility.** The status slot is exposed as a polite, atomic status live region so screen readers announce the complete current sentence whenever the loading, WebGL-unavailable, context-loss, load-failure, or running transition replaces its text. The slot stays plain text and non-focusable, no controls or focusable elements are added, focus never moves, and the canvas accessible name, description, and visually hidden description element stay unchanged.

## Tests

- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo page text and accessibility`: add a test that selects the `#status` element in `demo/yusuf/index.html` and asserts `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` (requirement 1). Before the fix the element has none of those attributes, so this test fails; after the fix it passes.
- Keep the existing exact-text test in `scripts/demo-yusuf.test.mjs` unchanged and passing: it pins the exact title, accessible name and description, single loading line with `…`, both failure sentences each appearing once, the `status.js` data-attribute reads and input-gate API, no status literals in `status.js`, and the absence of controls and `tabindex` (requirement 2 and preserved behavior 1 and 2).
- Keep the static delivery and accessibility tests in `scripts/demo-yusuf.test.mjs` passing: the same-origin resource graph, import-map ordering, vendor checks, model deliverable checks, and page text assertions must remain green (requirement 2 and preserved behavior 3).
- Manual check: serve `demo/yusuf/` from a loopback static server outside the repository and inspect the served page's loading, WebGL-unavailable or load-failure, and running states in the browser accessibility tree; confirm the `#status` slot is exposed as a polite, atomic status region and its text changes are announced while the visible status behavior is unchanged.

## Out of scope

- Changing the visual styling, status text, state machine, input gate, or inline boot watchdog behavior in `demo/yusuf/status.js`, `demo/yusuf/styles.css`, `demo/yusuf/main.js`, `demo/yusuf/scene.js`, `demo/yusuf/viewer.js`, or the inline script in `demo/yusuf/index.html`.
- Adding controls, focusable elements, keyboard bindings, or changing the canvas accessible name or description.
- Changing `demo/yusuf/yusuf.glb`, the Blender scripts, vendored Three.js assets, `package.json`, `package-lock.json`, `src/`, or `web/`.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/` pages, since no command, flag, or key binding changes.
- Resolving the other entries in `product/backlog/pull-request.md` or changing the PR description.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) and confirm lint passes for the changed files and the selected server tests pass.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm the new live-region attribute test and every existing deliverable, validator, static delivery, vendor, and accessibility test pass.
- Confirm the regression is real: before adding the attributes the new status test fails because `role`, `aria-live`, and `aria-atomic` are absent from `#status`; after the change all three assertions pass and the existing exact-text counts remain unchanged.
- Serve `demo/yusuf/` from a loopback static server kept out of the repository, one that sends `.js` with a JavaScript MIME type, and inspect the served page's loading, failure, and running states in a browser accessibility tree. Confirm `#status` is exposed as a polite, atomic status live region with the loading line, the WebGL-unavailable or load-failure sentence, and a cleared hidden running state, and confirm the visible status behavior is unchanged; record any unavailable browser or accessibility-inspection limitation honestly.
- Read `product/specs/yusuf-demo-status-announcements.md` and confirm it describes the polite, atomic status announcements and unchanged visible behavior using prose without code, file paths, or implementation details.
