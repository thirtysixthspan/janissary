# Announce demo status changes accessibly

**Complexity: 2/10** — 1 added line, 1 production file, 4 requirements (p=3.67)

## Goal

Make the demo's loading-to-failure status changes announced to assistive technology, so a screen-reader user in a browser without WebGL or with blocked scripts hears why the viewer failed instead of the page appearing stuck on its loading line.

## Requirements

1. The element carrying `id="janus-status"` in `demo/janus/index.html` is a polite live region, via `role="status"` and `aria-live="polite"`, so text replacements in that slot are announced. (Named work item: "announce demo status changes accessibly"; recorded issue: "Announce the demo's loading and failure status changes accessibly".)
2. The live-region semantics attach to the same status slot whose text is replaced by the inline `janusScriptLoadFailed` helper and by `demo/janus/soldier.js`; neither replacement behavior changes. (Proposal: keep "its text-replacement behavior in the inline janusScriptLoadFailed helper and in demo/janus/soldier.js ... unchanged".)
3. The first successful frame still hides the slot with `display: none`, so no success announcement is expected there. (Proposal: "keeping its ... display none hiding on the first successful frame unchanged".)
4. The canvas accessible name is unchanged. (Proposal: "do not change the canvas accessible name, whose rotating figure arrives in the later animation subplan".)

## Design decisions

- Add `role="status"` and `aria-live="polite"` to the existing `#janus-status` div only; `role="status"` already implies a polite live region, and stating `aria-live="polite"` explicitly matches the recorded proposal and makes the structural assertion unambiguous.
- Make no change to `demo/janus/soldier.js`, the inline helper, or `demo/janus/styles.css`: the announcement follows from the live-region semantics plus the existing `textContent` replacements and the existing `display: none` hiding.
- Assert the live-region attributes in the existing page-shell structural tests in `scripts/demo-janus.test.mjs`, keeping the existing title, canvas-name, loading-line, and failure-sentence assertions passing.

## Preserved behavior

1. The page still carries the exact title, canvas accessible name, and loading line, and must never lose them while gaining the live region; the existing test `carries the exact title, accessible name, and loading line` in `scripts/demo-janus.test.mjs` pins this.
2. The inline load-failure helper still runs before both external scripts, each carrying `onerror`, and still swaps in the load-failure sentence; the existing test `defines the load-failure helper inline before both external scripts, each carrying onerror` pins this.
3. The startup paths still show the load-failure and WebGL-unavailable sentences with no renderer, and hide the status slot on success; the existing tests under `demo/janus soldier.js startup paths` pin this.

## Assumptions

1. The status slot is a plain div with no live-region semantics today: `<div id="janus-status">Loading 3D viewer…</div>` at `demo/janus/index.html:11`.
2. The slot's text is replaced, not appended, by both writers — `document.getElementById('janus-status').textContent` in the inline helper at `demo/janus/index.html:17` and `querySelector('#janus-status').textContent` in `showStatus` at `demo/janus/soldier.js:3` — which is the mutation a polite live region announces.
3. The success path hides the slot only, at `demo/janus/soldier.js:17` (`statusSlot.style.display = 'none'`).

## Existing functionality

1. The structural page-shell assertions in `scripts/demo-janus.test.mjs` already read `demo/janus/index.html` as text and pin the title, canvas name, loading line, and script order; the live-region assertion extends that same mechanism.
2. The startup-path fakes in `scripts/demo-janus.test.mjs` already exercise the load-failure, WebGL-unavailable, renderer-throws, and success outcomes through `runSoldierScript`, so no new harness is needed.

## Implementation steps

1. In `demo/janus/index.html`, add `role="status"` and `aria-live="polite"` to the `#janus-status` div, leaving its id, loading text, the inline helper, the script tags, and the canvas untouched. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development).
2. In `scripts/demo-janus.test.mjs`, extend the page-shell assertions to require `role="status"` and `aria-live="polite"` on the element carrying `id="janus-status"`, keeping the existing assertions passing. Run `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/three-js-soldier-demo.md` under Startup outcomes to state that the message slot is a polite live region announcing loading-to-failure changes, and that the slot is hidden on success so no success announcement occurs. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The `#janus-status` slot in `demo/janus/index.html` becomes a polite live region (`role="status"`, `aria-live="polite"`). Its visible layout, text, and styling do not change: it still shows `Loading 3D viewer…`, then the load-failure or WebGL-unavailable sentence on failure, and is hidden by `display: none` after the first successful frame. A screen reader announces the failure sentences when they replace the loading line; a screen reader may also announce the initial loading text on page load, which is acceptable for a polite status region and is covered by the manual accessibility-tree check. No new surface, control, key binding, or focus behavior is added.

## Tests

- Extend the page-shell structural test in `scripts/demo-janus.test.mjs` so it requires `role="status"` and `aria-live="polite"` on the `#janus-status` element (requirement 1), and confirms the existing title, canvas accessible name, loading line, helper-before-scripts order, and both failure sentences still hold (requirements 2 and 4, preserved behaviors 1–2).
- The existing startup-path tests in the same file pin the unchanged replacement and hiding behavior (requirements 2–3, preserved behavior 3); they must keep passing unchanged.
- Coverage honesty: the structural assertion fails on the current markup (no live-region attributes), which is the regression the fix removes.

## Out of scope

- Any change to the canvas accessible name or to the rotating-figure behavior, which belongs to the later animation subplan.
- Any change to `demo/janus/soldier.js`, the inline failure helper, or styling.
- The second backlog entry (covering the throwing WebGL probe in the startup fakes), which stays in `product/backlog/pull-request.md`.
- Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each change and `$janissary/scripts/run.mjs check-diff` as the plan's build command; all demo structural and startup tests pass.
- Manual check: open `demo/janus/index.html` from a local file in a browser and inspect the accessibility tree — the status slot appears as a polite live region in the loading state; block the vendored script or disable WebGL and confirm the slot's role/live-region semantics remain and its text becomes the matching failure sentence, so assistive technology announces it; on the success path the slot is hidden and no announcement is expected. A missing live region, a changed canvas name, or a visible slot after success shows the edit is incomplete.
