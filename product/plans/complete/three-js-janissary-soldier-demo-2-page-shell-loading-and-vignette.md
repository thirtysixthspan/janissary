# Add the file-based demo page shell with studio backdrop, loading and failure states, and vignette

**Complexity: 5/10** — ~220 added lines, 13 requirements, 9 scenarios (p=5.50)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. This is the second subplan in build order, after `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md`, which supplies the vendored `THREE` global and the demo ESLint block. Make `demo/janus/index.html` open directly from disk in a browser as a passive, full-viewport showcase: a titled, accessible canvas over a dark charcoal-to-black studio backdrop, one centered status slot that shows the loading line, hides on the first rendered frame, and swaps to the exact WebGL or script-load failure sentence, plus the CSS vignette. It creates the first `demo/janus/soldier.js` bootstrap (WebGL detection, renderer creation, viewport sizing, and the first frame) that later subplans extend with the figure, studio, and motion. No server, network, or runtime build is involved.

## Requirements

1. The page lives at `demo/janus/index.html` with its static assets alongside it: `demo/janus/styles.css`, `demo/janus/soldier.js`, and the vendored Three.js global at `demo/janus/vendor/three-0.187.0/three.global.js`.
2. The page opens directly from a local file with no server and no runtime build: `index.html` links its relative stylesheet and loads the vendored global script and `soldier.js` as relative classic `<script src>` scripts, with no `type="module"` and no import map.
3. Runtime loading is offline-only: the page loads no image, font, or JSON file, and `soldier.js` uses no `fetch`, `XMLHttpRequest`, dynamic `import()`, `TextureLoader`, or `GLTFLoader`.
4. The page is a passive showcase with no visitor controls: no camera controls, pause control, buttons, sliders, pointer or keyboard handlers, or focusable elements.
5. The browser tab title is exactly `Janissary`.
6. The canvas has the accessible name `Rotating 3D rendering of a Janissary soldier`, exposed as an image through `role="img"` and `aria-label` on the canvas element.
7. The page shows no visible on-page text apart from the centered loading or failure message in the status slot.
8. While the scripts and scene load, the status slot shows the muted line `Loading 3D viewer…`, using the single-character ellipsis U+2026; after the first successful frame the slot is hidden.
9. When WebGL is unavailable or the renderer fails to start, the page keeps its styled studio background and the status slot shows exactly `This demo requires WebGL, which is unavailable in this browser.` instead of a blank page.
10. If the vendored Three.js script or `soldier.js` fails to load, the status slot shows exactly `This demo could not load its 3D viewer.` instead of leaving a blank page or the loading line forever.
11. The canvas fills the viewport with no scrollbars at any window size, including narrow portrait.
12. The staging backdrop is a full-viewport charcoal-to-black radial gradient served by CSS, with the WebGL canvas transparent so the backdrop shows behind the scene.
13. A vignette element `<div class="vignette" aria-hidden="true">` sits above the canvas and below the status slot, has `pointer-events: none`, and its CSS radial gradient stays fully transparent across the central 55% of the viewport's shorter side and darkens to about 45% black at the corners, following the viewport on resize.

## Design decisions

