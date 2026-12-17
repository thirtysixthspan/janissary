# Extract silhouette profiles and material statistics from the reference set into profiles.json

**Complexity: 6/10** — ~420 added script lines, 9 requirements, 28 test scenarios (p=5.82)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Turn the reference set committed by `three-js-janissary-soldier-demo-3-reference-set-and-manifest.md` into deterministic numeric profiles that later subplans author the figure and its textures from: one pure image-metric module, one runner script that decodes the images through the existing automation browser and writes `demo/janus/reference/profiles.json`, and unit tests on synthetic pixel buffers. The same inputs must always produce byte-identical output, and a broken manifest or missing image must fail loudly instead of writing a partial profile.

## Requirements

1. `./scripts/run.mjs demo-janus-reference` reads `demo/janus/reference/manifest.json` (relative to the working directory), extracts the figure silhouette of every figure view the manifest lists (the generated turnaround and all three Yusuf views in `generated` mode, the three Yusuf views in `yusuf-fallback` mode), and writes `demo/janus/reference/profiles.json`.
2. Each view record holds exactly 64 height samples of the silhouette's left and right extents as fractions of figure height; the front view's record also holds the manifest's landmark heights.
3. Each close-up record holds the mean and the standard deviation of its pixels in CIELAB, and its dominant repeat period in millimetres when one exists (`null` otherwise).
4. The same inputs produce byte-identical output: object keys are sorted at every level, every number is rounded to 4 decimal places, the JSON is 2-space indented with a trailing newline, and nothing time-, path-, or run-dependent is written.
5. A missing or malformed manifest, a listed image that does not exist, an image the browser cannot decode, or an image with no figure silhouette makes the script exit 1 with one stderr line naming the problem, for example `demo/janus/reference/manifest.json: views.right.path "right.png" does not exist`.
6. In `yusuf-fallback` mode the script still writes the three Yusuf views, writes `materials` as an empty object, exits 0, and prints exactly `yusuf-fallback: generated front, right, and back views and material close-ups skipped` on stdout.
7. All image maths lives in one pure module, `scripts/demo-janus-reference-metrics.mjs`, working only on plain `{ width, height, data }` RGBA pixel buffers (`data` row-major, four bytes per pixel) and exporting `figureMask`, `maskBounds`, `normalizeMask`, `rowExtents`, `sampleExtents`, `maskIoU` (over all rows or from a given row down), `srgbToLab`, `deltaE2000`, `luminanceSpread`, and `dominantPeriod` (from autocorrelation), plus `PROFILE_HEIGHT` and `PROFILE_SAMPLES`; it touches no filesystem, browser, or manifest.
8. `scripts/demo-janus-reference-metrics.test.mjs` covers each pure function on small synthetic RGBA buffers.
9. `scripts/demo-janus.test.mjs` asserts the committed `profiles.json` matches its schema and the manifest: every listed view has 64 numeric extent pairs, the three Yusuf views are present, the front view carries the landmarks, and every listed close-up has a Lab mean, a Lab standard deviation, and a numeric or `null` period.

## Design decisions

