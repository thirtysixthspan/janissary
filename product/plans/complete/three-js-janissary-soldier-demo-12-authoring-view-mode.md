# Add the URL-only authoring view mode for deterministic stills and texture swatches

**Complexity: 6/10** — ~200 added lines across 2 files, 11 requirements, 12 scenarios (p=5.95)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Give the reference-comparison pipeline a deterministic way to look at the figure: `?view=front|right|back|south-east|south-west` renders one orthographic still with the floor, contact shadow, vignette, and motion gone and the soldier at his rest pose and rest banner shape; `&yaw=` overrides the turn for the three-quarter sweep; `?view=swatches` lays out the generated material canvases with their data attributes. Visitors see none of it, because nothing on the page reveals the parameters and any other value gives the normal turntable.

## Requirements

1. `view` and `yaw` are read once from `window.location.search` at startup and never again; a repeated parameter keeps its first occurrence. `view` is matched case-sensitively against exactly `front`, `right`, `back`, `south-east`, `south-west`, and `swatches`; a missing, empty, or other value (including `south`, `left`, and `FRONT`) gives the turntable.
2. `front`, `right`, `back`, `south-east`, and `south-west` render one still frame with the figure turned by the named view: front 0°, right 90°, back 180°, south-east 45°, south-west −45°, measured from the front view, with positive angles turning the figure's front toward the viewer's right. `right` turns the figure's own right side toward the camera, as in `reference/right.png`.
3. An optional `yaw` overrides the turn of any still view, measured from the front view, with positive values turning the figure's front toward the viewer's right. Only an integer literal (an optional leading `-` and digits) is accepted: an out-of-range integer clamps to −180 or 180, and a non-integer (`12.5`, `abc`, an empty value, surrounding whitespace) is ignored, leaving the named view's turn. `yaw` has no effect outside a still view.
4. Each still uses an orthographic camera level with the figure's mid-height, framed on the figure's bounding box with 8–10% margin on every side, and reframes when the viewport resizes.
5. Each still hides the turntable floor and the contact shadow, keeps the studio backdrop and lighting, stops rotation (the animation loop never starts), and shows the soldier's rest pose and the banner's elapsed-time-0 shape.
6. Every `?view=` mode, `swatches` included, hides the vignette.
7. In a still view the status slot behaves as on the normal page: `Loading 3D viewer…` until the still frame renders, then hidden; when WebGL is unavailable or setup or the first frame throws, the existing `This demo requires WebGL, which is unavailable in this browser.` sentence shows instead.
8. `?view=swatches` shows no 3D scene. It lays out every material's generated colour, roughness, and normal canvases, in that order per material, each canvas marked with `data-material`, `data-map` (`color`, `roughness`, or `normal`), and `data-tile-cm` (that material's real-world tile size in centimetres), with no visible text.
9. The swatch grid needs no WebGL and shows even where WebGL is unavailable; the status slot hides once the grid is drawn.
10. Any other or missing `view` gives the normal turntable: rotation, idle and banner breeze, vignette, floor, and contact shadow all run, and `yaw` is ignored.
11. Nothing on the page reveals the parameters: no control, link, label, text, title, or history entry mentions or exposes `view` or `yaw`.

## Design decisions

