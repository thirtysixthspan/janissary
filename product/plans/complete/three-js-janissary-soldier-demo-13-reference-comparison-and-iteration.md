# Add the reference-comparison script and iterate the render until every check passes

**Complexity: 6/10** — ~400 added lines in one new comparison script plus tuning, 14 requirements, 8 scenarios (p=5.95)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Close the authoring loop: `scripts/demo-janus-compare.mjs` drives the authoring views, scores silhouettes and material swatches against the committed references and `profiles.json`, writes a contact sheet and a machine-readable report under `temp/demo-janus-compare/`, prints a pass/fail table, and exits non-zero on any miss. The implementer then tunes geometry and texture parameters until every row passes and each reference view has nothing missing from its render, and puts the final table in the pull request description. This is the last subplan, so its verification also walks the whole demo end to end.

## Requirements

1. `./scripts/run.mjs demo-janus-compare` captures the authoring views of `demo/janus/index.html` and scores them against the reference set and `profiles.json`. It takes no arguments; the mode comes from `demo/janus/reference/manifest.json`.
2. It writes `temp/demo-janus-compare/contact-sheet.png`, showing each render beside its reference, the three Yusuf views included.
3. It writes `temp/demo-janus-compare/report.json` with the mode, a summary, one entry per view, one entry per material, and one entry per skipped check.
4. It prints a table with one row per view and per material.
5. It exits 0 when every scored check passes, 1 when any scored check misses, and 2 when the run cannot score (WebGL unavailable, missing or malformed input, page timeout, or browser error).
6. Turnaround silhouette IoU is at least 0.85 for the generated front view, 0.80 for the right, and 0.85 for the back.
7. Yusuf-view silhouette IoU over the rows below the chin landmark is at least 0.78 for the south view, and at least 0.72 for each of the south-east and south-west views.
8. Each three-quarter view is scored at the best yaw from a sweep of 0° to 45° in 5° steps toward its side, and the row reports that yaw.
9. Each anchored material's swatch mean is within ΔE2000 6 of its requirement 23 palette anchor.
10. For each close-up, swatch luminance standard deviation is within ±35% of the close-up's, and dominant period is within ±30% when the close-up has one.
11. In `yusuf-fallback` mode only the Yusuf-view and anchor checks run, and every skipped check is named in the output.
12. When the automation browser lacks WebGL, the script prints `WebGL is unavailable in the automation browser.` and exits 2 instead of scoring a blank frame.
13. The implementer iterates on geometry and texture parameters until `demo-janus-compare` exits 0 and the contact sheet shows nothing in a reference view, any of the three Yusuf views included, that is missing from its render.
14. The final passing table goes in the pull request description.

Items 1–12 come from requirement 30 of the source plan (research options 2 and 3; user text: "use all views of yusuf"); items 13–14 come from its requirement 31 (research option 2).

## Design decisions

