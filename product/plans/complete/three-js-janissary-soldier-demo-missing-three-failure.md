# Show a load failure when the Three.js global is missing

**Complexity: 2/10** — ~8 added lines in one file, 3 requirements, 2 test scenarios (p=3.75)

## Goal

When `demo/janus/vendor/three-0.187.0/three.global.js` loads without defining the `THREE` global (a damaged or intercepted bundle), `startViewer` returns silently and the status slot stays on `Loading 3D viewer…` forever. Route that dead end to the existing failure display so the visitor sees a load-failure sentence instead of a permanent loading line. This resolves the first recorded pull-request review item of #2647.

## Requirements

1. When the `THREE` global is undefined at startup, the status slot shows exactly `This demo could not load its 3D viewer.` and its `data-state` leaves `loading` for `load-failed`; the slot stays visible.
2. The missing-global failure never overwrites a state another writer already set: a slot already at `load-failed`, `webgl-failed`, or `ready` keeps its state and text.
3. The existing behavior is unchanged: a failing WebGL probe still shows the WebGL sentence, the inline `viewerScriptFailed()` helper still shows the load-failure sentence, and a successful first frame still sets `ready` and hides the slot.

## Design decisions

- Add a sibling writer `showLoadFailure(status)` beside `showWebGLFailure(status)` instead of reusing the WebGL writer, because a missing library is not a WebGL problem and the WebGL sentence would mislead. Both writers keep the same `status.dataset.state !== 'loading'` guard, so `data-state` stays the single source of truth and the first message wins (see `product/plans/complete/three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md`).
- Reuse the exact load-failure sentence the inline helper already shows, so the page has one sentence per failure kind and the existing `LOAD_FAILURE_TEXT` assertion in `scripts/demo-janus.test.mjs` keeps covering both writers.
- Keep the order inside `startViewer` unchanged: the `viewer`/`status` lookups and the missing-`THREE` check still run before the WebGL probe, so no probe canvas is created without a library.

## Preserved behavior

1. A failing WebGL probe still writes `webgl-failed` with `This demo requires WebGL, which is unavailable in this browser.`; the existing `reports WebGL failure from the probe without constructing a renderer` test pins it and must keep passing.
2. The inline helper still writes `load-failed` from `loading` only; `reports a load failure only from the loading state` pins it and must keep passing.
3. The page still carries both exact failure sentences; `carries both exact failure sentences` pins it and must keep passing.

## Assumptions

1. `startViewer` runs after both external scripts, so a missing `THREE` is observable there: `demo/janus/index.html:21-22` loads the vendor script, then `soldier.js`.
2. The status slot is visible while loading, so writing the text is enough and no `hidden` change is needed: `demo/janus/styles.css:31-49` positions `.status` and hides it only under `.status[hidden]`.

## Existing functionality

1. `showWebGLFailure` (`demo/janus/soldier.js:2-6`) already owns the loading-state guard and the state/text write; the new writer follows its shape.
2. The inline `viewerScriptFailed` helper (`demo/janus/index.html:14-19`) already owns the load-failure sentence for script load errors.
3. The Vitest `server` project runs `scripts/**/*.test.mjs` (`vitest.config.ts:14`), so extending `scripts/demo-janus.test.mjs` needs no config change.

## Implementation steps

1. In `demo/janus/soldier.js`, add `showLoadFailure(status)` beside `showWebGLFailure`: guard on `status.dataset.state !== 'loading'`, then set `status.dataset.state = 'load-failed'` and `status.textContent = 'This demo could not load its 3D viewer.'`. Replace the `if (typeof THREE === 'undefined') return;` early return with a call to it followed by `return`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **States.** The status slot keeps its centered muted text over the studio backdrop. With a missing Three.js global it reads `This demo could not load its 3D viewer.` instead of staying on `Loading 3D viewer…`; the slot remains visible because no successful frame can hide it.
2. **Accessibility.** The slot stays a polite live region (`role="status"`), so the failure sentence is announced when it replaces the loading line.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project):
  - Missing Three.js global (requirements 1-2): evaluates `soldier.js` in a `node:vm` context whose `document.querySelector` returns a fake viewer and a fake status (starting at `loading` with the loading text), whose `document.createElement` throws, and which defines no `THREE`; asserts nothing throws, `dataset.state` is `load-failed`, `textContent` is the load-failure sentence, and `hidden` is false. Then evaluates the script against statuses already at `load-failed`, `webgl-failed`, and `ready` with distinct text and asserts each keeps its state and text.
  - Preserved behavior: the existing WebGL-probe, inline-helper, and exact-sentence tests stay unchanged and must pass.

## Out of scope

- Reusing or renaming `showWebGLFailure`, and the post-ready resize failure work recorded as the second pull-request entry.
- Unhiding the status slot on a late failure; no state can be `ready` before `startViewer` reaches the missing-global check.
- Any change to `index.html`, `styles.css`, or the vendored bundle.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes and `scripts/demo-janus.test.mjs` passes.
- Manual: open `file:///…/demo/janus/index.html` with `demo/janus/vendor/three-0.187.0/three.global.js` temporarily replaced by an empty file, confirm the centered text reads exactly `This demo could not load its 3D viewer.` instead of the loading line, then restore the bundle. A stuck `Loading 3D viewer…` is a failure.
