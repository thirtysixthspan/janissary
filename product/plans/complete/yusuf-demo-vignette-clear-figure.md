# Keep the Yusuf demo vignette clear of the figure

**Complexity: 2/10** — ~1 added production line across 1 file, 5 requirements, 4 test scenarios (p=3.88)

## Goal

Move the Yusuf demo's page vignette so it begins outside the rendered figure, leaving the staff tip, börk, banner, and boots at full brightness in every viewport while the viewport corners still darken. Refresh the committed production screenshots and pin the gradient against regressing while keeping the radial backdrop, layer order, pointer behavior, and existing spec unchanged.

## Requirements

1. The `body::after` vignette in `demo/yusuf/styles.css` remains fully transparent through 65% of its farthest-corner radial ellipse, places its intermediate `rgba(0, 0, 0, 0.24)` stop at 82%, and keeps its final `rgba(0, 0, 0, 0.68)` stop at 100%, so figure pixels (staff tip, börk, banner, boots) receive zero vignette alpha at 1280 x 740, 1280 x 800, 360 x 760, and 32 x 900 while the viewport corners still darken. (Backlog summary and Proposal)
2. The served page at 1280 x 740, 1280 x 800, 360 x 760, and 32 x 900 confirms the staff tip, börk, banner, and boots match their vignette-disabled brightness and the corners darken. (Backlog Proposal)
3. The `body` radial backdrop, layer order (`canvas` z-index 1, `body::after` z-index 2, `.status` z-index 3), `position: fixed`/`inset: 0`, and `pointer-events: none` on `body::after` stay unchanged. (Backlog Proposal)
4. A regression test in `scripts/demo-yusuf.test.mjs` reads the stylesheet, asserts the shifted clear, intermediate, and final stops, verifies zero vignette alpha at the figure's measured maximum radial fraction and nonzero alpha at the corners, and pins the backdrop and layer order. (Task Step 4)
5. The committed production screenshots under `product/screenshots/2655/` are recaptured from the fixed served page at 1280 x 800 so no figure extremity is dimmed; `product/specs/yusuf-demo-studio-lighting.md` already states the correct behavior and needs no edit; the resolved backlog entry is removed and the fix plan is promoted. (Backlog Proposal and Task Step 7)

## Design decisions

- Change only the two shifted gradient stop positions in the `body::after` rule: keep the existing color values and final 100% stop, move the clear stop from 48% to 65%, and move the 0.24 stop from 72% to 82%. The worst measured figure pixel sits at 0.5765 of the farthest-corner ellipse, leaving a 7.35 percentage-point clear margin, while corners at 1.0 still receive the full 0.68 darkening. (Assumptions 1 and 4)
- Leave every other stylesheet rule and selector untouched so the radial backdrop, layer order, pointer transparency, and cursor/touch rules remain identical. (Assumption 2)
- Test the static gradient numerically in the existing Node test suite rather than adding a browser or WebGL test; the suite already follows the shipped page files, and live brightness verification runs separately in the attached browser. (Assumptions 3 and 5)
- Refresh only the five existing images under `product/screenshots/2655/` from the fixed served page at 1280 x 800, preserving their names and captions; the entry calls for no pull request description change.
- Leave the spec unchanged because `product/specs/yusuf-demo-studio-lighting.md` already states the corner-only vignette and full-brightness figure behavior. (Assumption 2)

## Preserved behavior

