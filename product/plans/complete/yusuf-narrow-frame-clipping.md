# Keep Yusuf visible in very narrow frames

**Complexity: 2/10** — One camera file, two requirements and seven browser scenarios (p=4.11)

## Goal

Keep Yusuf, the standard and the studio floor visible when a narrow frame moves the camera away from the figure.

## Requirements

1. “Keep the full figure visible in very narrow page frames” at the starting tilt and both tilt limits, including at 32 × 900 and 360 × 760.
2. “Keep the normal and close-up projections appropriately tight” so the floor and planted staff render cleanly after resizing back to landscape and in authoring close-ups.

## Design decisions

- Derive the near and far planes from the depth of the existing figure bounds and the floor, using the camera position after the minimum eye height is applied.
- Keep a small depth margin and a positive near-plane minimum for inspection views that move the camera into the figure's bounding volume.

## Preserved behavior

1. The standalone viewer still loads its scripts and assets locally. “uses local modules, import-map targets and static assets” in `scripts/demo-yusuf.test.mjs` guards against introducing missing modules or external requests.

## Assumptions

1. `demo/yusuf/viewer.js:33` adds a radial motion margin in `findBounds`, and `demo/yusuf/viewer.js:41` pads each height band.
2. `demo/yusuf/studio.js:38` places a shallow floor cylinder around the turntable axis. Its radius and thickness can also bound its depth.

## Existing functionality

1. `demo/yusuf/studio.js:86` uses `fit` to find the distance needed for the current aspect and tilt. Keep that framing calculation.
2. `demo/yusuf/studio.js:109` uses `place` for both full views and inspection close-ups, so both can set the projection range from their actual camera position.

## Implementation steps

1. Update `StudioCamera` in `demo/yusuf/studio.js` to include the floor in its clipping bounds. Project the bounds along the camera axis and set both clip planes before the existing projection update. Run `$janissary/scripts/run.mjs check-diff`.
2. Update `product/specs/yusuf-demo.md` to say the full figure and standard stay visible in very narrow portrait frames at either tilt limit. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing full-frame canvas keeps Yusuf and his standard centered with margin when narrowing, tilting or returning to landscape. Dragging and the arrow keys still operate the existing turn and tilt controls.

## Tests

- Run `scripts/demo-yusuf.test.mjs` for the existing static delivery checks.
- Run the browser resize sequence below before and after the fix as the regression test. Check the starting tilt and both limits at 32 × 900, both limits at 360 × 760, the return to landscape, and the face, hands and banner close-ups. The completed feature plan assigns visual rendering checks to the browser.

## Out of scope

- Camera height, inspection query validation, timing, context recovery and model changes belong to separate review items.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and the standalone viewer's Vitest suite.
- Serve `demo/yusuf/` over loopback HTTP. Open the bare viewer at 1280 × 740, resize to 32 × 900 at the starting tilt, then drag vertically to each limit. At each limit, resize to 360 × 760 and back to 32 × 900. Check margin above the staff, below the boots and to the sides of the banner. A blank canvas or clipped silhouette fails the check.
- Return to 1280 × 740 and watch the floor and staff during the idle. Open each of `?view=inspect&area=face`, `?view=inspect&area=hands` and `?view=inspect&area=banner` and check for missing surfaces or depth flicker.
