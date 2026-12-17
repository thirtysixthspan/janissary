# Scale sampleExtents extents by the mask height

**Complexity: 1/10** — one changed divisor, one file, 2 requirements, 2 scenarios (p=3.21)

## Goal

`sampleExtents` documents its output as left and right extents relative to figure height, and it accepts a mask of any positive height, but it divides by the fixed `PROFILE_HEIGHT` constant. This makes the exported helper silently wrong for any mask that is not exactly 1024 rows tall. Divide by the mask's own height so the contract holds for every accepted input, while leaving the reference pipeline's output byte-identical because that pipeline always samples a normalized 1024-row mask.

## Requirements

1. `sampleExtents(mask, samples)` scales each sampled `left` and `right` column by `mask.height`: a 10x32 mask whose figure spans columns 2 through 5, sampled at 16 bands, yields `{ left: 2 / 32, right: 5 / 32 }` for every sample.
2. `PROFILE_HEIGHT` and `normalizeMask` are unchanged and the reference pipeline's `demo/janus/reference/profiles.json` stays byte-identical, since `viewRecord` samples `normalizeMask(...)`, which always produces a 1024-row mask.
3. The existing validation paths are unchanged: a malformed mask, `samples` that is not a positive integer no larger than the mask height, and a mask with no figure pixels still return their current `{ error }` results.

## Design decisions

- Divide by `mask.height` in the final `extents.map(...)`, the single place the ratio is formed; no other line of `sampleExtents` changes.
- Keep `PROFILE_HEIGHT` as the normalization target only, owned by `normalizeMask`, rather than as a measurement unit.
- Put the regression case beside the existing `rowExtents and sampleExtents` cases in `scripts/demo-janus-reference-metrics.test.mjs`, using its `maskOf` helper.
- State the resolution-independent extent rule in the Reference set paragraph of `product/specs/janus-demo.md`, which already describes the extents as relative to figure height.

## Preserved behavior

1. The trapezoid sampling test must keep passing: `sampleExtents(normalizeMask(trapezoidMask(64)))` still returns `PROFILE_SAMPLES` samples with the expected insets. It guards against changing the output of the normalized pipeline while touching the divisor; `normalizeMask` always yields a 1024-row mask, so its divisor is unchanged.
2. The empty-band repeat test must keep passing: on a 1024-row mask it still expects `{ left: 10 / PROFILE_HEIGHT, right: 20 / PROFILE_HEIGHT }` and `{ left: 30 / PROFILE_HEIGHT, right: 40 / PROFILE_HEIGHT }`. It guards the nearest-band fallback and the 1024-row values.

## Assumptions

1. The only production caller is `viewRecord` in `scripts/demo-janus-reference.mjs:133`: `sampleExtents(normalizeMask(mask, { bounds: maskBounds(mask) }))`.
2. `normalizeMask` targets the constant at `scripts/demo-janus-reference-metrics.mjs:132`: `const targetHeight = PROFILE_HEIGHT;`.
3. `isMask` already requires a positive integer height at `scripts/demo-janus-reference-metrics.mjs:22`: `Number.isSafeInteger(mask.height) && mask.height > 0`, so the new divisor is always positive.

## Existing functionality

1. `rowExtents(mask)` already returns the half-open pixel columns per row; reuse it unchanged.
2. The test file's `maskOf(width, height, isFigure)` helper already builds synthetic masks of any size; reuse it for the non-1024-row case.

## Implementation steps

1. Add the regression case first: a 10x32 mask whose figure occupies columns 2 through 5, sampled at 16 bands, expecting every sample to equal `{ left: 2 / 32, right: 5 / 32 }`. Run `$janissary/scripts/run.mjs check-diff` and confirm it fails against the current divisor (which yields `2 / 1024` and `5 / 1024`).
2. Change the final map of `sampleExtents` to divide by `mask.height`. Run `$janissary/scripts/run.mjs check-diff`; the new case and every existing metrics test pass.
3. Clarify `product/specs/janus-demo.md`'s Reference set paragraph: extents are fractions of the figure's own height, so the profile values do not depend on the sampled image's resolution. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`scripts/demo-janus-reference-metrics.test.mjs`:

- New case "scales extents by the mask height for a non-profile-height mask": 10x32 mask, figure columns 2-5, 16 samples, every sample equals `{ left: 2 / 32, right: 5 / 32 }`. It ties to requirement 1 and fails on the old divisor.
- Existing "samples the middle row of each band of a known trapezoid" and "repeats the nearest non-empty band for an empty band" stay unchanged and pin the normalized pipeline (requirements 2 and 3, preserved behavior 1 and 2).

No documentation-only plan: the source change ships with the test.

## Out of scope

- Changing `normalizeMask`, `PROFILE_HEIGHT`, `PROFILE_SAMPLES`, or `rowExtents`.
- Regenerating `demo/janus/reference/profiles.json`; it stays byte-identical by construction.
- Any other metrics function.

## Verification

`$janissary/scripts/run.mjs check-diff` passes, then a manual red-green check: temporarily restore the `PROFILE_HEIGHT` divisor and run the metrics test file to see only the new case fail with `2/1024` instead of `2/32`; restore the fix and rerun to see it pass. Finally confirm `git diff demo/janus/reference/profiles.json` is empty, showing the pipeline output is untouched.