- One HTML file, one stylesheet, one classic app script. `index.html`'s body ends with an inline classic helper script, then the vendored global script, then `soldier.js`, each external one carrying `onerror="viewerScriptFailed()"`. The helper is defined first so the handler always resolves, and the scripts sit after the canvas, vignette, and status element so `soldier.js` can query them immediately without a `DOMContentLoaded` listener. No bundler, module loader, or dev server is introduced, because module scripts are fetched with CORS and fail from `file://` (Assumption 4).
- The canvas is `id="viewer"` with `role="img"` and the accessible name, no fallback content, and no `tabindex`. The status slot is `id="status"` with `role="status"` (a polite live region) and `data-state="loading"`. The vignette is a sibling `div` with class `vignette`. `soldier.js` looks up `viewer` and `status` by id; the vignette needs no id.
- `data-state` on the status slot is the single source of truth, starting at `loading`. Every writer transitions only from `loading`: the inline helper `viewerScriptFailed()` sets `load-failed` with the load-failure sentence; `soldier.js` sets `webgl-failed` with the WebGL sentence, or `ready` on the first frame and then sets the slot's `hidden` attribute. A late script error or a second failure therefore never overwrites a working scene or a more specific message. The stylesheet carries an explicit `.status[hidden] { display: none; }` rule so a later display rule cannot resurrect the slot.
- The status slot is centered with fixed positioning and a translate transform, capped to a readable width, with padding and centered text so the sentence wraps on narrow viewports. It sits above the vignette, which never dims it.
- Each external script tag's `onerror` calls the one inline helper. When the vendor script fails, `soldier.js` still runs, so its startup begins with `typeof THREE === 'undefined'` and returns without touching the slot, leaving the helper's message in place.
- `soldier.js` probes for a WebGL 2 context on a detached probe canvas before constructing anything, because three@0.187.0 renders only through WebGL 2 and probing the visible canvas would fix its context attributes before the renderer requests antialiasing and alpha. A null probe, a `WebGLRenderer` constructor throw, or a first-frame throw all route to the WebGL failure sentence and stop.
- This subplan creates the renderer and owns canvas sizing: `WebGLRenderer` on the `viewer` canvas with antialiasing, an alpha canvas, sRGB output color space, and the `high-performance` preference; pixel ratio `Math.min(devicePixelRatio, 2)`; a `ResizeObserver` reading the canvas's CSS box and calling `setSize(width, height, false)`. The stylesheet, not the renderer, sets the displayed canvas size. The first frame renders an empty scene through a placeholder perspective camera. The studio floor, lights, and the framed camera belong to `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`; the animation loop is introduced by `three-js-janissary-soldier-demo-10-resting-idle.md` and the rotation belongs to `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md`. This subplan renders once at startup and again on resize, and starts no animation loop.
- All `THREE` and DOM access stays inside functions, and the script starts only when `document` exists, so later subplans can evaluate it in a bare `node:vm` context to call pure functions (for example `idlePose` in `three-js-janissary-soldier-demo-10-resting-idle.md`).
- `html` and `body` are full height with zero margin and `overflow: hidden`; the canvas is fixed at every inset, `display: block`, and 100% wide and tall, which removes the inline-canvas baseline gap that would otherwise create scrollbars. The vignette and status slot are fixed too, and source order paints them above the canvas without `z-index`.
- The backdrop is a CSS radial gradient on `body` over a black `html`, and the canvas stays transparent so it shows through. Text uses a system sans-serif stack, so no font file loads.
- The vignette is a pure-CSS radial gradient sized in viewport units so it follows resize with no listener, with `pointer-events: none`. It costs nothing per frame and does not affect the transparent canvas that the later compare script captures.
- The canvas is an image in the accessibility tree, the document title is exact, the status slot announces failures, and no element is focusable.

## Preserved behavior

1. The vendored bundle keeps evaluating as a classic script that exposes `THREE.REVISION === '187'` and a `RoomEnvironment` function. The vendor group in `scripts/demo-janus.test.mjs`, created by `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md`, pins it and must keep passing: this subplan appends its groups and never deletes or loosens those assertions.

## Assumptions