- Parsing lives in one pure function, `parseAuthoringView(params)`, which takes a `URLSearchParams`-like object and returns `{ mode: 'turntable' }`, `{ mode: 'still', yaw }`, or `{ mode: 'swatches' }`, with `yaw` in degrees. It touches no DOM or `THREE`, so the bare `node:vm` test calls it directly; the page passes `new URLSearchParams(window.location.search)` once.
- A `VIEW_YAW` table holds `front: 0`, `right: 90`, `back: 180`, `south-east: 45`, `south-west: -45`. These are degrees in the same sign as the turntable's own rotation on the same figure group (positive turns the front toward the viewer's right, per `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md`), so `?view=right` and `?view=front&yaw=90` are the same frame and a still is exactly the turntable frozen at that angle. The camera stays fixed at the world front and the figure turns.
- Out-of-range `yaw` clamps instead of being rejected, so a compare sweep never silently snaps back to the named view; a non-integer is ignored because there is no sensible turn to infer from it.
- Startup order: parse first. `swatches` builds its grid and returns before WebGL detection or renderer creation, so it works without WebGL. Otherwise the page detects WebGL and builds the scene as it does today; then a still applies its turn and renders once, while the turntable starts the animation loop as before.
- The still camera is a dedicated `OrthographicCamera` with `up` +Y, placed at the figure bounding box's centre in x and y (so it is level with the figure's mid-height) and pulled back along +Z, looking at the centre with no tilt. After the turn and the rest pose are applied, `new THREE.Box3().setFromObject(figureRoot)` gives a box that includes the staff finial and the rest banner but not the floor or contact shadow. The box's eight corners are projected into the camera's view plane, and the frustum half-height is the larger of the box's half-height and half-width divided by the viewport aspect, divided by 0.82, which leaves 9% margin on every side (inside the required 8–10%). Near and far bracket the box with padding. On resize the frustum is recomputed and one more frame rendered; the loop stays off.
- Hide exactly three things in a still: the turntable floor mesh, the contact-shadow blob, and the vignette. The figure, staff, banner, lights, environment, and the CSS studio backdrop stay, and self-shadowing on the figure remains.
- The rest moment is explicit rather than assumed: copy `idlePose(0, pose)` onto the pivots and rewrite the banner grid with `bannerShape(0, positions, normals)`, flag the attributes, then render once. Neither `setAnimationLoop` nor the timer is started.
- Introduce a `MATERIAL_TEXTURES` table in `soldier.js`, one entry per material zone holding its colour, roughness, and normal canvases and its tile size in centimetres, and have the material setup read it. The swatch grid reads the same table, so a map cannot drift between the 3D material and its swatch. The entries are the seeded maps from `three-js-janissary-soldier-demo-9-procedural-materials-textures-and-finishing.md`.
- Swatch DOM: one `#swatches` container appended to `document.body` after the status slot and marked `aria-hidden="true"`; one `.swatch-row` div per table entry carrying `data-material`; three `<canvas class="swatch">` per row in colour, roughness, normal order, each carrying `data-material`, `data-map`, and `data-tile-cm` (a decimal string such as `5`). Each canvas copies its generated map at the map's full resolution so the compare script measures period in real texture pixels, while CSS displays it as a 128-pixel square. Rows wrap into a grid over the studio backdrop with no labels or headings.
- `styles.css` owns the authoring-mode rules: a `view-mode` class on the body hides the vignette, a `swatch-mode` class also hides the canvas and restores vertical scrolling for the taller-than-viewport grid, and the grid layout lives there. `soldier.js` only adds the classes.
- Status slot: a still hides it after its single frame exactly as the turntable hides it after its first; the swatch grid hides it after the grid is appended. If the swatch build throws, no new failure sentence is invented: the slot keeps its loading line and the error is logged to the console.
- The turntable path is untouched: an unknown or missing view returns the turntable descriptor and runs the same startup as before, and `yaw` is not read outside a still.

## Preserved behavior

1. The visitor's default experience: the bare URL keeps the 20-second turntable, the resting idle, the banner breeze, the vignette, the floor, and the contact shadow. The regression to guard against is an authoring branch that freezes, hides, or skips the loop for a visitor. Pinned by the idle-pose and banner-breeze groups of `scripts/demo-janus.test.mjs` and the manual turntable check.
2. The passive showcase: the page keeps no controls, focusable elements, or key bindings, and the status slot stays its only text. The regression to guard against is the swatch grid or a mode switch becoming visible or focusable to visitors. Pinned by the exact-text and accessible-name assertions in `scripts/demo-janus.test.mjs` from `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md`.

## Assumptions

1. The assembled figure, its root group, the turntable floor, the contact shadow, the pivot groups, `idlePose`, `bannerShape`, and the turntable loop exist from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`, `three-js-janissary-soldier-demo-10-resting-idle.md`, and `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md`.
2. Every material zone has generated colour, roughness, and normal canvases and a real-world tile size in centimetres, from `three-js-janissary-soldier-demo-9-procedural-materials-textures-and-finishing.md`; the material setup is the only other reader of those maps.
3. The page shell from `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md` provides the canvas, the status slot with the loading line and both exact failure sentences, and `<div class="vignette" aria-hidden="true">`; the renderer, `ResizeObserver`, and perspective camera come from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`.
4. The three Yusuf views are eight compass rotations of one figure (`agent-images/yusuf/metadata.json:10`, `"directions": 8`), each a 1254×1254 RGB image (`file agent-images/yusuf/*-generated.png`), so south-east and south-west are the front turned 45° toward the viewer's right and left, the nominal turns the source plan records for them.
5. `URLSearchParams` exists in every target browser, and Node provides it to the test, so no hand-written query decoding is needed.

## Existing functionality

