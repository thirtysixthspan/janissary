# Encode the hair-card mask taper in the sampled channel

**Complexity: 2/10** — ~2 added lines, 1 file, 4 requirements (p=3.78)

## Goal

The hair cards that soften the mustache tips, the beard edge, and the eyebrows paint each strand stroke as white with a per-pixel alpha, but `MeshStandardMaterial` samples `alphaMap` from the texture's green channel. Every painted pixel is white (green 255) with the taper carried only in the canvas alpha, which the sampled channel ignores, so each card renders as a hard-edged binary cutout and `alphaToCoverage` has nothing to smooth. Paint the computed taper into the gray value instead, so the channel the material samples fades from root to tip and the fringe reads soft.

## Requirements

1. In `hairMask`, every painted pixel's fill style is an opaque gray whose value is `Math.round(alpha * 255)`, with no alpha component, so the sampled green channel equals the computed taper.
2. The existing `alpha <= 0.02` break, the two-pixel root width (`taper > 0.55 ? 2 : 1`), the seeded stroke geometry, and the `ClampToEdgeWrapping` texture settings are unchanged.
3. The card material keeps `alphaTest: 0.5`, `alphaToCoverage: true`, `transparent: false`, and `DoubleSide`.
4. The fake 2d context built by `createRenderHarness` records every `fillStyle` written to it, and the harness exposes the recordings.
5. A test in the "demo/janus head, hands, and grooming" block builds the figure through the harness and asserts every recorded string style is an opaque gray with equal channels and more than one distinct value, proving the sampled channel carries the taper rather than a constant 255.

## Design decisions

- Write `rgb(value, value, value)` instead of keeping rgba white: `alphaMap` reads the green channel, so the taper must live in the color value; a small value is what makes the fringe soft.
- Record fill styles through a `fillStyle` setter on the fake context rather than parsing source text, so the test observes what the mask actually paints.
- The studio contact-shadow canvas also writes a `fillStyle` (a CanvasGradient object, not a string); the test asserts over the recorded string styles, since a gradient object is not a mask pixel.
- The value stays in 0-255 by construction: `alpha` is at most 1, and the loop breaks before it reaches 0.02.

## Preserved behavior

1. Hair cards keep their coverage settings and cast shadows that follow the fringe; the existing test "gives the hair cards alpha coverage without transparency" in `scripts/demo-janus.test.mjs` pins the material tokens and must keep passing.
2. The figure and studio still build through the harness without loading assets; "builds the figure and studio through the render harness" and "sculpts the named head, hand, and grooming parts without loading assets" pin the construction path, and a throw anywhere in it would surface as a WebGL failure with no scene.
3. The contact-shadow texture keeps painting its radial gradient; the figure-and-studio harness test exercises `buildStudio`, which would fail loudly if the canvas contract changed.

## Assumptions

1. `scripts/demo-janus.test.mjs:104` - the fake 2d context is the only canvas painter in the harness: `return options.failSceneConstruction ? null : { createRadialGradient: () => gradient, fillRect() {} };`
2. `demo/janus/soldier.js:545` - the taper currently lives only in the stroke alpha: `context.fillStyle = 'rgba(255, 255, 255, ' + alpha.toFixed(3) + ')';`
3. `demo/janus/soldier.js:562` - the material samples the mask through `alphaMap: hairMask(seed)`.
4. `demo/janus/soldier.js:1568` - the studio contact shadow also writes a fill style: `context.fillStyle = gradient;`

## Existing functionality

1. `createRenderHarness` (`scripts/demo-janus.test.mjs:109`) already injects a fake `document` and runs `soldier.js` in a vm; extend its fake canvas rather than writing a second harness.
2. The "demo/janus head, hands, and grooming" block (`scripts/demo-janus.test.mjs:932`) already holds the hair-card coverage test; add the new case beside it.
3. The seeded mask loop (`demo/janus/soldier.js:536-547`) already computes the taper; only the painted color changes.

## Implementation steps

1. In `demo/janus/soldier.js` inside `hairMask`, replace the rgba white fill style with an opaque gray computed from the same alpha: `var value = Math.round(alpha * 255); context.fillStyle = 'rgb(' + value + ',' + value + ',' + value + ')';`. Leave the break, the `fillRect` width, the texture wrapping, the anisotropy, and the material settings untouched. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-janus.test.mjs`, give `createCanvasElement` an optional recorder and return a 2d context whose `fillStyle` setter pushes every written value into it. Create the array in `createRenderHarness`, pass it to each canvas, and expose it as `fillStyles` on the harness result. Existing harness callers keep working because the recorder is optional. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add the regression test to the head, hands, and grooming block: build the harness, keep the recorded styles that are strings, require each to match `rgb(v, v, v)` exactly (equal channels, no alpha component), and require several distinct values with the smallest well below 255. Confirm the test fails against the old rgba fill style, then passes with the fix. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs`, new case in "demo/janus head, hands, and grooming": "paints every hair-card mask pixel as an opaque gray taper" covers requirements 1, 4, and 5. Against the old `rgba(255, 255, 255, a)` style it fails immediately because that string carries an alpha component and never matches the opaque `rgb(v, v, v)` form.
- Existing "gives the hair cards alpha coverage without transparency" continues to pin the material settings (requirement 3).
- Existing figure-and-studio harness tests continue to pin the full construction path (requirement 2).

## Out of scope

- The contact shadow's gradient fill style and any other canvas painter.
- Changing the card material's `alphaTest` or coverage settings.
- User and developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff` for lint, typecheck, and the server Vitest project running `scripts/demo-janus.test.mjs`. Manual check: temporarily restore the old rgba line and confirm the new test fails naming that style; with the fix, confirm it passes and that the recorded values include many distinct grays from near 255 down to single digits. Confirm the existing hair-card material test still passes.