1. The radial backdrop and studio page styling stay unchanged, including the body radial gradient, full-viewport transparent canvas, and status slot styling. The existing tests `ships the exact title, accessible name, loading line, and failure sentences` and `loads only same-origin resources inside demo/yusuf and follows vendor helpers` in `scripts/demo-yusuf.test.mjs` pin the page shell and delivery; the regression to guard against is altering the backdrop or resource graph while moving gradient stops.
2. The vignette stays pointer-transparent and layered above the canvas and below the status slot. The existing static-delivery tests and the new vignette test pin the stylesheet; the regression to guard against is moving the vignette above status, changing its z-index, or removing `pointer-events: none`, which would block corner drags or cover loading and failure messages.
3. Figure framing, studio lighting, capture views, controls, and animation stay unchanged. The existing tests `tracks offset hand and banner close-up regions through a turn at both aspects`, `keeps full-figure and face framing centered on the vertical axis through a turn`, and `keeps the captured pointer path and releases capture once without window drag listeners` in `scripts/demo-yusuf.test.mjs` pin those paths; the regression to guard against is changing demo modules while adjusting the stylesheet.

## Assumptions

1. `demo/yusuf/styles.css:25` currently paints `radial-gradient(ellipse at 50% 48%, transparent 48%, rgba(0, 0, 0, 0.24) 72%, rgba(0, 0, 0, 0.68) 100%)`; `demo/yusuf/styles.css:13` holds the body radial backdrop, `:19-26` the `body::after` rule, `:28-37` the canvas rule with z-index 1, and `:43-58` the status rule with z-index 3. (Backlog Issue and Proposal)
2. `product/specs/yusuf-demo-studio-lighting.md:7-9` states "A soft vignette sits above the transparent canvas and below the status slot, darkening the viewport corners and edges while leaving the centre and the figure at full brightness" and that it takes no pointer input; this already matches the fixed behavior. (Backlog Proposal)
3. `scripts/demo-yusuf.test.mjs:3258-3304` contains the `Yusuf demo page text and accessibility` describe block using `DEMO_DIR` and `readFileSync`, and `scripts/diff-checks.mjs:43-59` selects lint for lintable changed files and server tests for changed `scripts/` paths, with `vitest.config.ts:14` including `scripts/**/*.test.mjs` in the server project; verification runs `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs`. (Task Steps 3, 4, and 8)
4. Measured in the attached browser on the served page at frozen angles from 0 through 315 degrees, figure-only pixels reach a maximum radial fraction of 0.5765 of the farthest-corner ellipse at 1280 x 800 and 1280 x 740 (angle 45 boots), 0.3333 at 360 x 760 (angle 315 boots), and 0.2902 at 32 x 900 (angle 0); the flagrant gradient ellipse gives radial fraction t = (1 / sqrt(2)) * sqrt((2u - 1)^2 + ((v - 0.48) / 0.52)^2) for viewport fractions u and v. A 65% clear stop is therefore transparent over every figure pixel at each target viewport. (Backlog Issue and Proposal)
5. `product/screenshots/2655/` contains `default-view.png`, `front-view.png`, `profile-view.png`, `rear-view.png`, and `visitor-drag.png` at 1280 x 800, all captured at commit `525dded4b` with the old 48% clear stop; the attached browser and Playwright are available through `JANISSARY_BROWSER_WS_ENDPOINT` and `JANISSARY_PLAYWRIGHT` for live verification and screenshot recapture. (Backlog Proposal)
6. `product/backlog/pull-request.md:5-15` is the selected first entry, and the second entry starting at line 16 must remain byte-for-byte unchanged; `product/backlog/issues.md` is neither read nor edited. (Task Steps 1, 7, and Forbidden 7)
7. Feature-map evidence was validated for the current fix: commit `3e66ee9f46e6f5d656295653b96cfa2c49ccb82d` contains `demo/yusuf/studio.js` (`createStudio`) and `demo/yusuf/scene.js` calls it and sets `castShadow`/`receiveShadow`; commit `07a4f6370b06800bc2ac217e7383840577369f09` contains the canvas grab, grabbing, and `touch-action: none` rules in `demo/yusuf/styles.css`; commit `60b0edebdf2a926534edb55ac8f0ffe077677f00` moved the source plan to `product/plans/complete/three-js-janissary-soldier-demo.md`.

## Existing functionality

