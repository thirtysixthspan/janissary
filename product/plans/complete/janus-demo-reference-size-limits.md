# State the reference-image size limits only for committed generated views and close-ups

**Complexity: 1/10** — one spec sentence rewritten with no production code, 2 requirements (p=2.35)

## Goal

`product/specs/janus-demo.md` ends its Reference set section by claiming that every image committed to the set stays within 1024 pixels per side and 1 MB. The three Yusuf views belong to the set in every mode, yet they are 1254x1254 PNGs of 1,061,946 to 1,156,896 bytes, so the spec's only statement of the reference-image limits describes a set that cannot exist. Rewriting the sentence so the limits name the generated views and material close-ups (the images the test actually checks) and so the Yusuf views are described as referenced at their source resolution keeps the spec truthful without touching the test, the manifest, or the images.

## Requirements

1. The Reference set section states that the 1024-pixel-per-dimension and 1 MB limits apply to the generated views and material close-ups committed to the set, matching `scripts/demo-janus.test.mjs`'s `keeps every committed image within the size limits`, whose two loops cover only `GENERATED_VIEWS` and `manifest.closeups`.
2. The section states that the three Yusuf views are referenced at their source resolution, 1254 by 1254 pixels and over 1 MB, and are not subject to those limits.
3. The sentence makes no claim about the Yusuf files that `file agent-images/yusuf/*-generated.png` and `ls -l agent-images/yusuf` disprove.
4. No other file changes: the test, the manifest, and the images stay untouched.

## Design decisions

- Replace the final sentence in place rather than adding a new paragraph; the section already describes the set's membership and modes, so the limits belong at its end.
- Keep the spec's prose style: no file paths and no test names. State which images are bounded and which are not rather than how the limits are enforced.
- Name the Yusuf resolution and size class (1254 by 1254 pixels, over 1 MB) because the point of the sentence is that the referenced views legitimately exceed the limits.

## Preserved behavior

1. The Yusuf views still belong to the set in every mode and are still referenced where they live and never copied. `scripts/demo-janus.test.mjs`'s `points the Yusuf entries at the full-size views without copying them` pins this; the regression to avoid is a spec edit that implies the views are copied into the set or subject to its limits.
2. The fallback-mode description (three Yusuf views alone, south as front view, no generated views or close-ups listed) stays as is. `scripts/demo-janus.test.mjs`'s `holds only the Yusuf views in fallback mode` pins it.

## Assumptions

1. `demo/janus/reference/manifest.json:2` holds `"mode": "yusuf-fallback"` at this commit, so no generated views or close-ups are currently listed, but the limits still describe the generated-mode images the manifest can list.
2. `scripts/demo-janus.test.mjs:606` `it('keeps every committed image within the size limits', ...)` checks `GENERATED_VIEWS` and `manifest.closeups` only, in the two loops at lines 607-613 and 614-620.
3. `agent-images/yusuf/south-generated.png`, `south-east-generated.png`, and `south-west-generated.png` are each 1254 x 1254, 8-bit RGB PNGs of 1,061,946, 1,155,675, and 1,156,896 bytes.

## Existing functionality

1. `product/specs/janus-demo.md:28` already carries the reference-set paragraph and its final limits sentence; this plan edits that sentence only.
2. `scripts/demo-janus.test.mjs:492` `referencePngs()` and `scripts/demo-janus.test.mjs:500` `pngHeader(file)` already measure committed images; they are the evidence for which images the limits cover, and neither changes.

## Implementation steps

1. In `product/specs/janus-demo.md`, replace the final sentence of the Reference set section with: "Only the generated views and material close-ups committed to the set stay within 1024 pixels in each dimension and 1 MB; the three Yusuf views are referenced at their source resolution, 1254 by 1254 pixels and over 1 MB, so those limits do not apply to them." Run `$janissary/scripts/run.mjs check-diff` as the build command; it reports no code checks for this spec-only diff.

## Tests

This is a documentation-only plan with no code changes, so no test is added or changed. The existing `keeps every committed image within the size limits` test already defines which images the limits cover, and the spec is verified by reading it against the manifest and that test.

## Out of scope

- Changing the test, the manifest, or any image.
- Adding size checks for the Yusuf views or downscaling them.
- Editing any page under `documentation/`.
- Any other sentence of `product/specs/janus-demo.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; for this spec-only change it selects no lint, typecheck, or test work and must pass. Then read the Reference set section of `product/specs/janus-demo.md` against `demo/janus/reference/manifest.json` and the two loops of `keeps every committed image within the size limits` in `scripts/demo-janus.test.mjs`, and run `file agent-images/yusuf/*-generated.png` and `ls -l agent-images/yusuf`: the sentence must name only generated views and close-ups as bounded and must describe the Yusuf views as 1254x1254 and over 1 MB. The edit is incomplete if it still says every image in the set is bounded, or if it states a Yusuf dimension or size the commands disprove.
