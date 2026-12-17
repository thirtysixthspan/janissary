# Document the turntable rotation and banner breeze in the Janus demo spec

**Complexity: 1/10** — documentation-only: 0 production lines, 0 production files, 7 requirements (p=3.04)

## Goal

`product/specs/janus-demo.md` is the project's authority for what the demo does, but it describes only the static figure and its resting idle. The soldier now turns on a 20-second turntable and the banner waves in a looping breeze, both driven by the same clamped animation loop, so a reader or a future test written from the spec would not know either motion exists. The spec must describe both motions and their shared 20-second cycle, and its camera paragraph must stop claiming the camera fits only the figure's measured bounds: the frame box now also covers the banner's full sweep, a staff-tilt margin, and a horizontal square about the body axis, and it is that box, not the soldier alone, that fills 80% of the viewport.

## Requirements

1. The spec describes the turntable: the soldier turns continuously about his vertical axis, one full revolution every 20 seconds (18 degrees per second), his front turning toward the viewer's right first, on the same clamped-delta Three.js timer loop as the resting idle, with only the figure turning and the floor, backdrop, lights, and camera fixed.
2. The spec describes the banner swell: the fly follows a 10-second droop table from its 60-degree rest droop that lifts the cloth to about 50 degrees and lets it settle to about 65 degrees, twice per 20-second turn.
3. The spec describes the travelling ripples and their gust envelope: ripples run from the staff to the fly, the main crests about 2.5 seconds apart and 4 to 6 centimetres proud of the cloth at the fly, with smaller ripples riding them, and the envelope fades to nothing at the loop point so the cloth returns exactly to its rest drape.
4. The spec describes the per-row draw-in that keeps every row within 3% of its rest length, so the cloth never visibly stretches.
5. The spec describes the clearance pass that holds the cloth at least 3 centimetres off the right hand, right forearm, right shoulder, and headwear, off the floor, and on the outward side of the staff.
6. The spec states that the cloth, the turntable, and the resting idle all repeat on the 20-second cycle.
7. The camera paragraph is reconciled with the frame box: the camera frames a box built from the figure's measured bounds enlarged to cover the banner's full sweep and the staff's tilt and widened to a square about the vertical axis, that box fills 80% of the constraining viewport dimension with at least 10% margin on every side, and the sentence no longer claims the soldier alone fills 80%.

## Design decisions

- **Placement.** Add `### Turntable rotation` and `### Banner breeze` after `### Resting idle` and before `### Reference set`, because the idle subsection already introduces the single animation loop and its clamp, so each new subsection can say it runs on the same loop without repeating the mechanics.
- **Voice.** Follow the spec's existing prose style: no file paths, no code blocks, and no code identifiers beyond the library name the spec already uses ("Three.js"). Describe the clamp behaviorally, as the idle subsection does.
- **Numbers from code, not from the entry.** Confirm each figure against `demo/janus/soldier.js` and the pinned bounds in `scripts/demo-janus.test.mjs`; the backlog entry's sketch is a reviewer's summary, not a test run.
- **Frame the box, not the soldier.** The 80% fill is guaranteed for the frame box by the exact-fit camera; keeping the old sentence would promise a fill of the soldier himself that the banner expansion and the horizontal square cannot guarantee. Describe the box's construction behaviorally without naming `computeFrameBox`.
- **Do not pre-empt the tightening entry.** A second recorded entry proposes shrinking the banner's contribution to the frame box and the studio shadow frustum. This plan documents the box as it is now; if that entry changes it, its own plan updates the spec again.

## Preserved behavior

1. Every other section of `product/specs/janus-demo.md`, including `### Resting idle`, stays unchanged: the new subsections are inserted and one camera paragraph is rewritten in place. The regression to guard is accidentally reflowing or retitling neighboring sections while editing.
2. `scripts/demo-janus.test.mjs` keeps passing unchanged: the banner-breeze group pins the 20-second repeat, the 3% row-length bound, the clearance, and the droop table, and the timer test pins the shared clamped loop.

## Assumptions