- Keep the maths pure and the I/O in the runner, following the architecture principle "Parse pure, execute effectful" (`ai/guidelines/architecture-principles.md` §4). The metrics module imports nothing beyond its own helpers; the runner owns manifest reading, browser use, and writing.
- Resolve the manifest and the output path from `process.cwd()`, not from the runner's own directory: scripts load from the installation (`$janissary/scripts/run.mjs`) but act on the open project (`scripts/script-path.mjs:4-8`). Running from the repository root is the supported use.
- Treat the manifest as the document from `three-js-janissary-soldier-demo-3-reference-set-and-manifest.md` and read only what this step needs: the mode, each view's path (the turn is ignored), the front view's landmark map, and each close-up's path and field size. Its field names are exactly the ones `three-js-janissary-soldier-demo-3-reference-set-and-manifest.md` commits; the error example above quotes `views.right.path` because that is the path shape the source plan uses.
- Validate the manifest before opening a browser. `parseManifest(text, manifestPath)` and `validateManifest(manifest, manifestPath)` are exported pure functions of the runner, so `scripts/demo-janus.test.mjs` covers the malformed-JSON, missing-field, and missing-image messages without a browser; the runner's top-level work runs only when its URL is the process entry point.
- Decode each listed PNG through the automation browser instead of adding an image dependency: read the bytes in Node, hand a base64 data URL to one blank page from `openBrowser`, decode it with an `Image`, draw it on a canvas, and return the `getImageData` pixels. A `file:` image would taint the canvas in Chrome, while a data URL stays same-origin; the attached browser may also be remote, so Node, not the browser, reads the files.
- Call `release()` in a `finally` around the browser work. It is a no-op for the attached browser by design (`scripts/docs-screenshots/browser.mjs:43-48`) and closes a locally launched Chromium (`browser.mjs:57`).
- Build the figure mask by flood fill: a pixel is background when its alpha is below 128 or its RGB Euclidean distance from the mean colour of the image border is at most 40; seed the 4-connected fill from every border pixel and keep everything it does not reach as figure. The outline stays figure, which keeps the white börk apart from the near-white Yusuf background; a completely flooded image is an error, not a zero-size profile. A mask is `{ width, height, data }` with one byte per pixel (0 background, 1 figure), and `maskBounds` returns half-open `{ left, top, right, bottom }` bounds so width is `right - left`.
- Crop to the mask bounds, scale to the module's `PROFILE_HEIGHT` of 1024 rows with nearest-neighbour sampling, scale the width by the same factor, and optionally centre in a wider target width. `sampleExtents` takes the middle row of each of the `PROFILE_SAMPLES` (64) equal bands and records the leftmost masked column and one past the rightmost, both divided by 1024. A band with no pixel repeats the nearest non-empty band so every sample is a number.
- `profiles.json` is one object with `mode` (the manifest's string), `views`, and `materials`. `views` is keyed by manifest view name; each record has `samples`, an array of exactly 64 `{ left, right }` objects in top-to-bottom order, and the front view's record adds `landmarks`, the manifest's landmark map. `materials` is keyed by close-up name; each record has `meanLab` and `stdDevLab`, three-element arrays in L\*, a\*, b\* order, and `periodMm`, a number or `null`. Records carry no paths, turns, or provenance. The file is committed at `demo/janus/reference/profiles.json`, beside the references rather than in the gitignored `temp/`, because later subplans bake its numbers into `soldier.js` by hand.
- Round with `Math.round(value * 10000) / 10000` once, when writing, and sort object keys lexicographically at every level; arrays keep their semantic order. Serialize as 2-space JSON plus a trailing newline. Nothing time-, path-, or run-dependent enters the document, so a rerun on the same inputs is a no-op diff.
- Convert each pixel from 8-bit sRGB to CIELAB with a D65 white point and the standard sRGB transfer function. A close-up's mean and standard deviation are per-channel over every pixel (population standard deviation; alpha is ignored because the committed close-ups are opaque), and `stdDevLab[0]` is the luminance standard deviation that `three-js-janissary-soldier-demo-13-reference-comparison-and-iteration.md` compares within ±35%.
- Measure the dominant period on the row-averaged L\* channel: remove the mean, compute normalized autocorrelation at lags 1 to half the width, and take the first strict local maximum at lag 2 or more that reaches 0.5; report `null` when none does. A close-up converts the lag to millimetres as `lag × fieldCm × 10 / width`, so vertical stripes with an 8-pixel period give 8 pixels and uniform noise gives none.
- In `yusuf-fallback` mode skip the generated views and every close-up by design, print the skip line above once on stdout, and keep `materials` as an empty object so consumers see the same schema in both modes. A generated-mode success prints nothing.
- The front view is the manifest entry named `front`, or `south` when the fallback manifest has no `front` entry, and a manifest with neither is an error naming `views`; its landmarks are copied from the manifest, not re-measured, because the implementer read them off the image in `three-js-janissary-soldier-demo-3-reference-set-and-manifest.md`.
- Write `profiles.json` once, after every view and close-up has succeeded, so a failure never leaves a half-written file.

## Preserved behavior

None found.

## Assumptions

1. `openBrowser` is exported at `scripts/docs-screenshots/browser.mjs:60` as `export async function openBrowser(env = process.env)`; it returns `{ browser, release, source }` (destructured at `scripts/docs-screenshots.mjs:90`), the attached-browser release is a deliberate no-op (`browser.mjs:48` `release: () => {}`), the launched-browser release closes Chromium (`browser.mjs:57` `release: () => browser.close()`), and a missing Chromium throws the install hint at `browser.mjs:54` `Playwright Chromium is not installed — run \`npm run playwright:install-chromium\` first.`
2. Playwright is already a dependency: `package.json:130` `"playwright": "^1.50.0"`.
3. Files under `scripts/` are exempt from the 200-line limit: `eslint.config.mjs:121-122` `files: ['scripts/**/*.mjs']` with `rules: { 'max-lines': 'off' }`.
4. The Vitest `server` project includes colocated script tests: `vitest.config.ts:14` `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`.
5. `scripts/run.mjs` resolves a bare name to a script beside it: `scripts/run.mjs:23` `const candidates = [\`${name}.mjs\`, \`${name}.sh\`, name];`, and `scripts/script-listing.mjs:6` filters `!entry.name.endsWith('.test.mjs')`, so the colocated test is never listed as a runnable script.
6. The three Yusuf views are opaque RGB PNGs with a near-white background and thick black outlines (`agent-images/yusuf/metadata.json:4` "thick clean black outlines for silhouette clarity"), so their masks need no alpha while transparent renders still do.

## Existing functionality

1. `openBrowser` (`scripts/docs-screenshots/browser.mjs:60`) is imported unchanged by the runner, which uses its `browser` and calls `release()` when done.
2. The Vitest `server` project (`vitest.config.ts:14`) hosts the new `scripts/demo-janus-reference-metrics.test.mjs` and the profile assertions added to `scripts/demo-janus.test.mjs`; `scripts/diff-checks.mjs:52` (`touchesScripts`) then selects the server test run in `check-diff` (`scripts/diff-checks.mjs:58`).
3. The script runner `./scripts/run.mjs` (`scripts/run.mjs:23`) resolves `scripts/demo-janus-reference.mjs` by name ([Running scripts](../../../ai/guidelines/running-scripts.md)).

## Implementation steps

Land in this order; each step leaves the tree green.

1. Add `scripts/demo-janus-reference-metrics.mjs` with the pure functions and constants named in requirement 7, and add `scripts/demo-janus-reference-metrics.test.mjs` covering them on synthetic buffers. Functions return plain objects or arrays, and failure cases return `{ error: '<message>' }` instead of throwing. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `scripts/demo-janus-reference.mjs`: resolve the manifest from the working directory, parse and validate it with the exported helpers, open one page through `openBrowser`, decode each unique image path once through the data-URL canvas path, build the view and material records, sort and round, and write `profiles.json`. Wrap the browser in `try/finally`, report every failure as a one-line stderr message plus exit 1, and report an unacquirable browser as `No browser to drive: <message>` like `scripts/docs-screenshots.mjs:50`. Run `./scripts/run.mjs demo-janus-reference` and commit the output. Run `$janissary/scripts/run.mjs check-diff`.
3. Extend `scripts/demo-janus.test.mjs` with the manifest-validation cases (importing the runner's pure helpers) and the `profiles.json` assertions. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus-reference-metrics.test.mjs` (new, Vitest `server` project via `vitest.config.ts:14`) on small synthetic RGBA buffers:
  - Masks (requirement 7): a filled rectangle on a green field gives exactly the rectangle; a white shape with a black outline on a near-white field gives the shape and outline, not the background; a transparent buffer uses alpha; a uniform buffer returns `{ error }`.
  - Bounds, normalization, extents (requirements 2, 7): a known trapezoid gives the expected left and right extents at each of the 64 samples; normalization to 1024 rows preserves the aspect ratio and centres the shape when a wider target is given; an empty mask returns `{ error }` rather than throwing; a band with no pixels repeats its neighbour.
  - IoU (requirement 7): identical masks give 1, disjoint masks give 0, half-overlapping rectangles give 1/3, and masks that differ only above a given row give 1 when scored from that row down.
  - Colour (requirements 3, 7): the CIELAB conversion of `#8a1219` matches a reference value within 0.5, ΔE2000 matches the published Sharma test pairs within 0.0001, a flat swatch has zero luminance spread, and a two-tone swatch has the expected per-channel standard deviation.
  - Period (requirements 3, 7): vertical stripes with an 8-pixel period give 8, and uniform noise reports no dominant period.
- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project):
  - Manifest validation (requirement 5): `parseManifest` on invalid JSON returns an error naming the manifest path; `validateManifest` on `views.right.path` set to `"missing.png"` returns exactly `demo/janus/reference/manifest.json: views.right.path "missing.png" does not exist`; a missing mode or close-up field size returns an error naming that field.
  - Profiles schema (requirements 2, 3, 4, 9): `sortAndRound` returns nested keys in sorted order with every number rounded to four decimals; parsing `demo/janus/reference/profiles.json` asserts the mode matches the manifest, every listed view has exactly 64 `{ left, right }` numeric pairs, the three Yusuf views are present, exactly the front view has `landmarks`, every listed close-up has three-number `meanLab` and `stdDevLab` arrays plus a number-or-null `periodMm`, and every number has at most four decimal places when read as text.

## Out of scope

- Baking the profiles into the figure (`three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`).
- Rendering, comparing, or scoring the demo page (`three-js-janissary-soldier-demo-13-reference-comparison-and-iteration.md`).
- Generating or editing the reference images or the manifest (`three-js-janissary-soldier-demo-3-reference-set-and-manifest.md`).
- Adding an image-decoding npm package.
- Adding package scripts for the runner.

## Verification

- Run `./scripts/run.mjs demo-janus-reference` twice and confirm `git diff --exit-code demo/janus/reference/profiles.json` is empty after the second run.
- Temporarily point one listed view's manifest `path` at a nonexistent file (or rename the image), rerun, confirm the script exits 1 and stderr names the manifest, the field, the quoted value, and `does not exist`, then restore it and rerun.
- With the manifest temporarily in `yusuf-fallback` mode (save `profiles.json` first), confirm stdout is exactly the skip line and the file holds the three Yusuf views with empty `materials`, then restore the manifest and regenerate.
- Inspect `profiles.json`: every listed view has 64 left/right pairs, the front view carries the landmarks, and each close-up has a Lab mean and standard deviation plus a period only where the autocorrelation has a peak.
- Run `$janissary/scripts/run.mjs check-diff` and confirm lint, the metrics test, and the extended structural test pass.