1. `demo/yusuf/styles.css:19-26` `body::after` already paints the fixed, pointer-transparent vignette above the canvas and below the status slot; reuse the rule and change only its gradient stops.
2. `scripts/demo-yusuf.test.mjs:3258-3304` already reads shipped demo files with `readFileSync` for page checks; add a sibling `Yusuf demo vignette` describe block right after it.
3. `demo/yusuf/index.html:7` loads `./styles.css`, and `demo/yusuf/capture.js:2-8,26-65` already provides deterministic `?area=front`, `?area=profile`, `?area=rear`, and `?angle=` frozen views for verification and screenshot recapture.
4. `scripts/pr-check-changes.sh`, `scripts/pr-commit.sh`, and `scripts/run.mjs` already handle Step 8 change detection, commit creation, and the bounded pull-rebase-and-push publication retry.

## Implementation steps

1. In `demo/yusuf/styles.css`, change only the `body::after` gradient stops to `transparent 65%`, `rgba(0, 0, 0, 0.24) 82%`, and `rgba(0, 0, 0, 0.68) 100%`; keep the radial backdrop, `body::after` layout/layer/pointer declarations, canvas, and status rules unchanged. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm it passes.
2. In `scripts/demo-yusuf.test.mjs`, add a `Yusuf demo vignette` describe block after the `Yusuf demo page text and accessibility` block (after line 3304). Its test reads `demo/yusuf/styles.css`, extracts the `body`, `body::after`, `canvas`, and `.status` rules, asserts the body radial backdrop string and layer order (`z-index: 1`, `z-index: 2`, `z-index: 3`), asserts `body::after` is fixed, inset 0, pointer-events none, and has the gradient `radial-gradient(ellipse at 50% 48%, transparent 65%, rgba(0, 0, 0, 0.24) 82%, rgba(0, 0, 0, 0.68) 100%)`, and parses the stops to assert vignette alpha is 0 at the measured figure maximum fraction 0.58 and 0.68 at fraction 1 with positive alpha between the intermediate stop and 1. Run `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs`; every existing and new test must pass, and the new assertions would fail against the old 48% clear stop.
3. Verify live in the served page through a loopback static server and the attached browser at 1280 x 740, 1280 x 800, 360 x 760, and 32 x 900: load frozen `?angle=` views across a full turn, identify figure-only pixels with the studio objects hidden, and compare screenshots with the vignette enabled and disabled; confirm the staff tip, börk, banner, and boots receive zero vignette alpha at every figure pixel and that the viewport corners darken. Record the observations, and run `npm --silent run check:diff -- --quiet`.
4. Recapture the five production screenshots under `product/screenshots/2655/` at 1280 x 800 from the fixed served page: `default-view.png` from the bare page once running, `front-view.png`, `profile-view.png`, and `rear-view.png` from `?area=front&time=0`, `?area=profile&time=0`, and `?area=rear&time=0`, and `visitor-drag.png` after a pointer drag that turns Yusuf to the rear and tilts the camera down. Inspect every image to confirm the figure extremities are no longer dimmed and the shots match their captions; keep driver files only under gitignored `temp/`. Run `npm --silent run check:diff -- --quiet`.
5. Move `product/plans/ready/yusuf-demo-vignette-clear-figure.md` to `product/plans/complete/` with plain `mv`, remove only the resolved first entry from `product/backlog/pull-request.md` through its `Proposal` paragraph and separating blank lines while preserving the second entry byte-for-byte, inspect `git diff`, and run `npm --silent run check:diff -- --quiet`.
6. Publish the resolved change with `$janissary/scripts/run.mjs pr-check-changes`, commit through `$janissary/scripts/run.mjs pr-commit` with a Conventional Commits subject and body, push to `demo/yusuf-bayraktar-threejs` using the bounded pull-rebase-and-push retry, and confirm PR #2655 remains open with `headRefOid` matching `git rev-parse HEAD`; leave the PR description unchanged because this entry calls for no description correction.

## UI design