1. The turntable rotation group and loop from `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md` supply the angle convention and the loop a still bypasses.
2. The pure `idlePose` and `bannerShape` functions from `three-js-janissary-soldier-demo-10-resting-idle.md` and `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md` are called at time 0 for the rest pose and rest banner.
3. The material texture generators from `three-js-janissary-soldier-demo-9-procedural-materials-textures-and-finishing.md` provide the swatch canvases and tile sizes.
4. The bounding-box framing approach of the perspective camera from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` is reused with an orthographic projection.
5. The Vitest `server` project (`vitest.config.ts:14`, `'scripts/**/*.test.mjs'`) hosts the extended assertions in `scripts/demo-janus.test.mjs`.

## Implementation steps

1. In `demo/janus/soldier.js`, add `VIEW_YAW`, the yaw bounds, and the pure `parseAuthoringView(params)` with the exact-value, first-occurrence, clamp, and ignore rules; branch at startup so `swatches` returns before WebGL detection and every other descriptor leaves the turntable path unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the still render path: set the figure group's turn from the descriptor, copy `idlePose(0, pose)`, rewrite the banner with `bannerShape(0, positions, normals)`, hide the floor, contact shadow, and vignette, frame the dedicated `OrthographicCamera` from the rest figure's `Box3` with the 9% margin and the aspect-aware frustum, render one frame, hide the status slot, and re-render on resize without starting the loop. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the `MATERIAL_TEXTURES` table and point the material setup at it; add the swatch grid build with the row and canvas structure and the three data attributes; add the `view-mode`/`swatch-mode` rules and the grid layout to `demo/janus/styles.css`; hide the status slot after the grid is appended. Run `$janissary/scripts/run.mjs check-diff`.
4. Extend `scripts/demo-janus.test.mjs` with the authoring-mode group. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Still views.** One orthographic still of the figure over the usual studio backdrop, banner at rest, with no floor, contact shadow, vignette, or motion, and the whole figure and banner inside the frame with margin at landscape and portrait sizes.
2. **Swatches.** A wrapping grid of square texture canvases on the studio backdrop, one row per material with colour, roughness, and normal in that order, no labels, scrollable when taller than the viewport, and no 3D scene behind it.
3. **States.** The loading and failure states from the page shell apply unchanged to the still views; the swatch grid needs no WebGL and hides the status slot once drawn.
4. **Discoverability.** No link, control, label, or text reveals the parameters, the title never changes, and the page stays a passive showcase for visitors.

## Tests

- `scripts/demo-janus.test.mjs` (extended), authoring-mode group (requirements 1–3, 6, 8, 10): evaluates `soldier.js` in the bare `node:vm` context and asserts `parseAuthoringView` and `VIEW_YAW` are defined, then checks the returned descriptor with a Node `URLSearchParams` passed into the function:
  - Each named view maps to its exact table value, and the table is front 0, right 90, back 180, south-east 45, south-west −45.
  - `?view=front&yaw=30` and `?view=south-west&yaw=-45` give those yaws, and `?view=right&yaw=0` gives 0.
  - `yaw=181` gives 180 and `yaw=-181` gives −180.
  - `yaw=12.5`, `yaw=abc`, and `yaw=` leave the named view's yaw.
  - `view=swatches` gives the swatch mode, and a `yaw` beside it changes nothing.
  - `view=other`, `view=south`, `view=FRONT`, `view=`, and no parameters give the turntable, and `?yaw=30` alone also gives the turntable.
  - Duplicated parameters take their first value.
- The same group asserts structurally (requirements 4, 5, 6, 7, 8, 9): `soldier.js` contains `OrthographicCamera`, calls `idlePose(0` and `bannerShape(0`, hides the floor and contact shadow and adds the view-mode class that hides the vignette, starts no animation loop on the still path, and writes `data-material`, `data-map`, and `data-tile-cm` for the swatches; `styles.css` contains the swatch layout and the vignette and canvas hiding rules.

## Out of scope

- The compare script that drives these views (`three-js-janissary-soldier-demo-13-reference-comparison-and-iteration.md`).
- Any visible control or documentation of the parameters in the page.
- Perspective stills, animated stills, per-view lighting, or camera orbits.
- Changing the turntable's normal appearance or motion.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Open `file:///…/demo/janus/index.html?view=front`, `?view=right`, `?view=back`, `?view=south-east`, `?view=south-west`, `?view=front&yaw=30`, `?view=right&yaw=0`, and `?view=front&yaw=181`: each still faces the camera as named or overridden (front at 0, the figure's own right side at `right`, back at 180, and the front turned 45° toward the viewer's right and left for south-east and south-west), the whole figure and banner stay in frame with margin in landscape and narrow portrait, and there is no floor, contact shadow, vignette, or motion, with the banner at rest.
- Open `?view=swatches`: no 3D scene, a grid of rows with three square canvases each and no text; in the elements panel each canvas carries `data-material`, `data-map` in colour, roughness, normal order, and `data-tile-cm`. With WebGL disabled, swatches still shows.
- Open `?view=other`, `?view=south`, and the bare URL: all give the normal rotating turntable with the vignette, and `?yaw=30` alone changes nothing.
- With WebGL disabled, `?view=front` shows exactly `This demo requires WebGL, which is unavailable in this browser.`
- Confirm nothing on the page reveals `view` or `yaw` and the tab title stays `Janissary`.