- **One browser, one page, released in `finally`.** The script calls `openBrowser()` once, creates one context and page (1024×1024, device scale factor 1), reuses that page for every capture, and calls `release()` in a `finally`. `release()` is a no-op for the attached browser and closes only a Chromium the run launched, so it never ends the tab's browser.
- **`file://` when it can, loopback HTTP when attached.** With a locally launched Chromium the script opens `file://<repo>/demo/janus/index.html?view=…`. When `attachedBrowserFromEnv(process.env)` reports an attached browser, it serves `demo/janus/` from a `node:http` static server on an ephemeral 127.0.0.1 port and opens `http://127.0.0.1:<port>/index.html?view=…` instead, because the sandboxed attached browser closes the connection on any `file:` navigation (`ai/guidelines/sandbox-e2e-browser.md:68`, "You navigate to a `file:` URL"). The page loads no network assets, so both origins render the same scene; the server serves only files under `demo/janus/` and closes with the browser.
- **Capture contract.** For each figure view the script navigates, then waits until either the `Loading 3D viewer…` line is hidden or the page text carries a failure sentence (30-second timeout). The WebGL sentence `This demo requires WebGL, which is unavailable in this browser.` ends the run with the compare script's own message and exit 2; the load-failure sentence `This demo could not load its 3D viewer.` ends it with that sentence quoted and exit 2. It then injects a stylesheet that forces the `html` and `body` backgrounds transparent, waits one animation frame, and screenshots the canvas with `omitBackground`. The captured alpha channel is the render mask.
- **Capture reuse.** Each distinct turn is captured once. Front (0°) serves the turnaround front check, the Yusuf south check, and the 0° end of both sweeps; right and back get one capture each; the sweeps capture ±5° to ±45° at `?view=front&yaw=<yaw>`. `yaw` is absolute from the front (`?view=south-east&yaw=20` would also be 20°, not 65°), so the front URL states the swept turn plainly. Generated mode loads 21 figure views; fallback mode loads one.
- **Masks and alignment.** Render masks come from the captured alpha; reference masks come from the metrics module's flood fill from the image border (chroma green for the generated views, near white with black outlines for the Yusuf views). Both masks are normalized to a fixed height of 256 rows with the module's normalization, centred in a canvas as wide as the wider of the pair, and scored with its IoU. The chin cut keeps rows from `height − round(chin × height)` to the bottom, because landmarks are normalized from the sole (0) to the finial tip (1). `profiles.json` carries landmarks only for the front view, so generated mode uses the generated front view's chin and fallback mode uses the south view's chin; that is the only chin available in each mode.
- **Yaw sweep.** South-east sweeps +0° to +45° in 5° steps and south-west sweeps −0° to −45°. The highest IoU wins and an exact tie goes to the smaller |yaw|, so the reported yaw is deterministic. `report.json` keeps every sampled pair.
- **Material swatches.** Open `?view=swatches` once and read every canvas by its `data-material`, `data-map`, and `data-tile-cm` attributes in one page evaluation. The colour canvas supplies all three metrics. Mean is the canvas's CIELAB mean against the anchor by ΔE2000. Luminance is CIELAB L*: its standard deviation is compared with the close-up's L* standard deviation from `profiles.json` as a ratio. Period is the module's dominant period in pixels times `tileCm × 10 / canvasWidth`, in millimetres, against the close-up's period from `profiles.json`; a close-up without a period skips only that metric. A material passes when every metric that applies to it passes. The close-up's mean colour is never used, because the anchors take precedence over generated images.
- **Anchor table.** `ANCHORS` maps requirement 23's palette to the swatch rows: forest green to `wool-green`; crimson to `wool-crimson` and `silk-banner`; felt to `felt`; şalvar brown to `wool-brown`; leather to `leather`; brass and gold thread to `brass`; wood to `wood`; skin to `skin`; hair to `hair`; plume to `plume`. `steel` has no anchor, so only its close-up variation is checked.
- **Fallback mode.** The manifest's mode selects the checks. In `yusuf-fallback`, the three turnaround rows and every close-up variation metric are skipped, each printed as a `skip` row with its reason (`no generated front view`, `no close-up for wool-green`), while the anchor rows and the south-view check still run against the front still. Skipped rows never fail the run.
- **WebGL.** The swatch page needs no WebGL, so material rows are scored and printed first. The first figure view then decides: if the page shows its WebGL sentence, the script prints `WebGL is unavailable in the automation browser.` on stderr and exits 2. A blank frame is never scored as a pass.
- **Table contract.** Fixed-width columns `check`, `measured`, `limit`, `detail`, `result`; `result` is `ok`, `MISS`, or `skip`. View rows carry the IoU, the threshold, and the best yaw in `detail`; material rows carry `dE 3.9 lum +12% period 1.1mm`, the limits `dE<=6 lum±35% period±30%`, and `period ref 1.0mm` in `detail` when the close-up has one. A footer counts passed, missed, and skipped rows and names the exit code. Example rows:
  `front             IoU 0.882  >= 0.85  -              ok`
  `yusuf south-east  IoU 0.764  >= 0.72  best yaw +20°  ok`
  `wool-green        dE 3.9 lum +12% period 1.1mm  dE<=6 lum±35% period±30%  period ref 1.0mm  ok`