1. The vignette remains a fixed full-viewport, pointer-transparent `body::after` layer at z-index 2 above the canvas and below the status slot, centered at 50% 48% over the unchanged charcoal-to-black radial backdrop. The region within 65% of the farthest-corner ellipse is fully transparent, so the centred figure, staff tip, börk, banner, and boots render at full brightness; the outer region ramps to 0.24 black at 82% and 0.68 black at 100% so the corners still darken. No layout, scrollbars, visible text, controls, focus changes, cursor rules, or status readability change.

## Tests

- `scripts/demo-yusuf.test.mjs`, new `Yusuf demo vignette` describe block:
  - Gradient stops and figure clear zone: read `demo/yusuf/styles.css`, assert the body radial backdrop and `body::after` gradient stops at `transparent 65%`, `rgba(0, 0, 0, 0.24) 82%`, and `rgba(0, 0, 0, 0.68) 100%`, and assert the piecewise vignette alpha is 0 at the measured maximum figure fraction 0.58 and 0.68 at corner fraction 1, failing against the old 48% clear stop (requirements 1 and 4).
  - Backdrop, layer order, and pointer behavior: assert the body radial gradient string, canvas z-index 1, `body::after` position fixed, inset 0, z-index 2, pointer-events none, and `.status` z-index 3 stay unchanged (requirement 3 and preserved behaviors 1 and 2).
- Keep every existing test in `scripts/demo-yusuf.test.mjs` passing unchanged, including page text/accessibility, static delivery, vendor pin, studio environment lifecycle, camera framing, and visitor controls (preserved behavior 1 to 3).
- Live browser verification in the served page at 1280 x 740, 1280 x 800, 360 x 760, and 32 x 900 across frozen full-turn angles: compare figure pixels with the vignette enabled against the vignette-disabled render and confirm zero darkening over the staff tip, börk, banner, and boots while corner pixels darken (requirements 1 and 2).
- Read `product/specs/yusuf-demo-studio-lighting.md` and confirm it already states the corner-only vignette above the transparent canvas and below the status slot, leaving the centre and figure at full brightness and taking no pointer input, so no edit is needed (requirement 5).
- Inspect every recaptured image under `product/screenshots/2655/` and confirm its figure extremities are not dimmed and its view matches its existing caption (requirements 2 and 5).

## Out of scope

- Changing figure framing, camera, studio lighting, model geometry or materials, Blender source, vendored Three.js, capture parsing, controls, motion, status states, page HTML, or package files.
- Changing the vignette's 0.24 and 0.68 opacity values, radial gradient center, backdrop gradient, layer order, z-index values, pointer-events rule, or canvas cursor/touch rules.
- Editing `product/specs/yusuf-demo-studio-lighting.md`, `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`.
- Correcting the pull request title or description, resolving the second backlog entry, merging or closing PR #2655, force-pushing, or rewriting published history.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each change and confirm lint passes.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm all existing and new tests pass, including the new vignette test; confirm the new assertions fail with the previous 48% clear stop.
- In the attached browser against a loopback static server for `demo/yusuf/`, check 1280 x 740, 1280 x 800, 360 x 760, and 32 x 900 with frozen full-turn angles: figure-only pixels match the vignette-disabled brightness with zero darkening at the staff tip, börk, banner, and boots, and corner pixels darken; a dimmed figure extremity or an undarkened corner means the fix is wrong.
- Open and inspect the five recaptured PNGs under `product/screenshots/2655/` and confirm they show no dimmed figure extremities and still match their captions.
- Read `product/specs/yusuf-demo-studio-lighting.md` and confirm its vignette section matches the fixed stylesheet without edits, and inspect `git diff` and `git status` to confirm only `demo/yusuf/styles.css`, `scripts/demo-yusuf.test.mjs`, `product/screenshots/2655/*.png`, the promoted fix plan under `product/plans/complete/`, and the first-entry removal from `product/backlog/pull-request.md` changed.