1. `product/specs/janus-demo.md:40` holds the camera paragraph beginning `A slight three-quarter camera at waist-to-chest height`, `product/specs/janus-demo.md:42` holds `### Resting idle`, and `### Reference set` follows at line 48.
2. `demo/janus/soldier.js:304` declares `var TURNTABLE_PERIOD = 20;`, and `demo/janus/soldier.js:4513` assigns `figure.root.rotation.y = ((BANNER_TWO_PI * elapsed) / TURNTABLE_PERIOD) % BANNER_TWO_PI;` from `elapsed` accumulated with `Math.min(timer.getDelta(), 0.1)` at line 4512.
3. `demo/janus/soldier.js:306` holds `var BANNER_DROOP_KEYS = [60, 50, 60, 65, 60];` with `BANNER_DROOP_STEP = 2.5`, and `demo/janus/soldier.js:310` holds `BANNER_RIPPLES` with a 2.5-second main ripple of 4.5 cm amplitude, a 1.25-second secondary, and a 20/12-second tertiary.
4. `demo/janus/soldier.js:374` computes the gust envelope as `0.5 - 0.5 * Math.cos((BANNER_TWO_PI * t) / TURNTABLE_PERIOD)`, and `demo/janus/soldier.js:405` clamps the row draw-in scale to `[0.9, 1]`.
5. `demo/janus/soldier.js:322` declares `BANNER_KEEP_OUT` with `rightHand`, `rightForearm`, `rightShoulder`, and `headwear`; `BANNER_CLEARANCE = 0.03` sits at line 315 and `BANNER_FLOOR = 0.03` at line 316.
6. `demo/janus/soldier.js:4177` defines `computeFrameBox`: it starts from `new THREE.Box3().setFromObject(figureRoot)`, expands by the banner's transformed `boundingSphere`, calls `box.expandByScalar(0.05)`, and sets x and z to the largest horizontal radius; `CAMERA_FILL = 0.8` sits at line 4200.
7. `scripts/demo-janus.test.mjs:1494` pins `repeats exactly every 20 seconds`, line 1510 pins `drives the fly droop on a 10-second eased table`, line 1583 pins `keeps every row within 3% of its rest length`, line 1597 pins `keeps the cloth outward, off the floor, clear of the body, and inside its sphere`, and line 1685 pins `drives the turntable and the breeze from the one clamped timer`.

## Existing functionality

1. `product/specs/janus-demo.md` already has `### Resting idle` (added by `product/plans/complete/document-resting-idle-in-demo-spec.md`) in the same prose style and with the same loop vocabulary, so the two new subsections mirror its tone and length.
2. The `demo/janus sanjak banner` group in `scripts/demo-janus.test.mjs` already pins every breeze bound the spec will quote, so the text can be checked directly against it.

## Implementation steps

1. Edit `product/specs/janus-demo.md`: insert `### Turntable rotation` and `### Banner breeze` between `### Resting idle` and `### Reference set`, covering requirements 1-6, and rewrite the camera paragraph for requirement 7. Run `npm --silent run check:diff -- --quiet`.
2. Re-read the three edited passages against `demo/janus/soldier.js` (the turntable constant and loop assignment, `bannerDroop`, `BANNER_RIPPLES`, the gust and draw-in, `BANNER_KEEP_OUT`, and `computeFrameBox`/`frameCamera`) and the banner-breeze and timer groups in `scripts/demo-janus.test.mjs`; correct any figure the code does not support. Run `npm --silent run check:diff -- --quiet`.

## Tests

Documentation-only plan with no code changes: no new tests. Verify by reading the edited spec passages against `demo/janus/soldier.js` and the banner-breeze and timer groups in `scripts/demo-janus.test.mjs`, and keep `npm --silent run check:diff -- --quiet` green.

## Out of scope

- Tightening the banner-sweep expansion of the frame box or the studio shadow frustum (a separate recorded entry).
- Editing any code, test, or help page.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Restating the idle's breath, look, and staff-rock motions.

## Verification

- Run `npm --silent run check:diff -- --quiet`.
- Read `product/specs/janus-demo.md` beside `demo/janus/soldier.js` (lines 304-316 and 331-449 for the breeze, 4177-4241 for the frame box and camera, and 4488-4519 for the loop) and the banner-breeze and timer groups in `scripts/demo-janus.test.mjs`. Confirm every period, angle, centimetre, and percentage matches a constant or a pinned bound. A mismatch, a missing motion, or a camera sentence that still claims the soldier alone fills 80% means the edit is incomplete.