- **`report.json` contract.** Fixed key order and four-decimal rounding, with no timestamp, so two runs on the same build are comparable. Top level: `mode`, `summary` (`passed`, `missed`, `skipped`, `result`), `views`, `materials`, `skipped`. A view entry carries `name`, `reference` (repo-relative), `iou`, `threshold`, `pass`, and, for the three-quarter views, `bestYaw` and `sweep` (each a `yaw` and `iou` pair). A material entry carries `name`, `deltaE`, `deltaELimit`, `luminanceRatio`, `periodMm`, `referencePeriodMm`, and `pass`. The summary `result` is `pass` or `miss`. A skipped entry carries `name` and `reason`. Each run replaces both output files.
- **Contact sheet layout.** One in-page canvas 1280 pixels wide on a `#1a1a1a` background, 16-pixel padding, 12-pixel gaps, white 14-pixel monospace labels. Figure rows come first, in the order front, right, back, south, south-east, south-west, skipping absent views; each row is labelled with the score, threshold, yaw, and result, and holds three 240-pixel-tall tiles: reference, render, and a diff where reference-only silhouette pixels are red and render-only pixels are blue, so a detail missing from the render stands out. Material rows follow, each labelled with its three metrics and holding the close-up (or the anchor colour chip when there is no close-up) beside the colour swatch as 160-pixel-tall tiles. Tiles keep their aspect ratio. The canvas is written through `toDataURL` and decoded from base64 in Node, so no image library is added.
- **Reference decoding.** Node reads each reference PNG and passes it into the page as a base64 data URL; the page draws it to a 2D canvas and reads `getImageData`. This reuses the browser the run already has and adds no image-decoding package.
- **Input and page errors.** A missing or malformed manifest, profiles entry, or reference file exits 2 with a message naming the path and problem, in the style of `demo-janus-reference` (`demo/janus/reference/manifest.json: views.right.path "right.png" does not exist`). A page that neither hides the loading line nor shows a failure sentence within 30 seconds exits 2 naming the view.
- **Authoring tool, not CI.** `demo-janus-compare` is not wired into `check-diff` or CI because it needs a Chromium with WebGL; it runs during this subplan and in Verification.

## Preserved behavior

1. The idle pose keeps its 20-second period, its rest pose at elapsed time 0, and its motion bounds while geometry constants are tuned; the idle-pose group in `scripts/demo-janus.test.mjs` pins it.
2. The banner keeps its 20-second loop, fixed hoist edge, clearance, and at most 3% surface stretch while the rest drape is tuned; the banner-breeze group in `scripts/demo-janus.test.mjs` pins it.
3. The `?view=` stills stay deterministic at elapsed time 0 with the floor and vignette hidden; the authoring-mode group in `scripts/demo-janus.test.mjs` pins them.

## Assumptions