1. The base repository has no `demo/` directory (`ls demo` prints `No such file or directory`); by this subplan's turn, `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md` has created `demo/janus/vendor/three-0.187.0/three.global.js` and the `demo/janus/soldier.js` ESLint block.
2. The vendored global bundle exposes `THREE` as a classic global (and `RoomEnvironment`, which later subplans use), so the page needs no module syntax. (`demo/janus/vendor/three-0.187.0/three.global.js`.)
3. Chrome treats `file://` pages strictly: `fetch` fails from them, and an image loaded from a `file:` URL counts as cross-origin for `texImage2D`, which is why the page loads no image, font, or JSON at run time. (https://hacks.mozilla.org/2011/06/cross-domain-webgl-textures-disabled-in-firefox-5/.)
4. Classic scripts are the settled delivery choice for the file-based page: a module script is fetched with CORS and fails from `file://`, so `index.html` uses no `type="module"` and no import map. (User answer, Phase 3: "Prebuilt vendor global + hand-written classic app script".)
5. Embedded page viewing in the app accepts only `http`/`https` addresses, so the demo is opened as a local file in a browser tab, not through the app server. (`product/specs/embedded-web-page.md:39` "Only `http` and `https` addresses are viewable".)
6. The root ESLint flat config ignores `temp/` and, after `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md`, `demo/janus/vendor/`, and gives `demo/janus/soldier.js` its browser/script block. HTML and CSS are not lintable, so only `demo/janus/soldier.js` and `scripts/demo-janus.test.mjs` are linted. (`eslint.config.mjs:210` `ignores: [...]`; `scripts/diff-checks.mjs:11` `LINTABLE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/`.)
7. The Vitest `server` project includes `scripts/**/*.test.mjs`, so extending `scripts/demo-janus.test.mjs` runs under `check-diff` with no test-config change. (`vitest.config.ts:14` `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`.)
8. Files under `scripts/` are exempt from the 200-line limit, so the shared test file can grow across subplans. (`eslint.config.mjs:121-122` `files: ['scripts/**/*.mjs']`, `rules: { 'max-lines': 'off' }`.)

## Existing functionality

1. The vendored `THREE` global from `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md` is the only library the page loads; no npm dependency or module loader is added.
2. The Vitest `server` project (`vitest.config.ts:14`) hosts the structural assertions in `scripts/demo-janus.test.mjs`, including the vendor group already there.
3. The root ESLint flat config, extended in `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md`, covers `demo/janus/soldier.js` as a browser classic script with a read-only `THREE` global.

## Implementation steps

1. Add `demo/janus/index.html` with the markup contract: UTF-8 and viewport meta, exact title, relative stylesheet link, the `viewer` canvas with `role="img"` and the accessible name, the vignette element, the `status` slot with the loading line and `data-state="loading"`, then the inline `viewerScriptFailed` helper, the vendored global script, and `soldier.js`, with both external tags carrying `onerror`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `demo/janus/styles.css`: full-viewport no-scroll layout, charcoal-to-black radial backdrop, transparent canvas sizing, system-font status typography, the vignette gradient with `pointer-events: none`, and the `.status[hidden]` guard. Run `$janissary/scripts/run.mjs check-diff`.
3. Add `demo/janus/soldier.js`: the guarded `startViewer` entry, `viewer`/`status` lookups, the `typeof THREE === 'undefined'` early return, the detached WebGL 2 probe, the renderer with its options, pixel ratio, `ResizeObserver` sizing, the empty-scene first frame through the placeholder camera, and the status transitions (`webgl-failed`, and `ready` plus hidden). Run `$janissary/scripts/run.mjs check-diff`.
4. Extend `scripts/demo-janus.test.mjs` with the loading/offline, passive, exact-text, status-transition, classic-script, and viewport/vignette groups, keeping the vendor group intact. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Surface and layout.** One standalone page under `demo/janus/`: a single full-viewport `<canvas>` over the CSS radial studio gradient, with no scrollbars, header, footer, or control surface. The vignette darkens the corners above the canvas, and the centered status slot sits above the vignette.
2. **States.** The status slot shows `Loading 3D viewer…` in muted light sans-serif text until the first successful frame hides it; it shows `This demo requires WebGL, which is unavailable in this browser.` when WebGL is unavailable or renderer startup fails; it shows `This demo could not load its 3D viewer.` when a classic script fails to load. The styled backdrop remains in every state, and the first message wins.
3. **Interaction.** Passive viewing only. Nothing is focusable, no pointer or key handlers exist, and Escape has no special behavior.
4. **Keyboard and accessibility.** The canvas is an image named `Rotating 3D rendering of a Janissary soldier`, the document title is exactly `Janissary`, the status slot is a polite live region, and the vignette is `aria-hidden="true"`.
5. **Visual consistency.** No existing page style is reused; the studio look is self-contained and starts with the dark museum backdrop and corner vignette.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project via `vitest.config.ts:14`), appending groups after the untouched vendor group:
  - File-based loading and offline assets (requirements 1–3): `index.html` has exactly one stylesheet link with a relative `href`, exactly two external scripts with relative `src` (vendor first, `soldier.js` second, each with an `onerror` calling `viewerScriptFailed`), exactly one inline script placed before both, no `type="module"`, no import map, no `<img>`, and no `http://`/`https://` URL; every relative `href`/`src` resolves to an existing file under `demo/janus/`; `styles.css` contains no `url(`; `soldier.js` contains no `fetch`, `XMLHttpRequest`, `import(`, `TextureLoader`, `GLTFLoader`, `.png`, `reference/`, or `agent-images`.
  - Passive showcase (requirement 4): `index.html` contains no `button`, `a`, `input`, `select`, `textarea`, `tabindex`, `contenteditable`, or inline pointer/key/wheel/touch handler; `soldier.js` references no `OrbitControls`, `PointerLockControls`, or `TrackballControls` and registers no pointer, wheel, key, or touch listener.
  - Exact text and accessible name (requirements 5–8): the HTML declares UTF-8; the `<title>` text is exactly `Janissary`; the canvas has `role="img"` and `aria-label` exactly `Rotating 3D rendering of a Janissary soldier`; the status slot has `role="status"`, `data-state="loading"`, no `hidden` attribute, and text exactly `Loading 3D viewer…` with the single U+2026 ellipsis; after stripping script contents and the status element, the body has no other text; the exact load-failure sentence appears in `index.html` and the exact WebGL sentence appears in `soldier.js`.
  - Status transitions (requirements 8–10): extracts the inline helper and evaluates it in a `node:vm` context with a fake status element, asserting `viewerScriptFailed()` sets `load-failed` and the exact sentence, and that a second call after a `ready` transition changes nothing. Evaluates `soldier.js` in a second `node:vm` context with a stub `document` (`status` plus a probe canvas whose `getContext` returns null) and a `THREE` stub whose `WebGLRenderer` would throw if constructed: nothing throws, the status becomes `webgl-failed` with the exact WebGL sentence, and the renderer was never constructed, proving the WebGL probe runs before rendering starts.
  - Classic script validity (requirement 2): `new vm.Script` compiles both `soldier.js` and the extracted inline helper, so neither uses ES module syntax.
  - Viewport and vignette CSS (requirements 11–13): `index.html` has the vignette element with `aria-hidden="true"` after the canvas and before the status slot; a small selector-block reader in the test confirms `styles.css` sets `overflow: hidden` and zero margin for `html`/`body`, a `radial-gradient` backdrop on `body`, a fixed full-viewport canvas rule, and a `.vignette` rule with `position: fixed`, a `radial-gradient`, and `pointer-events: none`.

