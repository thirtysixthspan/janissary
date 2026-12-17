# Keep the hair-card mask taper above the card material's alphaTest

**Complexity: 2/10** — 1 production line, 1 file, 3 requirements, 3 test scenarios (p=3.52)

## Goal

The hair cards that soften the mustache tips, the beard edge, and the eyebrows paint each strand as an opaque gray taper whose value runs down toward zero. The card material samples that gray through `alphaMap` and discards every sample below `alphaTest` 0.5, so the lower half of every strand - and every strand dimmer than half - disappears, and the fringe cannot actually fade from root to tip. Remap the painted value into the range the material samples so every painted pixel survives while the taper still varies, and strengthen the mask test so a mask the material would discard entirely can never pass again.

## Requirements

1. In `hairMask` inside `fringeCardFactory`, map the computed alpha into the sampled range the card material accepts: `var value = Math.round((0.5 + 0.5 * alpha) * 255);`, so the minimum painted value is at least 128 (alpha 0.5) and the maximum is 255.
2. Keep the `alpha <= 0.02` break, the two-pixel root width (`taper > 0.55 ? 2 : 1`), the seeded stroke geometry and root drift, and the `ClampToEdgeWrapping`, anisotropy, and `NoColorSpace` texture settings unchanged.
3. Keep the card material's `alphaTest: 0.5`, `alphaToCoverage: true`, `transparent: false`, `DoubleSide`, and `depthWrite` settings, and the card mesh's shadow flags, unchanged.
4. The reworked test parses each recorded string fill style as an opaque `rgb(v, v, v)` gray with equal channels, rejects the legacy rgba style, and asserts the recorded values span more than one distinct gray with a minimum at or above 128 and a maximum near 255.

## Design decisions

- Remap with `0.5 + 0.5 * alpha` rather than clamping to a floor: the output keeps the taper's shape, so the fringe still fades (roughly 130 to 255) instead of turning into a flat slab, while every sample clears `alphaTest` 0.5.
- Keep `alpha <= 0.02` as the loop break: with the remap it paints a value of about 130, so the shortest strands end above the test instead of being cut by it.
- Parse fill styles with one helper that accepts only `rgb(v, v, v)`: the legacy `rgba(255, 255, 255, a)` style then fails by construction, and the test pins that failure explicitly.
- Assert the minimum at or above 128: 128/255 is just over 0.5, so the bound states exactly "the material would keep this pixel".
- Assert the maximum near 255 rather than exactly: the root value depends on the seeded shade, so a tolerance states "the root is essentially opaque" without pinning a PRNG draw.
- Leave the spec sentence alone: it already says each fringe fades from root to tip, which is what the render now does; the previous wording described intent, not the broken render.

## Preserved behavior

1. Hair-card coverage settings stay: "gives the hair cards alpha coverage without transparency" pins `alphaTest: 0.5`, `alphaToCoverage`, `DoubleSide`, `transparent: false`, and the texture tokens; it must keep passing.
2. The figure still builds through the harness: "builds the figure and studio through the render harness" pins the construction path and named parts; a throw in the mask would surface as a WebGL failure with no scene.
3. Head, hand, and grooming parts still exist: "sculpts the named head, hand, and grooming parts without loading assets" pins the named parts and that no asset loader is used.
4. The contact-shadow canvas still paints its gradient: the studio pass writes a `CanvasGradient` object into the same fill-style recorder, and the test keeps filtering to string styles so the gradient is not mistaken for a mask pixel.

## Assumptions

1. `demo/janus/soldier.js:545` - the painted value is currently the raw taper: `var value = Math.round(alpha * 255);`
2. `demo/janus/soldier.js:563` - the material samples the mask through `alphaMap: hairMask(seed),`
3. `demo/janus/soldier.js:564` - the discard threshold is `alphaTest: 0.5,`
4. `scripts/demo-janus.test.mjs:1033` - the current assertion lets a discarded mask pass: `expect(lowest).toBeLessThan(128);`
5. `demo/janus/soldier.js:1569` - the studio contact shadow writes a non-string fill style: `context.fillStyle = gradient;`

## Existing functionality

1. `createRenderHarness` (`scripts/demo-janus.test.mjs:116`) already records every fill style through the fake canvas's `fillStyle` setter and exposes `fillStyles`; reuse it rather than building another harness.
2. The "demo/janus head, hands, and grooming" block (`scripts/demo-janus.test.mjs:941`) already holds the mask test; rework it in place.
3. The seeded mask loop (`demo/janus/soldier.js:536-548`) already computes `alpha`; only the mapping to a painted value changes.

## Implementation steps

1. In `demo/janus/soldier.js` inside `hairMask`, replace the raw value with the remapped one: `var value = Math.round((0.5 + 0.5 * alpha) * 255);`. Leave the break, the `fillRect` width, the drift, the texture settings, and the material untouched. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-janus.test.mjs`, add a `maskGrayValue(style)` helper near the other top-level helpers that returns the channel value only for a string matching `^rgb\((\d+),(\d+),(\d+)\)$` with equal channels, and returns null otherwise. Build with `$janissary/scripts/run.mjs check-diff`.
3. Rework "paints every hair-card mask pixel as an opaque gray taper": keep the recorded string styles, assert `maskGrayValue('rgba(255, 255, 255, 0.500)')` is null, map every style through the helper asserting each is non-null, then assert more than one distinct value, a minimum of at least 128, and a maximum of at least 250. Build with `$janissary/scripts/run.mjs check-diff`.
4. Temporarily restore `Math.round(alpha * 255)` and confirm the reworked test fails on the minimum bound, then restore the remap and confirm it passes.

## Tests

- `scripts/demo-janus.test.mjs`, reworked "paints every hair-card mask pixel as an opaque gray taper": covers requirements 1 and 4. It fails against the old formula because the recorded minimum falls below 128, and it fails against the old rgba style because the helper rejects any string with an alpha component.
- Existing "gives the hair cards alpha coverage without transparency" pins requirement 3.
- Existing "builds the figure and studio through the render harness" and "sculpts the named head, hand, and grooming parts without loading assets" pin requirement 2's construction path.

## Out of scope

- Changing the card material's `alphaTest`, `alphaToCoverage`, `transparent`, or `DoubleSide` settings.
- The contact-shadow gradient and any other canvas painter.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Changing the spec: the existing fade sentence already matches the fixed render.

## Verification

`$janissary/scripts/run.mjs check-diff` for lint, typecheck, and the server Vitest project running `scripts/demo-janus.test.mjs`. Manual check: serve `demo/janus/` over local HTTP, open it in the attached browser, and confirm the mustache, beard, and eyebrow fringes fade from root to tip with their full length visible; a fringe that still disappears halfway, or a hard edge, fails. Also confirm the reworked test fails when the old formula is restored.