1. `openBrowser` is exported at `scripts/docs-screenshots/browser.mjs:60` as `export async function openBrowser(env = process.env)` and resolves to `{ browser, release, source }`.
2. The attached browser's `release` is a no-op (`scripts/docs-screenshots/browser.mjs:48`, `release: () => {}`) while a launched Chromium's closes it (`scripts/docs-screenshots/browser.mjs:57`, `release: () => browser.close()`), so the script can always call `release()`.
3. `attachedBrowserFromEnv` is exported (`scripts/docs-screenshots/browser.mjs:19`, `export function attachedBrowserFromEnv(env)`) and returns a descriptor only when both `JANISSARY_BROWSER_WS_ENDPOINT` and `JANISSARY_PLAYWRIGHT` are set.
4. The sandboxed attached browser closes the connection on `file:` navigation: `ai/guidelines/sandbox-e2e-browser.md:68` says "You navigate to a `file:` URL."
5. Playwright is already a dependency: `package.json:130` `"playwright": "^1.50.0"`.
6. `temp/` is gitignored: `.gitignore:3` `temp/`.
7. `scripts/` files have no line limit: `eslint.config.mjs:121-122` `files: ['scripts/**/*.mjs']` with `rules: { 'max-lines': 'off' }`.
8. The reference set, `manifest.json`, and the three in-place Yusuf view entries exist from `three-js-janissary-soldier-demo-3-reference-set-and-manifest.md`.
9. `demo/janus/reference/profiles.json`, `scripts/demo-janus-reference-metrics.mjs`, and its test exist from `three-js-janissary-soldier-demo-4-reference-metrics-and-profile-extraction.md`; `profiles.json` holds 64 height samples per view, the front landmarks, and per close-up CIELAB mean and standard deviation plus the period in millimetres.
10. The metrics module works on `{ width, height, data }` RGBA buffers and covers masks, fixed-height normalization, IoU from a row down, sRGB-to-CIELAB, ΔE2000, luminance spread, and dominant period (same subplan).
11. The `?view=` stills, the `yaw` override, and the swatch grid canvases with `data-material`, `data-map`, and `data-tile-cm` exist from `three-js-janissary-soldier-demo-12-authoring-view-mode.md`.
12. The page's WebGL failure sentence is exactly `This demo requires WebGL, which is unavailable in this browser.` (`three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md`, requirement 6).
13. The Yusuf views are 1254×1254 RGB images on a near-white background with thick black outlines (`agent-images/yusuf/metadata.json:4`), which the flood-fill mask handles.
14. The Vitest `server` project includes `scripts/**/*.test.mjs` (`vitest.config.ts:14`), so the extended structural check in `scripts/demo-janus.test.mjs` runs under `check-diff`.

## Existing functionality

1. `openBrowser` (`scripts/docs-screenshots/browser.mjs:60`) is imported unchanged; the compare script creates its context and page and calls `release()` when done.
2. `attachedBrowserFromEnv` (`scripts/docs-screenshots/browser.mjs:19`) decides between `file://` and the loopback server, so the two environment variables are read in one place.
3. The metrics module from `three-js-janissary-soldier-demo-4-reference-metrics-and-profile-extraction.md` does all image maths; the compare script does only I/O, scoring, and reporting.
4. The authoring views and swatch grid from `three-js-janissary-soldier-demo-12-authoring-view-mode.md` supply the deterministic stills and texture canvases.
5. `./scripts/run.mjs` (`scripts/run.mjs:23`, `const candidates = [\`${name}.mjs\`, \`${name}.sh\`, name]`) resolves and runs `scripts/demo-janus-compare.mjs` by name.
6. The Vitest `server` project (`vitest.config.ts:14`) hosts the extended structural check in `scripts/demo-janus.test.mjs`.

## Implementation steps