## Out of scope

- The studio floor, contact shadow, lights, camera framing and distance, and the figure reframing on resize (`three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`; the banner-sweep framing in `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md`).
- The soldier figure, its materials, textures, and equipment (starting with `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`).
- Rotation, idle, and banner motion, and the animation loop (`three-js-janissary-soldier-demo-10-resting-idle.md`, `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md`).
- The `?view=` authoring modes, including hiding the vignette and status slot in them (`three-js-janissary-soldier-demo-12-authoring-view-mode.md`).
- Reduced-motion handling, a caption overlay, pause-on-hidden, and any visitor control.
- A local preview npm script, Vite dev server, or app-server route; `src/serve-static.ts` is unchanged.
- Loading any image, font, or JSON asset at run time.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for `demo/janus/soldier.js` and the extended test, and that `scripts/demo-janus.test.mjs` passes.
- Open `file:///…/demo/janus/index.html` directly from disk in Chrome: confirm the `Loading 3D viewer…` line appears briefly and is replaced by the empty studio backdrop with no visible text, no scrollbars, and the vignette darkening the corners but not the center.
- With WebGL disabled (Chrome started with `--disable-webgl`), confirm the backdrop remains and the centered text reads exactly `This demo requires WebGL, which is unavailable in this browser.`
- Temporarily rename `demo/janus/vendor/three-0.187.0/three.global.js`, reload from `file://`, confirm the centered text reads exactly `This demo could not load its 3D viewer.`, then restore it; repeat with `demo/janus/soldier.js`.
- Resize from wide landscape to narrow portrait and back: confirm no scrollbars appear and the canvas keeps filling the window.
- Confirm the tab title is `Janissary`, the canvas exposes `Rotating 3D rendering of a Janissary soldier` in the accessibility tree, Tab focuses nothing, and no console errors appear.
- With DevTools open, confirm only the local HTML, CSS, and two script files are requested, with no network request and no image, font, or JSON load.