1. Add `scripts/demo-janus-compare.mjs` implementing the contract above: input validation, browser lifecycle, optional loopback server, swatch capture, figure captures, mask and material scoring, yaw sweep, contact sheet, `report.json`, table, and exit codes. Extend `scripts/demo-janus.test.mjs` with the compare-script group. The commit touches `scripts/demo-janus-compare.mjs` (new) and `scripts/demo-janus.test.mjs` (extended); later tuning touches the constants in `demo/janus/soldier.js`. Run `$janissary/scripts/run.mjs check-diff`.
2. Run `./scripts/run.mjs demo-janus-compare` and iterate in this order: silhouette and part heights for front, right, and back; the south view and the three-quarter best yaw; material means against the anchors; luminance spread and period. Adjust the hand-baked `REFERENCE_PROFILES` rows (correcting a misread row, never editing `profiles.json`), part placement and scale, the banner's rest drape, and texture base colour, contrast, and weave or grain scale. Rerun the compare and `$janissary/scripts/run.mjs check-diff` after each change, and stop only when every row is `ok` and the contact sheet shows no reference detail missing from its render. Thresholds, references, and the metrics module are never changed to make a row pass.
3. Run `$janissary/scripts/run.mjs check-diff` once more, then copy the final passing table into the pull request description.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project), compare-script group (requirements 1–12): asserts `scripts/demo-janus-compare.mjs` exists, imports `openBrowser` and `scripts/demo-janus-reference-metrics.mjs`, names `temp/demo-janus-compare/contact-sheet.png` and `report.json`, carries the thresholds `0.85`, `0.80`, `0.78`, and `0.72`, the ΔE limit `6`, the `0.35` and `0.3` variation limits, a 5° yaw step bounded at 45°, a `yusuf-fallback` branch, and the exact `WebGL is unavailable in the automation browser.` message.
- No Vitest coverage of a compare run: it needs a Chromium with WebGL, which the Node test project does not have. The pure image maths is covered by `scripts/demo-janus-reference-metrics.test.mjs` from `three-js-janissary-soldier-demo-4-reference-metrics-and-profile-extraction.md`, and the run itself is exercised in implementation step 2 and Verification.

## Out of scope

- Wiring `demo-janus-compare` into `check-diff` or CI.
- Adding package scripts for it.
- Calling a vision-model API; the implementer reviews the contact sheet itself.
- Changing `scripts/docs-screenshots/browser.mjs`.
- Adding an image-decoding npm package.
- Scoring roughness or normal swatches; only the colour canvas is checked.
- Editing the reference images, `profiles.json`, the thresholds, or the metrics module to make a row pass.
- Pixel-perfect image diffing; the sheet's diff tile is a review aid, not a scored metric.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes and every Vitest suite passes, including `scripts/demo-janus.test.mjs` and `scripts/demo-janus-reference-metrics.test.mjs`.
- Run `./scripts/run.mjs demo-janus-compare` and confirm it exits 0 with every row `ok`; run it twice and confirm `temp/demo-janus-compare/report.json` is identical between runs.
- Open `temp/demo-janus-compare/contact-sheet.png` and confirm each render's outline, part heights (finial, börk, sash, skirt hem, knee, boot top), banner outline, and equipment placement line up with its reference, including all three Yusuf views, and that each swatch's colour, contrast, and weave or grain spacing looks like its close-up. A failing row, or a part present in a reference but missing from the render (red in the diff tile), means this subplan is not finished.
- Read `report.json` and confirm one entry per view and material, `bestYaw` and the full `sweep` for the three-quarter views, and summary counts matching the table.
- Fallback branch: back up `demo/janus/reference/manifest.json`, switch its mode to `yusuf-fallback` (skip when it already is), rerun `./scripts/run.mjs demo-janus-reference` and `./scripts/run.mjs demo-janus-compare`, confirm only Yusuf and anchor rows are scored and each dropped check prints a `skip` row with its reason, then restore the manifest, rerun both, and confirm `profiles.json` and the compare output return to their committed values.
- WebGL failure: start a scratch Chromium with `--disable-webgl` through Playwright's launch-server, export its endpoint and the Playwright client path as `JANISSARY_BROWSER_WS_ENDPOINT` and `JANISSARY_PLAYWRIGHT`, run the compare script, and confirm it prints exactly `WebGL is unavailable in the automation browser.` and exits 2; unset both variables afterwards.
- Integration pass over the whole demo: open `demo/janus/index.html` from `file://` in a browser (in a sandboxed workspace, start a static server for `demo/janus/` such as `python3 -m http.server` and open `http://127.0.0.1:8000/index.html` instead, since the attached browser refuses `file:` navigation), confirm the turntable, resting idle, and banner breeze run smoothly with the figure and banner framed, then open the five still views and `?view=swatches`, resize to narrow portrait, and confirm no console errors and no network requests.
